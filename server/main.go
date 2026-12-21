// The Glorp API service. Mentions and conversations come from StrawWaffle's
// chat archive (dgg-archive, archive.go): the app asks for mentions in the
// background for its notifications, so phones need neither a chat connection
// nor the site's login for them. One anonymous connection to destiny.gg chat
// watches broadcasts to tell phones about movie-night votes, and it keeps
// Glorp's own settings for settings sync.
//
//	GET /mentions?nick=<name>&since=<ms>|before=<ms>  →  {"mentions":[{"id","nick","text","at","flairs"}...],"windowFrom":ms}
//	GET /convo?from=<ms>[&to=<ms>][&users=a,b][&after=<ms>]  →  {"messages":[...as mentions],"next":ms|null}
//	GET /health                           →  {"connected":true}
//	GET /votes, GET /votes/live           →  dinkdonk.mov movie-night votes (votes.go)
//	GET /schedule, /movies, /votes/{kind}/{id}  →  Destiny's schedule with the movie nights, the watch log, a vote's results (schedule.go)
//	/sync/...                             →  settings sync, signed in with destiny.gg (sync.go)
//	GET /latest?app&version[&tests][&count]  →  the newest release, counting versions (latest.go, counts.go)
//	GET /stats                            →  the version counts per day (counts.go)
//	POST /report                          →  a problem report, kept 90 days (reports.go)
//	GET /polls, /poll/<id>, /polls/makers, /polls/yeevpepe, /links, /links/<id>/reactions, /modstate  →  from the archive (community.go)
//
// Mentions and votes keep nothing about who asks. `glorp-api reports list|show|delete`
// reads the stored reports.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "reports" {
		os.Exit(reportsCommand(os.Args[2:], env("DATA_DIR", "/data"), os.Stdout, os.Stderr, time.Now()))
	}
	listen := flag.String("listen", env("LISTEN", ":8080"), "address to serve on")
	chatURL := flag.String("chat", env("CHAT_URL", "ws://dgg-archive-relay:8000/ws"), "chat socket: the chat archive's relay")
	chatFallback := flag.String("chat-fallback", env("CHAT_FALLBACK_URL", "wss://chat.destiny.gg/ws"), "destiny.gg chat, when the relay doesn't answer (empty: none)")
	archiveURL := flag.String("archive", env("ARCHIVE_URL", "http://dgg-archive:8000"), "StrawWaffle's chat archive")
	modstateURL := flag.String("modstate", env("MODSTATE_URL", "http://dgg-archive-relay:8000/modstate"), "nukes and mutelinks: the chat archive's relay")
	dataDir := flag.String("data", env("DATA_DIR", "/data"), "folder for settings sync's files")
	check := flag.Bool("check", false, "ask a running server's /health and exit 0 if chat is connected (for Docker's health check)")
	flag.Parse()
	if *check {
		os.Exit(healthCheck(*listen))
	}

	archive := &Archive{URL: *archiveURL, Client: &http.Client{Timeout: 10 * time.Second}, ModstateURL: *modstateURL}
	votes := NewVotes(dinkdonkTitle(&http.Client{Timeout: 10 * time.Second}))
	chat := &Chat{
		URL:      *chatURL,
		Fallback: *chatFallback,
		OnBroadcast: func(text string, at int64) {
			if vote, ok := voteIn(text, at); ok {
				go votes.Add(vote, time.Now())
			}
		},
	}
	syncer, err := NewSync(SyncConfig{
		ClientID:     os.Getenv("GLORP_DGG_CLIENT_ID"),
		ClientSecret: os.Getenv("GLORP_DGG_CLIENT_SECRET"),
		PublicURL:    env("GLORP_PUBLIC_URL", "https://glorp-api.strawwaffle.dev"),
		DggURL:       "https://www.destiny.gg",
		DataDir:      *dataDir,
	})
	if err != nil {
		// Everything else still runs; /sync answers 503.
		log.Printf("sync: off (%v)", err)
	} else {
		log.Printf("sync: on, %d devices", syncer.store.devices())
	}
	versionCounts, err := openCounts(*dataDir)
	if err != nil {
		log.Printf("counts: off (%v)", err)
	}
	latest := NewLatest(LatestConfig{
		RepoAPI:       "https://api.github.com/repos/StrawWaffle/glorp",
		UserscriptURL: "https://strawwaffle.dev/glorp/userscript/glorp.user.js",
	}, versionCounts)
	var reports *Reports
	if reportFiles, err := openReportStore(*dataDir); err != nil {
		log.Printf("reports: off (%v)", err)
	} else {
		reports = NewReports(reportFiles, nil)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go chat.Run(ctx)
	if syncer != nil {
		go syncer.Sweep(ctx.Done())
	}
	if reports != nil {
		go reports.Sweep(ctx.Done())
	}
	if versionCounts != nil {
		go func() {
			t := time.NewTicker(time.Hour)
			defer t.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case now := <-t.C:
					versionCounts.sweep(now)
				}
			}
		}()
	}

	server := &http.Server{
		Addr:              *listen,
		Handler:           routes(archive, chat, votes, syncer, latest, reports, newLimiter(60, time.Minute)),
		ReadHeaderTimeout: 5 * time.Second,
		// A sync sign-in waits on destiny.gg twice (8 s each at most).
		WriteTimeout: 20 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdown)
	}()
	log.Printf("serving on %s, mentions from %s", *listen, *archiveURL)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}

