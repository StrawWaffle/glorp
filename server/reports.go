package main

import (
	"cmp"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// Problem reports, sent from the app's and the userscript's "Report a problem".
// The iPhone build (branch ios) reports too, though `/latest` doesn't count it yet.
// One file per report in the data folder, written whole (to a temporary file,
// then renamed), deleted after 90 days:
//
//	reports/GLORP-7Q4KX2.json {"code","received","app","version","device","what","details","nick"}
//
// Not readable over HTTP: the binary's `reports` subcommand reads them.
// Nothing about the sender is kept but what they wrote; the address is used in
// memory for the rate limit only.
type reportStore struct {
	dir string
	mu  sync.Mutex
}

type report struct {
	Code     string  `json:"code"`
	Received int64   `json:"received"`
	App      string  `json:"app"`
	Version  string  `json:"version"`
	Device   string  `json:"device"`
	What     string  `json:"what"`
	Details  string  `json:"details"`
	Nick     *string `json:"nick"`
}

const (
	reportLifetime   = 90 * 24 * time.Hour
	maxReportBody    = 256 << 10
	maxReportWhat    = 4_000
	maxReportDetails = 200_000
	maxReportDevice  = 200
	maxReportNick    = 40
	// Crockford's base32: no I, L, O or U.
	crockford = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
)

var codeShape = regexp.MustCompile(`^GLORP-[0-9A-HJKMNP-TV-Z]{6}$`)

func openReportStore(dir string) (*reportStore, error) {
	s := &reportStore{dir: filepath.Join(dir, "reports")}
	if err := os.MkdirAll(s.dir, 0o700); err != nil {
		return nil, err
	}
	return s, nil
}

func newCode() string {
	b := make([]byte, 6)
	_, _ = rand.Read(b) // never fails (crypto/rand)
	for i := range b {
		b[i] = crockford[int(b[i])%len(crockford)] // 256 is a multiple of 32: no bias
	}
	return "GLORP-" + string(b)
}

func (s *reportStore) path(code string) (string, error) {
	if !codeShape.MatchString(code) {
		return "", errors.New("not a report code (GLORP- and six letters or digits)")
	}
	return filepath.Join(s.dir, code+".json"), nil
}

// add stores [r] under a new code, which it gives.
func (s *reportStore) add(r report) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for range 10 {
		r.Code = newCode()
		path, _ := s.path(r.Code)
		if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
			continue
		}
		raw, err := json.Marshal(r)
		if err != nil {
			return "", err
		}
		return r.Code, writeAtomic(path, raw)
	}
	return "", errors.New("no free code")
}

func (s *reportStore) get(code string) (report, error) {
	path, err := s.path(code)
	if err != nil {
		return report{}, err
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return report{}, err
	}
	var r report
	if err := json.Unmarshal(raw, &r); err != nil {
		return report{}, fmt.Errorf("%s: %w", code, err)
	}
	return r, nil
}

func (s *reportStore) remove(code string) error {
	path, err := s.path(code)
	if err != nil {
		return err
	}
	return os.Remove(path)
}

// list is every report not yet expired, newest first. It deletes the expired ones.
func (s *reportStore) list(now time.Time) ([]report, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entries, err := os.ReadDir(s.dir)
	if err != nil {
		return nil, err
	}
	var out []report
	for _, e := range entries {
		code, ok := strings.CutSuffix(e.Name(), ".json")
		if !ok || !codeShape.MatchString(code) {
			continue
		}
		r, err := s.get(code)
		if err != nil {
			logf("reports: %v", err)
			continue
		}
		if now.UnixMilli()-r.Received > reportLifetime.Milliseconds() {
			if err := s.remove(code); err != nil {
				logf("reports: couldn't delete an expired report: %v", err)
			}
			continue
		}
		out = append(out, r)
	}
	slices.SortFunc(out, func(a, b report) int { return cmp.Compare(b.Received, a.Received) })
	return out, nil
}

// Reports is POST /report.
type Reports struct {
	store *reportStore
	now   func() time.Time
	perIP *limiter
	// At most perDay reports stored per UTC day, from everyone together.
	perDay int
	mu     sync.Mutex
	day    string
	today  int
}

func NewReports(store *reportStore, now func() time.Time) *Reports {
	if now == nil {
		now = time.Now
	}
	return &Reports{store: store, now: now, perIP: newLimiter(5, time.Hour), perDay: 300}
}

// Sweep deletes expired reports every hour until [stop] closes.
func (rs *Reports) Sweep(stop <-chan struct{}) {
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-stop:
			return
		case <-t.C:
			if _, err := rs.store.list(rs.now()); err != nil {
				logf("reports: %v", err)
			}
		}
	}
}

// takeDaily counts one more report today, or says the day's are used up.
func (rs *Reports) takeDaily() bool {
	rs.mu.Lock()
	defer rs.mu.Unlock()
	if day := rs.now().UTC().Format(time.DateOnly); day != rs.day {
		rs.day, rs.today = day, 0
	}
	if rs.today >= rs.perDay {
		return false
	}
	rs.today++
	return true
}

func (rs *Reports) giveBackDaily() {
	rs.mu.Lock()
	defer rs.mu.Unlock()
	if rs.today > 0 {
		rs.today--
	}
}

