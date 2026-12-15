package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestCommunityPassesThroughAndCaches(t *testing.T) {
	var hits atomic.Int32
	var lastQuery atomic.Value
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		lastQuery.Store(r.URL.RawQuery)
		switch {
		case r.URL.Path == "/polls":
			io.WriteString(w, `{"nextCursor":null,"totalCount":1,"data":[{"id":1}]}`)
		case r.URL.Path == "/poll/404":
			w.WriteHeader(http.StatusNotFound)
			io.WriteString(w, `{"detail":"no such poll"}`)
		case r.URL.Path == "/links":
			io.WriteString(w, `{"links":[],"offset":20,"hasMore":false}`)
		case r.URL.Path == "/links/7/reaction-messages":
			io.WriteString(w, `{"messages":[]}`)
		case r.URL.Path == "/modstate":
			io.WriteString(w, `{"nukes":[],"mutelinks":null}`)
		default:
			w.WriteHeader(http.StatusInternalServerError)
		}
	}))
	defer fake.Close()
	a := &Archive{URL: fake.URL, Client: fake.Client(), ModstateURL: fake.URL + "/modstate"}
	srv := httptest.NewServer(routes(a, &Chat{}, NewVotes(func(Vote) string { return "" }), nil, NewLatest(LatestConfig{}, nil), nil, newLimiter(60, time.Minute)))
	defer srv.Close()

	get := func(path string) (int, string) {
		t.Helper()
		resp, err := http.Get(srv.URL + path)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(resp.Body)
		return resp.StatusCode, string(b)
	}

	code, body := get("/polls?search=yee&startedBy=Bing&before=1797214938&junk=1")
	if code != 200 || !strings.Contains(body, `"totalCount":1`) {
		t.Fatalf("polls: %d %s", code, body)
	}
	if q := lastQuery.Load().(string); q != "before=1797214938&search=yee&startedBy=Bing" {
		t.Fatalf("query passed on: %q", q)
	}
	get("/polls?search=yee&startedBy=Bing&before=1797214938")
	if hits.Load() != 1 {
		t.Fatalf("the second ask should come from the cache, archive asked %d times", hits.Load())
	}
	if code, _ := get("/polls?before=abc"); code != 400 {
		t.Fatalf("bad cursor: %d", code)
	}
	if code, _ := get("/poll/404"); code != 404 {
		t.Fatalf("missing poll: %d", code)
	}
	if code, _ := get("/polls/makers"); code != 502 {
		t.Fatalf("archive failing: %d", code)
	}
	if code, _ := get("/links?sort=reactions&timeframe=1d&offset=20&bogus=1"); code != 200 || lastQuery.Load().(string) != "offset=20&sort=reactions&timeframe=1d" {
		t.Fatalf("links: %d %q", code, lastQuery.Load())
	}
	if code, body := get("/links/7/reactions"); code != 200 || body != `{"messages":[]}` {
		t.Fatalf("link reactions: %d %s", code, body)
	}
	if code, _ := get("/links/x/reactions"); code != 400 {
		t.Fatalf("bad link id: %d", code)
	}
	if code, body := get("/modstate"); code != 200 || !strings.Contains(body, `"nukes":[]`) {
		t.Fatalf("modstate: %d %s", code, body)
	}
}
