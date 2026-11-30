package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"testing"
	"time"
)

// fakeUpstream stands in for GitHub's API and the published userscript.
type fakeUpstream struct {
	*httptest.Server
	mu      sync.Mutex
	calls   map[string]int
	latest  string
	failing bool
}

func newFakeUpstream(t *testing.T) *fakeUpstream {
	f := &fakeUpstream{calls: map[string]int{}, latest: `{"tag_name":"v0.1.67","assets":[{"name":"glorp-0.1.67.apk"}]}`}
	mux := http.NewServeMux()
	answer := func(path, body string) {
		mux.HandleFunc("GET "+path, func(w http.ResponseWriter, r *http.Request) {
			f.mu.Lock()
			defer f.mu.Unlock()
			f.calls[r.URL.RequestURI()]++
			if f.failing {
				http.Error(w, `{"message":"API rate limit exceeded"}`, http.StatusForbidden)
				return
			}
			if r.Header.Get("User-Agent") == "" {
				http.Error(w, "no User-Agent", http.StatusForbidden)
				return
			}
			out := body
			if out == "" {
				out = f.latest
			}
			_, _ = w.Write([]byte(out))
		})
	}
	answer("/repos/StrawWaffle/glorp/releases/latest", "")
	answer("/repos/StrawWaffle/glorp/releases", `[{"tag_name":"v0.1.68-test","prerelease":true},{"tag_name":"v0.1.67"}]`)
	answer("/glorp/userscript/glorp.user.js", "// ==UserScript==\n// @name         Glorp\n// @version      3.25\n// @versionx     9.9\n// ==/UserScript==\n(function(){})();\n")
	f.Server = httptest.NewServer(mux)
	t.Cleanup(f.Close)
	return f
}

func (f *fakeUpstream) callsTo(uri string) int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.calls[uri]
}

type clock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *clock) Now() time.Time      { c.mu.Lock(); defer c.mu.Unlock(); return c.now }
func (c *clock) add(d time.Duration) { c.mu.Lock(); defer c.mu.Unlock(); c.now = c.now.Add(d) }
func newClock(at string) *clock      { t, _ := time.Parse(time.RFC3339, at); return &clock{now: t} }
func (c *clock) set(at string) {
	t, _ := time.Parse(time.RFC3339, at)
	c.mu.Lock()
	c.now = t
	c.mu.Unlock()
}
func (c *clock) day() string { return c.Now().UTC().Format(time.DateOnly) }
func get(h http.Handler, path, ip string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, path, nil)
	r.Header.Set("CF-Connecting-IP", ip)
	h.ServeHTTP(w, r)
	return w
}

func newLatestForTest(t *testing.T, f *fakeUpstream, c *clock, counted *counts) *Latest {
	l := NewLatest(LatestConfig{
		RepoAPI:       f.URL + "/repos/StrawWaffle/glorp",
		UserscriptURL: f.URL + "/glorp/userscript/glorp.user.js",
		Now:           c.Now,
	}, counted)
	l.limit = newLimiter(1000, time.Minute)
	return l
}

