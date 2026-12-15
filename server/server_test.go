package main

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestBroadcastsInFrames(t *testing.T) {
	b := `BROADCAST {"data":"https://dinkdonk.mov/poll/x","timestamp":1795400612944}`
	got := broadcastsIn(b)
	if len(got) != 1 || got[0] != (broadcast{Text: "https://dinkdonk.mov/poll/x", At: 1795400612944}) {
		t.Fatalf("BROADCAST: %+v", got)
	}
	history, _ := json.Marshal([]string{b, `MSG {"nick":"Other","timestamp":1795400613000,"data":"x"}`})
	if got := broadcastsIn("HISTORY " + string(history)); len(got) != 1 {
		t.Fatalf("HISTORY: %+v", got)
	}
}

// fakeArchive answers /mentions and /chat/range from rows, as dgg-archive does.
func fakeArchive(t *testing.T, rows []archiveRow) (*Archive, *[]url.Values) {
	asked := &[]url.Values{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		*asked = append(*asked, q)
		ms := func(name string) int64 {
			f, _ := strconv.ParseFloat(q.Get(name), 64)
			return int64(math.Round(f * 1000))
		}
		limit, _ := strconv.Atoi(q.Get("limit"))
		at := func(row archiveRow) int64 { l, _ := lineOf(row); return l.At }
		switch r.URL.Path {
		case "/mentions":
			out := []archiveRow{}
			for i := len(rows) - 1; i >= 0 && len(out) < limit; i-- {
				if (q.Has("before") && at(rows[i]) < ms("before")) || (q.Has("since") && at(rows[i]) > ms("since")) {
					out = append(out, rows[i])
				}
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"as_of": map[string]any{"window_from": "2026-11-10T00:00:00Z"}, "messages": out})
		case "/chat/range":
			users := map[string]bool{}
			for _, u := range strings.Split(q.Get("users"), ",") {
				if u != "" {
					users[strings.ToLower(u)] = true
				}
			}
			out := []archiveRow{}
			for _, row := range rows {
				if a := at(row); a >= ms("from") && a < ms("to") && (len(users) == 0 || users[strings.ToLower(row.Nick)]) {
					out = append(out, row)
				}
			}
			truncated := len(out) > limit
			if truncated {
				out = out[:limit]
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"truncated": truncated, "messages": out})
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return &Archive{URL: srv.URL, Client: srv.Client()}, asked
}

func row(nick, text string, at int64) archiveRow {
	return archiveRow{Nick: nick, Text: text, TS: time.UnixMilli(at).UTC().Format(time.RFC3339Nano)}
}

func TestMentionsFromTheArchive(t *testing.T) {
	a, _ := fakeArchive(t, []archiveRow{row("Friend", "hey glorp", 1_000), row("Pal", "@Glorp you there?", 2_000), row("Pal", "glorp?", 3_000)})
	got, windowFrom, err := a.Mentions(context.Background(), "Glorp", 1_000, 0, 50)
	if err != nil || len(got) != 2 || got[0].At != 2_000 || got[1].At != 3_000 || windowFrom == 0 {
		t.Fatalf("since, oldest first: %+v %d %v", got, windowFrom, err)
	}
	if got[0].Flairs == nil {
		t.Fatal("flairs should be [] rather than null")
	}
	got, _, _ = a.Mentions(context.Background(), "Glorp", 0, 3_000, 1)
	if len(got) != 1 || got[0].At != 2_000 {
		t.Fatalf("before pages back from the newest: %+v", got)
	}
}

func TestConvoPagesNeverSplitAMillisecond(t *testing.T) {
	rows := []archiveRow{row("a", "1", 1_000), row("b", "2", 2_000), row("a", "3", 2_000), row("b", "4", 3_000), row("c", "5", 4_000)}
	a, _ := fakeArchive(t, rows)
	got, next, err := a.Convo(context.Background(), nil, 999, 10_000, 2)
	// Two fit; the third shares 2000 with the second, so the page stops at 1000.
	if err != nil || len(got) != 1 || got[0].At != 1_000 || next != 1_000 {
		t.Fatalf("page 1: %+v next %d %v", got, next, err)
	}
	got, next, _ = a.Convo(context.Background(), nil, next, 10_000, 2)
	if len(got) != 2 || got[0].ID == got[1].ID || next != 2_000 {
		t.Fatalf("page 2 keeps 2000 whole: %+v next %d", got, next)
	}
	got, next, _ = a.Convo(context.Background(), []string{"B", "c"}, next, 10_000, 2)
	if len(got) != 2 || got[0].Text != "4" || got[1].Text != "5" || next != 0 {
		t.Fatalf("users, to the end: %+v next %d", got, next)
	}
}

