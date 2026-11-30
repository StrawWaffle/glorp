package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func newReportsForTest(t *testing.T, c *clock) (*Reports, string) {
	dir := t.TempDir()
	store, err := openReportStore(dir)
	if err != nil {
		t.Fatal(err)
	}
	return NewReports(store, c.Now), dir
}

func post(h http.Handler, body, ip string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodPost, "/report", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json; charset=utf-8")
	r.Header.Set("CF-Connecting-IP", ip)
	h.ServeHTTP(w, r)
	return w
}

func reportJSON(fields map[string]any) string {
	body := map[string]any{"app": "android", "version": "0.1.67", "device": "Pixel 9a, Android 16", "what": "The player stopped", "details": "crash\nlog", "nick": nil}
	for k, v := range fields {
		body[k] = v
	}
	raw, _ := json.Marshal(body)
	return string(raw)
}

func TestReportIsStoredWithACode(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	rs, dir := newReportsForTest(t, c)
	var logged []string
	saved := logf
	logf = func(format string, args ...any) { logged = append(logged, fmt.Sprintf(format, args...)) }
	t.Cleanup(func() { logf = saved })

	body := reportJSON(map[string]any{"nick": "Glorpy"})
	w := post(http.HandlerFunc(rs.serve), body, "203.0.113.7")
	var got struct{ Code string }
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil || !codeShape.MatchString(got.Code) {
		t.Fatalf("report: %d %s", w.Code, w.Body)
	}
	raw, err := os.ReadFile(filepath.Join(dir, "reports", got.Code+".json"))
	if err != nil {
		t.Fatal(err)
	}
	want := fmt.Sprintf(`{"code":%q,"received":%d,"app":"android","version":"0.1.67","device":"Pixel 9a, Android 16","what":"The player stopped","details":"crash\nlog","nick":"Glorpy"}`,
		got.Code, c.Now().UnixMilli())
	if string(raw) != want {
		t.Fatalf("stored:\n%s\nwant\n%s", raw, want)
	}
	if len(logged) != 1 || logged[0] != fmt.Sprintf("report %s: android 0.1.67, %d bytes", got.Code, len(body)) {
		t.Fatalf("log: %q", logged)
	}
	if strings.Contains(string(raw), "203.0.113.7") || strings.Contains(strings.Join(logged, ""), "203.0.113.7") {
		t.Fatal("the address was kept")
	}
	// The code's letters: Crockford's, never I, L, O or U.
	for range 2000 {
		if code := newCode(); !codeShape.MatchString(code) || strings.ContainsAny(code[6:], "ILOU") {
			t.Fatalf("code %q", code)
		}
	}
}

func TestReportLimitsAndBadBodies(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	rs, _ := newReportsForTest(t, c)
	rs.perIP = newLimiter(1000, time.Hour)
	h := http.HandlerFunc(rs.serve)
	ip := 0
	send := func(body string) int { ip++; return post(h, body, fmt.Sprint("198.51.100.", ip)).Code }

	for name, tc := range map[string]struct {
		body string
		want int
	}{
		"not JSON":         {"{nope", 400},
		"other app":        {reportJSON(map[string]any{"app": "windows"}), 400},
		"ios":              {reportJSON(map[string]any{"app": "ios", "version": "0.1.67", "device": "iPhone15,2, iOS 18.1"}), 200},
		"bad version":      {reportJSON(map[string]any{"version": "latest"}), 400},
		"empty":            {reportJSON(map[string]any{"what": " ", "details": ""}), 400},
		"details only":     {reportJSON(map[string]any{"what": ""}), 200},
		"what at limit":    {reportJSON(map[string]any{"what": strings.Repeat("é", maxReportWhat)}), 200},
		"what over":        {reportJSON(map[string]any{"what": strings.Repeat("a", maxReportWhat+1)}), 413},
		"device over":      {reportJSON(map[string]any{"device": strings.Repeat("a", maxReportDevice+1)}), 413},
		"nick over":        {reportJSON(map[string]any{"nick": strings.Repeat("a", maxReportNick+1)}), 413},
		"details over":     {reportJSON(map[string]any{"details": strings.Repeat("a", maxReportDetails+1)}), 413},
		"body over":        {reportJSON(map[string]any{"details": strings.Repeat("ab", maxReportBody/2)}), 413},
		"details at limit": {reportJSON(map[string]any{"details": strings.Repeat("a", maxReportDetails)}), 200},
	} {
		if got := send(tc.body); got != tc.want {
			t.Errorf("%s: %d, want %d", name, got, tc.want)
		}
	}
	// Not sent as JSON.
	r := httptest.NewRequest(http.MethodPost, "/report", strings.NewReader(reportJSON(nil)))
	r.Header.Set("Content-Type", "text/plain")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 400 {
		t.Fatalf("text/plain: %d", w.Code)
	}

	// Five per address per hour.
	rs.perIP = newLimiter(5, time.Hour)
	for i := range 6 {
		w := post(h, reportJSON(nil), "203.0.113.50")
		if want := map[bool]int{true: 200, false: 429}[i < 5]; w.Code != want {
			t.Fatalf("report %d from one address: %d", i+1, w.Code)
		}
		if w.Code == 429 && !strings.Contains(w.Body.String(), `"error"`) {
			t.Fatalf("429 body: %s", w.Body)
		}
	}
	// So many per day from everyone, then a new UTC day starts over.
	rs.perIP = newLimiter(1000, time.Hour)
	rs.perDay = rs.today + 2
	if send(reportJSON(nil)) != 200 || send(reportJSON(nil)) != 200 || send(reportJSON(nil)) != 429 {
		t.Fatal("daily limit")
	}
	c.set("2026-12-01T00:00:00Z")
	if send(reportJSON(nil)) != 200 {
		t.Fatal("next day")
	}

	var off *Reports
	if w := post(http.HandlerFunc(off.serve), reportJSON(nil), "x"); w.Code != 503 {
		t.Fatalf("without a data folder: %d", w.Code)
	}
}