func TestLatestPassesGitHubThroughAndCaches(t *testing.T) {
	f := newFakeUpstream(t)
	c := newClock("2026-11-30T10:00:00Z")
	l := newLatestForTest(t, f, c, nil)
	h := http.HandlerFunc(l.serve)

	w := get(h, "/latest?app=android&version=0.1.66", "203.0.113.1")
	if w.Code != 200 || w.Body.String() != f.latest || w.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("latest: %d %q", w.Code, w.Body)
	}
	if w := get(h, "/latest?app=android&tests=1", "203.0.113.1"); w.Code != 200 || w.Body.String()[:2] != `[{` {
		t.Fatalf("tests: %d %s", w.Code, w.Body)
	}
	if f.callsTo("/repos/StrawWaffle/glorp/releases?per_page=20") != 1 {
		t.Fatalf("tests asked %v", f.calls)
	}
	// Within 15 minutes: from the cache, each variant on its own.
	c.add(14 * time.Minute)
	f.mu.Lock()
	f.latest = `{"tag_name":"v0.1.68"}`
	f.mu.Unlock()
	for range 5 {
		get(h, "/latest?app=android", "203.0.113.1")
	}
	if n := f.callsTo("/repos/StrawWaffle/glorp/releases/latest"); n != 1 {
		t.Fatalf("GitHub asked %d times within 15 minutes", n)
	}
	// After it, asked again.
	c.add(2 * time.Minute)
	if w := get(h, "/latest?app=android", "203.0.113.1"); w.Body.String() != `{"tag_name":"v0.1.68"}` {
		t.Fatalf("after 15 minutes: %s", w.Body)
	}
	// GitHub failing: the older answer still serves.
	f.mu.Lock()
	f.failing = true
	f.mu.Unlock()
	c.add(time.Hour)
	if w := get(h, "/latest?app=android", "203.0.113.1"); w.Code != 200 || w.Body.String() != `{"tag_name":"v0.1.68"}` {
		t.Fatalf("stale on failure: %d %s", w.Code, w.Body)
	}
	// Nothing cached and GitHub failing: 502.
	fresh := newLatestForTest(t, f, c, nil)
	if w := get(http.HandlerFunc(fresh.serve), "/latest?app=android", "203.0.113.1"); w.Code != 502 {
		t.Fatalf("nothing cached: %d", w.Code)
	}
	if w := get(h, "/latest?app=ios", "203.0.113.1"); w.Code != 400 {
		t.Fatalf("unknown app: %d", w.Code)
	}
}

func TestLatestUserscriptVersion(t *testing.T) {
	f := newFakeUpstream(t)
	c := newClock("2026-11-30T10:00:00Z")
	h := http.HandlerFunc(newLatestForTest(t, f, c, nil).serve)
	for range 3 {
		w := get(h, "/latest?app=userscript&version=3.24", "203.0.113.1")
		if w.Code != 200 || w.Body.String() != `{"version":"3.25"}` {
			t.Fatalf("userscript: %d %s", w.Code, w.Body)
		}
	}
	if n := f.callsTo("/glorp/userscript/glorp.user.js"); n != 1 {
		t.Fatalf("userscript fetched %d times", n)
	}
	for _, bad := range []string{"", "no header", "// ==UserScript==\n// @name x\n// ==/UserScript==\n// @version 1.0\n", "// ==UserScript==\n// @version banana\n"} {
		if _, err := userscriptVersion([]byte(bad)); err == nil {
			t.Fatalf("%q gave a version", bad)
		}
	}
}

func TestCountsOnlyValidVersionsAndThreePerAddressPerDay(t *testing.T) {
	f := newFakeUpstream(t)
	c := newClock("2026-11-30T10:00:00Z")
	dir := t.TempDir()
	counted, err := openCounts(dir)
	if err != nil {
		t.Fatal(err)
	}
	h := http.HandlerFunc(newLatestForTest(t, f, c, counted).serve)

	for _, path := range []string{
		"/latest?app=android&version=0.1.66",                            // no count=1
		"/latest?app=android&version=0.1&count=1",                       // counted
		"/latest?app=android&version=1&count=1",                         // one part
		"/latest?app=android&version=1.2.3.4.5&count=1",                 // five parts
		"/latest?app=android&version=0.1.66-dev&count=1",                // counted
		"/latest?app=android&version=0.1.66-&count=1",                   // empty suffix
		"/latest?app=android&version=0.1.66%20x&count=1",                // space
		"/latest?app=android&version=0.1.66-" + longSuffix + "&count=1", // over 32
		"/latest?app=ios&version=0.1.66&count=1",                        // 400, not counted
	} {
		get(h, path, "203.0.113.1")
	}
	day := c.day()
	if got := counted.days[day]["android"]; len(got) != 2 || got["0.1"] != 1 || got["0.1.66-dev"] != 1 {
		t.Fatalf("valid ones: %v", counted.days)
	}

	// Three per address per app per day; then ignored, while other addresses and apps still count.
	for range 5 {
		get(h, "/latest?app=android&version=0.1.67&count=1", "198.51.100.9")
	}
	get(h, "/latest?app=userscript&version=3.24&count=1", "198.51.100.9")
	get(h, "/latest?app=android&version=0.1.67&count=1", "198.51.100.10")
	if n := counted.days[day]["android"]["0.1.67"]; n != 4 {
		t.Fatalf("0.1.67 counted %d times, want 3 + 1", n)
	}
	if n := counted.days[day]["userscript"]["3.24"]; n != 1 {
		t.Fatalf("userscript: %d", n)
	}
	// A new UTC day clears the addresses.
	c.set("2026-12-01T00:00:01Z")
	get(h, "/latest?app=android&version=0.1.67&count=1", "198.51.100.9")
	if n := counted.days["2026-12-01"]["android"]["0.1.67"]; n != 1 {
		t.Fatalf("next day: %d", n)
	}
	// What is on disk is the counts and nothing else: no address.
	raw, err := os.ReadFile(filepath.Join(dir, "counts.json"))
	if err != nil {
		t.Fatal(err)
	}
	if want := `{"days":{"2026-11-30":{"android":{"0.1":1,"0.1.66-dev":1,"0.1.67":4},"userscript":{"3.24":1}},"2026-12-01":{"android":{"0.1.67":1}}}}`; string(raw) != want {
		t.Fatalf("counts.json:\n%s\nwant\n%s", raw, want)
	}
	// Read back after a restart.
	again, err := openCounts(dir)
	if err != nil || again.days["2026-11-30"]["android"]["0.1.67"] != 4 {
		t.Fatalf("reopened: %v %v", again.days, err)
	}
}