func TestConvoHandsBackACursorOverAQuietStretch(t *testing.T) {
	day := int64(24 * time.Hour / time.Millisecond)
	a, asked := fakeArchive(t, []archiveRow{row("a", "late", 1_000+100*day)})
	got, next, err := a.Convo(context.Background(), nil, 0, 200*day, 200)
	if err != nil || len(got) != 0 || next == 0 || len(*asked) != convoRanges {
		t.Fatalf("an empty stretch: %+v next %d asked %d", got, next, len(*asked))
	}
	got, _, _ = a.Convo(context.Background(), []string{"a"}, 0, 200*day, 200)
	if len(got) != 1 {
		t.Fatalf("31-day ranges with users reach it: %+v", got)
	}
}

func TestEndpoints(t *testing.T) {
	// Half a second ago: /convo reads up to now, which excludes a line said this very millisecond.
	now := time.Now().UnixMilli()
	a, _ := fakeArchive(t, []archiveRow{row("Friend", "hi Glorp", now-500)})
	chat := &Chat{}
	h := routes(a, chat, NewVotes(func(Vote) string { return "" }), nil, NewLatest(LatestConfig{}, nil), nil, newLimiter(4, time.Minute))

	get := func(path string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		return w
	}
	w := get("/mentions?nick=Glorp&since=0")
	var body struct{ Mentions []Line }
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &body) != nil || len(body.Mentions) != 1 {
		t.Fatalf("mentions: %d %s", w.Code, w.Body)
	}
	if w := get("/mentions?nick=bad!name"); w.Code != 400 {
		t.Fatalf("bad nick: %d", w.Code)
	}
	if w := get("/convo?from=1&users=a,b!"); w.Code != 400 {
		t.Fatalf("bad users: %d", w.Code)
	}
	if w := get("/convo?from=" + strconv.FormatInt(now-1000, 10)); w.Code != 200 || !strings.Contains(w.Body.String(), "hi Glorp") {
		t.Fatalf("convo: %d %s", w.Code, w.Body)
	}
	if w := get("/mentions?nick=Glorp"); w.Code != 429 {
		t.Fatalf("limit: %d", w.Code)
	}
	if w := get("/health"); w.Code != 503 {
		t.Fatalf("health while not connected: %d", w.Code)
	}
	// Without a data folder: no stats and no reports, the rest as usual.
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/report", nil))
	if w.Code != 503 {
		t.Fatalf("report without a data folder: %d", w.Code)
	}
	if w := get("/latest?app=ios"); w.Code != 400 {
		t.Fatalf("latest: %d", w.Code)
	}
}

func TestRetryDelayStaysInItsWindow(t *testing.T) {
	if d := retryDelay(1, func() float64 { return 0 }); d != 500*time.Millisecond {
		t.Fatal(d)
	}
	if d := retryDelay(10, func() float64 { return 1 }); d != 60*time.Second {
		t.Fatal(d)
	}
}

func TestClientIPBehindCloudflare(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/votes", nil)
	r.RemoteAddr = "172.18.0.5:41234"
	r.Header.Set("CF-Connecting-IP", "203.0.113.7")
	// Headers a caller can send through the tunnel themselves count for nothing.
	r.Header.Set("X-Real-IP", "198.51.100.1")
	r.Header.Set("X-Forwarded-For", "198.51.100.2, 172.18.0.1")
	if got := clientIP(r); got != "203.0.113.7" {
		t.Fatalf("clientIP: %q", got)
	}
	r.Header.Del("CF-Connecting-IP")
	if got := clientIP(r); got != "172.18.0.5" {
		t.Fatalf("without CF-Connecting-IP: %q", got)
	}
}
