package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Latest is GET /latest: the newest release of the app (GitHub's own JSON, passed
// through) or the userscript's version, cached here so GitHub's limit for unsigned
// callers is never reached. With count=1 the check also counts its version (counts.go).
type Latest struct {
	cfg    LatestConfig
	counts *counts // nil: nothing is counted
	limit  *limiter

	mu    sync.Mutex
	cache map[string]*cachedBody
}

type LatestConfig struct {
	// The GitHub repository's API address, without a trailing slash.
	RepoAPI string
	// The published userscript, whose @version is the userscript's latest.
	UserscriptURL string
	HTTP          *http.Client
	Now           func() time.Time
}

type cachedBody struct {
	mu   sync.Mutex // held while fetching, so callers wait for one fetch
	body []byte
	at   time.Time
}

const (
	latestFor   = 15 * time.Minute
	maxUpstream = 4 << 20
	userAgent   = "Glorp-API (+https://strawwaffle.dev/glorp)"
)

func NewLatest(cfg LatestConfig, c *counts) *Latest {
	if cfg.HTTP == nil {
		cfg.HTTP = &http.Client{Timeout: 8 * time.Second}
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	cfg.RepoAPI = strings.TrimRight(cfg.RepoAPI, "/")
	return &Latest{cfg: cfg, counts: c, limit: newLimiter(30, time.Minute), cache: map[string]*cachedBody{}}
}

func (l *Latest) serve(w http.ResponseWriter, r *http.Request) {
	ip := clientIP(r)
	if !l.limit.allow(ip) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
		return
	}
	q := r.URL.Query()
	app := q.Get("app")
	var body []byte
	var err error
	switch app {
	case "android":
		if q.Get("tests") == "1" {
			body, err = l.fetch("android-tests", l.cfg.RepoAPI+"/releases?per_page=20", true, githubJSON)
		} else {
			body, err = l.fetch("android", l.cfg.RepoAPI+"/releases/latest", true, githubJSON)
		}
	case "userscript":
		body, err = l.fetch("userscript", l.cfg.UserscriptURL, false, userscriptVersion)
	default:
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "app: android or userscript"})
		return
	}
	if q.Get("count") == "1" && l.counts != nil {
		l.counts.add(app, q.Get("version"), ip, l.cfg.Now())
	}
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "the latest version can't be read right now"})
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(body)
}

// fetch is [url]'s body made into this endpoint's answer by [shape], from the cache when it
// is fresh. When the source can't be read, an older answer is better than none.
func (l *Latest) fetch(key, url string, github bool, shape func([]byte) ([]byte, error)) ([]byte, error) {
	l.mu.Lock()
	entry := l.cache[key]
	if entry == nil {
		entry = &cachedBody{}
		l.cache[key] = entry
	}
	l.mu.Unlock()

	entry.mu.Lock()
	defer entry.mu.Unlock()
	now := l.cfg.Now()
	if entry.body != nil && now.Sub(entry.at) < latestFor {
		return entry.body, nil
	}
	body, err := l.get(url, github)
	if err == nil {
		body, err = shape(body)
	}
	if err != nil {
		logf("latest: %s: %v", key, err)
		if entry.body != nil {
			return entry.body, nil
		}
		return nil, err
	}
	entry.body, entry.at = body, now
	return body, nil
}

func (l *Latest) get(url string, github bool) ([]byte, error) {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", userAgent)
	if github {
		req.Header.Set("Accept", "application/vnd.github+json")
		req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	}
	resp, err := l.cfg.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxUpstream+1))
	if err != nil {
		return nil, err
	}
	if len(body) > maxUpstream {
		return nil, errors.New("too big")
	}
	return body, nil
}

// githubJSON passes GitHub's answer on unchanged, once it is known to be JSON.
func githubJSON(body []byte) ([]byte, error) {
	if !json.Valid(body) {
		return nil, errors.New("not JSON")
	}
	return body, nil
}

// userscriptVersion is {"version":"…"} from the userscript's metadata block (// @version 3.25).
func userscriptVersion(body []byte) ([]byte, error) {
	lines := bufio.NewScanner(bytes.NewReader(body))
	lines.Buffer(make([]byte, 0, 64<<10), 1<<20)
	inHeader := false
	for lines.Scan() {
		line := strings.TrimSpace(lines.Text())
		switch {
		case strings.HasPrefix(line, "// ==UserScript=="):
			inHeader = true
		case strings.HasPrefix(line, "// ==/UserScript=="):
			return nil, errors.New("no @version")
		case inHeader:
			rest, ok := strings.CutPrefix(line, "// @version")
			if !ok || (rest != "" && rest[0] != ' ' && rest[0] != '\t') {
				continue
			}
			version := strings.TrimSpace(rest)
			if !validVersion(version) {
				return nil, errors.New("@version isn't a version")
			}
			return json.Marshal(map[string]string{"version": version})
		}
	}
	return nil, errors.New("no metadata block")
}