var nickShape = regexp.MustCompile(`^\w{3,20}$`)

const (
	maxMentions = 50
	convoPage   = 200
	maxUsers    = 10
)

func routes(archive *Archive, chat *Chat, votes *Votes, syncer *Sync, latest *Latest, reports *Reports, limit *limiter) http.Handler {
	mux := http.NewServeMux()
	syncer.Mount(mux)
	client := archive.Client
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	mountCommunity(mux, newUpstream(client), archive.URL, archive.ModstateURL, limit)
	mountMovies(mux, newMovies(&http.Client{Timeout: 20 * time.Second}), limit)
	mux.HandleFunc("GET /latest", latest.serve)
	mux.HandleFunc("GET /stats", latest.counts.serveStats(limit, latest.cfg.Now))
	mux.HandleFunc("POST /report", reports.serve)
	mux.HandleFunc("GET /votes", func(w http.ResponseWriter, r *http.Request) {
		if !limit.allow(clientIP(r)) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		writeJSON(w, http.StatusOK, votes.State(time.Now()))
	})
	mux.HandleFunc("GET /votes/live", votes.serveLive)
	mux.HandleFunc("GET /mentions", func(w http.ResponseWriter, r *http.Request) {
		if !limit.allow(clientIP(r)) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		q := r.URL.Query()
		nick := q.Get("nick")
		if !nickShape.MatchString(nick) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nick: 3 to 20 letters, digits or _"})
			return
		}
		before, _ := strconv.ParseInt(q.Get("before"), 10, 64)
		since, err := strconv.ParseInt(q.Get("since"), 10, 64)
		if err != nil {
			since = time.Now().Add(-time.Hour).UnixMilli()
		}
		lines, windowFrom, err := archive.Mentions(r.Context(), nick, since, before, maxMentions)
		if err != nil {
			log.Printf("mentions: %v", err)
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "the chat archive didn't answer"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"mentions": lines, "windowFrom": windowFrom})
	})
	mux.HandleFunc("GET /convo", func(w http.ResponseWriter, r *http.Request) {
		if !limit.allow(clientIP(r)) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		q := r.URL.Query()
		from, err := strconv.ParseInt(q.Get("from"), 10, 64)
		if err != nil || from <= 0 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "from: a time in milliseconds"})
			return
		}
		now := time.Now().UnixMilli()
		to, err := strconv.ParseInt(q.Get("to"), 10, 64)
		if err != nil || to > now {
			to = now
		}
		after, err := strconv.ParseInt(q.Get("after"), 10, 64)
		if err != nil || after < from-1 {
			after = from - 1
		}
		var users []string
		for _, u := range strings.Split(q.Get("users"), ",") {
			if u = strings.TrimSpace(u); u == "" {
				continue
			}
			if !nickShape.MatchString(u) {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "users: names of 3 to 20 letters, digits or _"})
				return
			}
			users = append(users, u)
		}
		if len(users) > maxUsers {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "users: at most 10"})
			return
		}
		lines, next, err := archive.Convo(r.Context(), users, after, to, convoPage)
		if err != nil {
			log.Printf("convo: %v", err)
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "the chat archive didn't answer"})
			return
		}
		body := map[string]any{"messages": lines, "next": nil}
		if next > 0 {
			body["next"] = next
		}
		writeJSON(w, http.StatusOK, body)
	})
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		status := http.StatusOK
		if !chat.Connected() {
			status = http.StatusServiceUnavailable
		}
		writeJSON(w, status, map[string]any{"connected": chat.Connected()})
	})
	return mux
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

// clientIP is who is asking, for rate limits only: never stored or logged. The service sits
// directly behind the Cloudflare tunnel, which sets CF-Connecting-IP itself (overwriting one a
// caller sends), so that is trusted; compose publishes the port for the tunnel only. Headers a
// caller can set through the tunnel (X-Real-IP, X-Forwarded-For) are ignored. Without the header
// it is the connection's address.
func clientIP(r *http.Request) string {
	if ip := r.Header.Get("CF-Connecting-IP"); ip != "" {
		return ip
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// limiter allows each caller so many requests per window, in memory only.
type limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	counts map[string]int
	reset  time.Time
}

func newLimiter(max int, window time.Duration) *limiter {
	return &limiter{max: max, window: window, counts: map[string]int{}, reset: time.Now().Add(window)}
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if now := time.Now(); now.After(l.reset) {
		clear(l.counts)
		l.reset = now.Add(l.window)
	}
	l.counts[key]++
	return l.counts[key] <= l.max
}

func healthCheck(listen string) int {
	_, port, err := net.SplitHostPort(listen)
	if err != nil {
		return 1
	}
	client := http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get("http://127.0.0.1:" + port + "/health")
	if err != nil {
		return 1
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

func env(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}