func (rs *Reports) serve(w http.ResponseWriter, r *http.Request) {
	if rs == nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "reports aren't taken on this server"})
		return
	}
	if !rs.perIP.allow(clientIP(r)) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "too many reports from here; try again in an hour"})
		return
	}
	if media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || media != "application/json" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "send JSON (Content-Type: application/json)"})
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxReportBody))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "a report is 256 KB at most"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "couldn't read the report"})
		return
	}
	var in struct {
		App     string  `json:"app"`
		Version string  `json:"version"`
		Device  string  `json:"device"`
		What    string  `json:"what"`
		Details string  `json:"details"`
		Nick    *string `json:"nick"`
	}
	if err := json.Unmarshal(raw, &in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "the report isn't the JSON expected"})
		return
	}
	if !slices.Contains(reportApps, in.App) || !validVersion(in.Version) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "app: android, ios or userscript, and its version"})
		return
	}
	if strings.TrimSpace(in.What) == "" && strings.TrimSpace(in.Details) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "the report is empty"})
		return
	}
	if in.Nick != nil && *in.Nick == "" {
		in.Nick = nil
	}
	for _, field := range []struct {
		name, value string
		max         int
	}{{"what", in.What, maxReportWhat}, {"details", in.Details, maxReportDetails}, {"device", in.Device, maxReportDevice}, {"nick", deref(in.Nick), maxReportNick}} {
		if utf8.RuneCountInString(field.value) > field.max {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": fmt.Sprintf("%s: %d characters at most", field.name, field.max)})
			return
		}
	}
	if !rs.takeDaily() {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "too many reports today; try again tomorrow"})
		return
	}
	code, err := rs.store.add(report{
		Received: rs.now().UnixMilli(),
		App:      in.App, Version: in.Version, Device: in.Device,
		What: in.What, Details: in.Details, Nick: in.Nick,
	})
	if err != nil {
		rs.giveBackDaily()
		logf("reports: couldn't save a report: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't save the report"})
		return
	}
	logf("report %s: %s %s, %d bytes", code, in.App, in.Version, len(raw))
	writeJSON(w, http.StatusOK, map[string]string{"code": code})
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// reportsCommand is `glorp-api reports list|show CODE|delete CODE`, for reading reports
// on the server (docker exec). It gives the exit code.
func reportsCommand(args []string, dataDir string, out, errOut io.Writer, now time.Time) int {
	usage := func() int {
		fmt.Fprintln(errOut, "usage: glorp-api reports list | show CODE | delete CODE")
		return 2
	}
	if len(args) == 0 {
		return usage()
	}
	store, err := openReportStore(dataDir)
	if err != nil {
		fmt.Fprintf(errOut, "reports: %v\n", err)
		return 1
	}
	code := ""
	if len(args) == 2 {
		code = strings.ToUpper(strings.TrimSpace(args[1]))
		if !strings.HasPrefix(code, "GLORP-") {
			code = "GLORP-" + code
		}
	}
	switch {
	case args[0] == "list" && len(args) == 1:
		list, err := store.list(now)
		if err != nil {
			fmt.Fprintf(errOut, "reports: %v\n", err)
			return 1
		}
		if len(list) == 0 {
			fmt.Fprintln(out, "no reports")
		}
		for _, r := range list {
			nick := "-"
			if r.Nick != nil {
				nick = printable(*r.Nick, true)
			}
			fmt.Fprintf(out, "%s  %s  %s %s  %s  %s\n", r.Code, time.UnixMilli(r.Received).UTC().Format("2006-01-02 15:04"),
				r.App, printable(r.Version, true), nick, cut(printable(r.What, true), 60))
		}
		return 0
	case args[0] == "show" && code != "":
		r, err := store.get(code)
		if err != nil {
			fmt.Fprintf(errOut, "reports: %v\n", err)
			return 1
		}
		nick := "(none)"
		if r.Nick != nil {
			nick = printable(*r.Nick, true)
		}
		fmt.Fprintf(out, "code:     %s\nreceived: %s\napp:      %s %s\ndevice:   %s\nnick:     %s\n\nwhat:\n%s\n\ndetails:\n%s\n",
			r.Code, time.UnixMilli(r.Received).UTC().Format("2006-01-02 15:04:05 UTC"), r.App, printable(r.Version, true),
			printable(r.Device, true), nick, printable(r.What, false), printable(r.Details, false))
		return 0
	case args[0] == "delete" && code != "":
		if err := store.remove(code); err != nil {
			fmt.Fprintf(errOut, "reports: %v\n", err)
			return 1
		}
		fmt.Fprintf(out, "deleted %s\n", code)
		return 0
	}
	return usage()
}

// printable keeps a sender's text from driving the terminal: control characters (escape
// sequences among them) become U+FFFD; line breaks and tabs stay unless [oneLine].
func printable(s string, oneLine bool) string {
	return strings.Map(func(c rune) rune {
		switch {
		case (c == '\n' || c == '\t') && !oneLine:
			return c
		case c == '\n' || c == '\t' || c == '\r':
			return ' '
		case unicode.IsControl(c) || c == ' ' || c == ' ':
			return '�'
		}
		return c
	}, s)
}

func cut(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n-1]) + "…"
}