const longSuffix = "abcdefghijklmnopqrstuvwxyz"

func TestCountsLimitVersionsPerDayAndDropOldDays(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	counted, err := openCounts(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	for i := range maxVersionsPerDay + 10 {
		counted.add("userscript", "3."+strconv.Itoa(i), "ip"+strconv.Itoa(i), c.Now())
	}
	if n := len(counted.days[c.day()]["userscript"]); n != maxVersionsPerDay {
		t.Fatalf("%d versions in a day", n)
	}
	// A version already there still counts.
	if !counted.add("userscript", "3.0", "another", c.Now()) {
		t.Fatal("known version not counted")
	}
	c.add((countsKeptDays + 1) * 24 * time.Hour)
	counted.add("android", "0.1.70", "x", c.Now())
	if len(counted.days) != 1 {
		t.Fatalf("old days kept: %d", len(counted.days))
	}
}

func TestStatsShape(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	counted, err := openCounts(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	h := counted.serveStats(newLimiter(100, time.Minute), c.Now)
	w := get(h, "/stats", "203.0.113.1")
	if w.Code != 200 || w.Body.String() != "{\"days\":[]}\n" {
		t.Fatalf("empty: %d %q", w.Code, w.Body)
	}
	start := c.Now()
	for d := range statsDays + 5 {
		counted.add("android", "0.1.66", "a", start.AddDate(0, 0, d))
	}
	c.set(start.AddDate(0, 0, statsDays+4).Format(time.RFC3339))
	counted.add("userscript", "3.24", "a", c.Now())
	counted.add("userscript", "3.24", "b", c.Now())

	w = get(h, "/stats", "203.0.113.1")
	if w.Header().Get("Access-Control-Allow-Origin") != "*" || w.Header().Get("Cache-Control") != "public, max-age=300" ||
		w.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("headers: %v", w.Header())
	}
	var body struct {
		Days []map[string]json.RawMessage `json:"days"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Days) != statsDays {
		t.Fatalf("%d days", len(body.Days))
	}
	first, last := body.Days[0], body.Days[len(body.Days)-1]
	if string(first["date"]) != `"`+start.AddDate(0, 0, 5).Format(time.DateOnly)+`"` || string(first["userscript"]) != "{}" {
		t.Fatalf("first (oldest kept): %s %s", first["date"], first["userscript"])
	}
	if string(last["date"]) != `"`+c.day()+`"` || string(last["android"]) != `{"0.1.66":1}` || string(last["userscript"]) != `{"3.24":2}` {
		t.Fatalf("last: %v", last)
	}
	if len(first) != 3 {
		t.Fatalf("keys: %v", first)
	}

	var nothing *counts
	if w := get(nothing.serveStats(newLimiter(100, time.Minute), c.Now), "/stats", "x"); w.Code != 503 {
		t.Fatalf("without counts: %d", w.Code)
	}
}
