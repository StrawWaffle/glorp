package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sync"
	"time"
)

// counts keeps how many update checks each version made per UTC day, in one file
// under the data folder, replaced whole on every change:
//
//	counts.json {"days":{"2026-11-30":{"android":{"0.1.66":3},"userscript":{"3.24":5}}}}
//
// Nothing about who checked is kept. The per-address limit lives in memory only
// and is cleared when the UTC day changes.
type counts struct {
	path string
	mu   sync.Mutex
	days map[string]map[string]map[string]int // date → app → version → count
	// Today's counts per address and app, in memory only.
	day  string
	seen map[string]int
}

const (
	// Days older than this are dropped.
	countsKeptDays = 400
	// /stats gives at most this many days (those with counts).
	statsDays = 180
	// More counts than this from one address for one app in a UTC day are ignored.
	countsPerAddress = 3
	// At most this many addresses are remembered per day; past it nothing more is counted that day.
	maxSeenAddresses = 100_000
	// At most this many versions per app per day, so made-up versions can't fill the file.
	maxVersionsPerDay = 100
	maxVersionLength  = 32
)

var (
	versionShape = regexp.MustCompile(`^[0-9]+(\.[0-9]+){1,3}(-[0-9A-Za-z.]+)?$`)
	countedApps  = []string{"android", "userscript"}
	// Problem reports also come from the iPhone build, which isn't counted yet.
	reportApps = []string{"android", "ios", "userscript"}
)

func validVersion(v string) bool {
	return len(v) <= maxVersionLength && versionShape.MatchString(v)
}

func openCounts(dir string) (*counts, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	c := &counts{path: filepath.Join(dir, "counts.json"), days: map[string]map[string]map[string]int{}, seen: map[string]int{}}
	raw, err := os.ReadFile(c.path)
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return nil, err
	default:
		var file struct {
			Days map[string]map[string]map[string]int `json:"days"`
		}
		if err := json.Unmarshal(raw, &file); err != nil {
			return nil, fmt.Errorf("counts.json: %w", err)
		}
		if file.Days != nil {
			c.days = file.Days
		}
	}
	// Writing is checked now, so a folder that can't be written turns counting off at start.
	if err := c.save(); err != nil {
		return nil, err
	}
	return c, nil
}

// add counts one check of [version] of [app] from [ip] (held in memory for today only).
// It says whether it counted.
func (c *counts) add(app, version, ip string, now time.Time) bool {
	if !slices.Contains(countedApps, app) || !validVersion(version) {
		return false
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	day := now.UTC().Format(time.DateOnly)
	if day != c.day {
		c.day = day
		clear(c.seen)
	}
	key := app + " " + ip
	n, known := c.seen[key]
	if n >= countsPerAddress || (!known && len(c.seen) >= maxSeenAddresses) {
		return false
	}
	byApp := c.days[day]
	if byApp == nil {
		byApp = map[string]map[string]int{}
		c.days[day] = byApp
	}
	versions := byApp[app]
	if versions == nil {
		versions = map[string]int{}
		byApp[app] = versions
	}
	if _, ok := versions[version]; !ok && len(versions) >= maxVersionsPerDay {
		return false
	}
	c.seen[key] = n + 1
	versions[version]++
	c.prune(now)
	if err := c.save(); err != nil {
		logf("counts: couldn't save: %v", err)
	}
	return true
}

// prune drops days older than countsKeptDays; it says whether it dropped any.
func (c *counts) prune(now time.Time) bool {
	cutoff := now.UTC().AddDate(0, 0, -countsKeptDays).Format(time.DateOnly)
	dropped := false
	for day := range c.days {
		if day < cutoff {
			delete(c.days, day)
			dropped = true
		}
	}
	return dropped
}

// sweep drops old days and saves if it did.
func (c *counts) sweep(now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.prune(now) {
		if err := c.save(); err != nil {
			logf("counts: couldn't save: %v", err)
		}
	}
}

type statsDay struct {
	Date       string         `json:"date"`
	Android    map[string]int `json:"android"`
	Userscript map[string]int `json:"userscript"`
}

// stats is the last statsDays days that have counts, oldest first.
func (c *counts) stats(now time.Time) []statsDay {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.prune(now)
	dates := make([]string, 0, len(c.days))
	for day, byApp := range c.days {
		if len(byApp["android"])+len(byApp["userscript"]) > 0 {
			dates = append(dates, day)
		}
	}
	slices.Sort(dates)
	if len(dates) > statsDays {
		dates = dates[len(dates)-statsDays:]
	}
	out := make([]statsDay, 0, len(dates))
	for _, day := range dates {
		d := statsDay{Date: day, Android: map[string]int{}, Userscript: map[string]int{}}
		for v, n := range c.days[day]["android"] {
			d.Android[v] = n
		}
		for v, n := range c.days[day]["userscript"] {
			d.Userscript[v] = n
		}
		out = append(out, d)
	}
	return out
}

// serveStats is GET /stats: public, cacheable for five minutes, readable from any page.
func (c *counts) serveStats(limit *limiter, now func() time.Time) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		if !limit.allow(clientIP(r)) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		if c == nil {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "stats aren't kept on this server"})
			return
		}
		raw, err := json.Marshal(map[string]any{"days": c.stats(now())})
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't read the counts"})
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age=300")
		_, _ = w.Write(append(raw, '\n'))
	}
}

func (c *counts) save() error {
	raw, err := json.Marshal(map[string]any{"days": c.days})
	if err != nil {
		return err
	}
	return writeAtomic(c.path, raw)
}