// The iPhone build may send reports, but /latest doesn't count it yet.
func TestIOSReportsButIsNotCounted(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	rs, dir := newReportsForTest(t, c)
	w := post(http.HandlerFunc(rs.serve), reportJSON(map[string]any{"app": "ios", "device": "iPhone15,2, iOS 18.1"}), "203.0.113.8")
	var got struct{ Code string }
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil {
		t.Fatalf("report: %d %s", w.Code, w.Body)
	}
	raw, err := os.ReadFile(filepath.Join(dir, "reports", got.Code+".json"))
	if err != nil || !strings.Contains(string(raw), `"app":"ios"`) {
		t.Fatalf("stored: %s %v", raw, err)
	}
	counted, err := openCounts(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if counted.add("ios", "0.1.67", "a", c.Now()) || len(counted.days) != 0 {
		t.Fatal("ios was counted")
	}
}

func TestReportsExpireAfter90Days(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	rs, dir := newReportsForTest(t, c)
	h := http.HandlerFunc(rs.serve)
	var old, recent struct{ Code string }
	_ = json.Unmarshal(post(h, reportJSON(nil), "a").Body.Bytes(), &old)
	c.add(10 * 24 * time.Hour)
	_ = json.Unmarshal(post(h, reportJSON(nil), "b").Body.Bytes(), &recent)

	c.add(79 * 24 * time.Hour) // 89 days after the first
	if list, err := rs.store.list(c.Now()); err != nil || len(list) != 2 || list[0].Code != recent.Code {
		t.Fatalf("at 89 days: %v %v", list, err)
	}
	c.add(2 * 24 * time.Hour) // 91
	list, err := rs.store.list(c.Now())
	if err != nil || len(list) != 1 || list[0].Code != recent.Code {
		t.Fatalf("at 91 days: %v %v", list, err)
	}
	if _, err := os.Stat(filepath.Join(dir, "reports", old.Code+".json")); !os.IsNotExist(err) {
		t.Fatalf("expired file still there: %v", err)
	}
}

func TestReportsCommand(t *testing.T) {
	c := newClock("2026-11-30T10:00:00Z")
	rs, dir := newReportsForTest(t, c)
	h := http.HandlerFunc(rs.serve)
	var first, second struct{ Code string }
	_ = json.Unmarshal(post(h, reportJSON(map[string]any{"what": "Escape \x1b[31mred\x1b[0m"}), "a").Body.Bytes(), &first)
	c.add(time.Hour)
	_ = json.Unmarshal(post(h, reportJSON(map[string]any{"app": "userscript", "version": "3.24", "nick": "Glorpy", "what": strings.Repeat("long ", 30)}), "b").Body.Bytes(), &second)

	run := func(args ...string) (int, string, string) {
		var out, errOut bytes.Buffer
		code := reportsCommand(args, dir, &out, &errOut, c.Now())
		return code, out.String(), errOut.String()
	}
	code, out, _ := run("list")
	lines := strings.Split(strings.TrimSuffix(out, "\n"), "\n")
	if code != 0 || len(lines) != 2 {
		t.Fatalf("list: %d %q", code, out)
	}
	if !strings.HasPrefix(lines[0], second.Code+"  2026-11-30 11:00  userscript 3.24  Glorpy  long long") || !strings.HasSuffix(lines[0], "…") {
		t.Fatalf("newest first: %q", lines[0])
	}
	if lines[1] != first.Code+"  2026-11-30 10:00  android 0.1.67  -  Escape �[31mred�[0m" {
		t.Fatalf("second line: %q", lines[1])
	}

	code, out, _ = run("show", strings.ToLower(first.Code))
	if code != 0 || !strings.Contains(out, "code:     "+first.Code) || !strings.Contains(out, "received: 2026-11-30 10:00:00 UTC") ||
		!strings.Contains(out, "nick:     (none)") || !strings.Contains(out, "details:\ncrash\nlog\n") || strings.Contains(out, "\x1b") {
		t.Fatalf("show: %d %q", code, out)
	}
	if code, _, _ := run("show", strings.TrimPrefix(second.Code, "GLORP-")); code != 0 {
		t.Fatal("show without the prefix")
	}

	if code, out, _ := run("delete", first.Code); code != 0 || out != "deleted "+first.Code+"\n" {
		t.Fatalf("delete: %d %q", code, out)
	}
	if code, _, errOut := run("show", first.Code); code != 1 || errOut == "" {
		t.Fatalf("show deleted: %d", code)
	}
	if code, _, _ := run("delete", "../tokens"); code != 1 {
		t.Fatal("a path as a code")
	}
	for _, args := range [][]string{{}, {"list", "x"}, {"show"}, {"frobnicate"}} {
		if code, _, errOut := run(args...); code != 2 || !strings.Contains(errOut, "usage") {
			t.Fatalf("%q: %d %q", args, code, errOut)
		}
	}
	_, _ = rs.store.list(c.Now())
	c.add(91 * 24 * time.Hour)
	if code, out, _ := run("list"); code != 0 || out != "no reports\n" {
		t.Fatalf("after expiry: %q", out)
	}
}
