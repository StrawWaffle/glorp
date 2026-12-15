package main

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Polls, links, nukes and mutelinks, from the chat archive rather than
// mitchdev.net, linkers.ooo and vyneer.me (plan step 7). Each answer is the archive's own, passed
// through and kept a short while, so a room full of phones asks it once:
//
//	GET /polls?before|after=<id>&search=&startedBy=&sort=asc  →  mitchdev.net's /dgg/polls shape
//	GET /poll/<id>                                             →  {"data":{...poll}}
//	GET /polls/makers                                          →  [{"name","count"}]
//	GET /polls/yeevpepe                                        →  {"totalYee","totalPepe","points":[...]}
//	GET /links?sort=&timeframe=&types=&nsfw=&user=&offset=&limit=  →  linkers.ooo's /api/media-links shape, ~35 days
//	GET /links/<id>/reactions                                  →  {"messages":[{"timestamp","user","message","user_flairs"}]}
//	GET /modstate  →  {"nukes":[{"word","type","duration","by","at","until"}],"mutelinks":{"status","duration","user","at"}|null,"updatedAt","stale"}
//
// Polls come from every chat poll since 2026-11-09 and, before that, a copy
// of mitchdev.net's archive. Nukes and mutelinks are read from the chat bot's
// own answers by the archive's relay. Banned phrases aren't here: they were
// set long before the archive's frames start, so the app still asks vyneer.me.

type upstream struct {
	Client *http.Client
	mu     sync.Mutex
	cache  map[string]cached
}

type cached struct {
	status int
	body   []byte
	until  time.Time
}

const maxCached = 500

func newUpstream(client *http.Client) *upstream {
	return &upstream{Client: client, cache: map[string]cached{}}
}

// fetch answers from the cache while it's fresh, else asks u. Only 200 and 404
// answers are kept; anything else is an error.
func (up *upstream) fetch(ctx context.Context, u string, ttl time.Duration, now time.Time) (int, []byte, error) {
	up.mu.Lock()
	if c, ok := up.cache[u]; ok && now.Before(c.until) {
		up.mu.Unlock()
		return c.status, c.body, nil
	}
	up.mu.Unlock()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return 0, nil, err
	}
	resp, err := up.Client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return 0, nil, err
	}
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNotFound {
		return 0, nil, fmt.Errorf("%s: %s", u, resp.Status)
	}
	up.mu.Lock()
	if len(up.cache) >= maxCached {
		for k, c := range up.cache {
			if !now.Before(c.until) || len(up.cache) >= maxCached {
				delete(up.cache, k)
			}
		}
	}
	up.cache[u] = cached{resp.StatusCode, body, now.Add(ttl)}
	up.mu.Unlock()
	return resp.StatusCode, body, nil
}

var (
	pollID    = regexp.MustCompile(`^\d{1,12}$`)
	pollQuery = []string{"before", "after", "search", "startedBy", "sort"}
	linkQuery = []string{"limit", "offset", "nsfw", "sort", "timeframe", "types", "user"}
)

func mountCommunity(mux *http.ServeMux, up *upstream, archiveURL, modstateURL string, limit *limiter) {
	archive := strings.TrimRight(archiveURL, "/")
	serve := func(w http.ResponseWriter, r *http.Request, u string, ttl time.Duration) {
		if !limit.allow(clientIP(r)) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		status, body, err := up.fetch(r.Context(), u, ttl, time.Now())
		if err != nil {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "the chat archive didn't answer"})
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", fmt.Sprintf("public, max-age=%d", int(ttl.Seconds())))
		w.WriteHeader(status)
		w.Write(body)
	}
	mux.HandleFunc("GET /polls", func(w http.ResponseWriter, r *http.Request) {
		q := url.Values{}
		for _, k := range pollQuery {
			if v := strings.TrimSpace(r.URL.Query().Get(k)); v != "" && len(v) <= 100 {
				q.Set(k, v)
			}
		}
		for _, k := range []string{"before", "after"} {
			if v := q.Get(k); v != "" && !pollID.MatchString(v) {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": k + ": a poll id"})
				return
			}
		}
		serve(w, r, archive+"/polls?"+q.Encode(), 30*time.Second)
	})
	mux.HandleFunc("GET /poll/{id}", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !pollID.MatchString(id) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "a poll id"})
			return
		}
		serve(w, r, archive+"/poll/"+id, 5*time.Minute)
	})
	mux.HandleFunc("GET /polls/makers", func(w http.ResponseWriter, r *http.Request) {
		serve(w, r, archive+"/polls/makers", 10*time.Minute)
	})
	mux.HandleFunc("GET /polls/yeevpepe", func(w http.ResponseWriter, r *http.Request) {
		serve(w, r, archive+"/polls/yeevpepe", 10*time.Minute)
	})
	mux.HandleFunc("GET /links", func(w http.ResponseWriter, r *http.Request) {
		q := url.Values{}
		for _, k := range linkQuery {
			if v := strings.TrimSpace(r.URL.Query().Get(k)); v != "" && len(v) <= 100 {
				q.Set(k, v)
			}
		}
		serve(w, r, archive+"/links?"+q.Encode(), 30*time.Second)
	})
	mux.HandleFunc("GET /links/{id}/reactions", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !pollID.MatchString(id) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "a link id"})
			return
		}
		serve(w, r, archive+"/links/"+id+"/reaction-messages", time.Minute)
	})
	mux.HandleFunc("GET /modstate", func(w http.ResponseWriter, r *http.Request) {
		serve(w, r, modstateURL, 5*time.Second)
	})
}
