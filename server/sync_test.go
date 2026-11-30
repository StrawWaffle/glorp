package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"
)

// Worked out apart from the Go code (Python: base64.b64encode(sha256(v + sha256(s).hexdigest()).hexdigest())).
func TestChallengeEncoding(t *testing.T) {
	got := challenge(strings.Repeat("a", 43), "topsecret")
	want := "MGIyNTEwODlkYWViYWY4OTVhMjA4N2VjZmYxZWE2YTI3ZjI5YzliNjFmZjhjNjA2Y2U1Y2JkZGUzYTVmNzBkNg=="
	if got != want {
		t.Fatalf("challenge %q, want %q", got, want)
	}
}

// fakeDgg does what destiny.gg's OAuthController and /api/userinfo do, as far as sync needs.
type fakeDgg struct {
	*httptest.Server
	secret string
	mu     sync.Mutex
	codes  map[string]string // code → challenge, redirect_uri
	tokens map[string]bool
	nick   string
	calls  int
}

func newFakeDgg(t *testing.T, secret string) *fakeDgg {
	f := &fakeDgg{secret: secret, codes: map[string]string{}, tokens: map[string]bool{}, nick: "Glorpy"}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /oauth/token", func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		f.calls++
		q := r.URL.Query()
		stored, ok := f.codes[q.Get("code")]
		// As the PHP: base64_encode(hash('sha256', $verifier . hash('sha256', $secret))).
		hashed := sha256.Sum256([]byte(f.secret))
		sum := sha256.Sum256([]byte(q.Get("code_verifier") + hex.EncodeToString(hashed[:])))
		if !ok || q.Get("grant_type") != "authorization_code" || q.Get("client_id") != "glorp-id" ||
			stored != base64.StdEncoding.EncodeToString([]byte(hex.EncodeToString(sum[:])))+" "+q.Get("redirect_uri") {
			_ = json.NewEncoder(w).Encode(map[string]any{"error": "invalid_grant", "message": "Invalid code_verifier", "code": 500})
			return
		}
		delete(f.codes, q.Get("code"))
		f.tokens["access-1"] = true
		_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "access-1", "refresh_token": "refresh-1", "expires_in": 3600, "scope": "identify", "token_type": "bearer"})
	})
	mux.HandleFunc("GET /api/userinfo", func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		if !f.tokens[r.URL.Query().Get("token")] {
			_ = json.NewEncoder(w).Encode(map[string]any{"error": "invalid_token", "message": "Invalid token", "code": 400})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"nick": f.nick, "username": f.nick, "userId": "4242", "status": "Active"})
	})
	f.Server = httptest.NewServer(mux)
	t.Cleanup(f.Close)
	return f
}

// approve is the person signing in on destiny.gg: the site keeps the challenge under a new code.
func (f *fakeDgg) approve(t *testing.T, location string) (code, state string) {
	u, err := url.Parse(location)
	if err != nil || !strings.HasPrefix(location, f.URL+"/oauth/authorize?") {
		t.Fatalf("not sent to destiny.gg's authorize page: %q", location)
	}
	q := u.Query()
	if q.Get("response_type") != "code" || q.Get("client_id") != "glorp-id" || q.Get("redirect_uri") != "https://api.test/sync/callback" {
		t.Fatalf("authorize query: %v", q)
	}
	if s := q.Get("state"); len(s) > 64 || strings.Trim(s, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") != "" {
		t.Fatalf("state must be alphanumeric, at most 64: %q", s)
	}
	if c := q.Get("code_challenge"); len(c) > 128 {
		t.Fatalf("challenge too long: %d", len(c))
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	code = "code-" + q.Get("state")[:8]
	f.codes[code] = q.Get("code_challenge") + " " + q.Get("redirect_uri")
	return code, q.Get("state")
}

type syncHarness struct {
	t    *testing.T
	dgg  *fakeDgg
	srv  *httptest.Server
	sync *Sync
	now  time.Time
	mu   sync.Mutex
}

func newSyncHarness(t *testing.T) *syncHarness {
	h := &syncHarness{t: t, now: time.UnixMilli(1_800_000_000_000)}
	h.dgg = newFakeDgg(t, "client-secret")
	s, err := NewSync(SyncConfig{
		ClientID: "glorp-id", ClientSecret: "client-secret", PublicURL: "https://api.test/",
		DggURL: h.dgg.URL, DataDir: t.TempDir(), Now: h.clock,
	})
	if err != nil {
		t.Fatal(err)
	}
	h.sync = s
	h.srv = httptest.NewServer(routes(NewStore(time.Hour), &Chat{}, NewVotes(func(Vote) string { return "" }), s, NewLatest(LatestConfig{}, nil), nil, newLimiter(60, time.Minute)))
	t.Cleanup(h.srv.Close)
	return h
}

func (h *syncHarness) clock() time.Time     { h.mu.Lock(); defer h.mu.Unlock(); return h.now }
func (h *syncHarness) wait(d time.Duration) { h.mu.Lock(); h.now = h.now.Add(d); h.mu.Unlock() }

var noRedirects = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func (h *syncHarness) do(method, path, token, body string) (int, string) {
	h.t.Helper()
	req, _ := http.NewRequest(method, h.srv.URL+path, strings.NewReader(body))
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := noRedirects.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	if method == http.MethodGet && strings.HasPrefix(path, "/sync/login") {
		return resp.StatusCode, resp.Header.Get("Location")
	}
	return resp.StatusCode, string(raw)
}

func claimFor(secret string) string { return sha256Hex(secret) }

const secretA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const secretB = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"

// connect goes the whole way and gives the device token.
func (h *syncHarness) connect(secret string) string {
	h.t.Helper()
	status, location := h.do("GET", "/sync/login?claim="+claimFor(secret), "", "")
	if status != http.StatusFound {
		h.t.Fatalf("login: %d", status)
	}
	code, state := h.dgg.approve(h.t, location)
	if status, page := h.do("GET", "/sync/callback?code="+code+"&state="+state, "", ""); status != 200 || !strings.Contains(page, "Glorp now syncs with") {
		h.t.Fatalf("callback: %d %s", status, page)
	}
	status, body := h.do("POST", "/sync/claim", "", `{"claim":"`+secret+`"}`)
	var got struct{ Token, Nick string }
	if status != 200 || json.Unmarshal([]byte(body), &got) != nil || got.Token == "" {
		h.t.Fatalf("claim: %d %s", status, body)
	}
	return got.Token
}

func TestSignInClaimsOnce(t *testing.T) {
	h := newSyncHarness(t)
	if status, _ := h.do("GET", "/sync/login?claim=nothex", "", ""); status != 400 {
		t.Fatalf("bad claim hash: %d", status)
	}
	_, location := h.do("GET", "/sync/login?claim="+claimFor(secretA), "", "")
	code, state := h.dgg.approve(t, location)

	// Before the callback: pending.
	if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretA+`"}`); status != 202 {
		t.Fatalf("pending: %d", status)
	}
	if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretB+`"}`); status != 404 {
		t.Fatalf("unknown: %d", status)
	}
	// A state that wasn't given out.
	if status, _ := h.do("GET", "/sync/callback?code="+code+"&state=madeup", "", ""); status != 400 {
		t.Fatalf("unknown state: %d", status)
	}
	h.dgg.nick = "<b>Glorpy</b>"
	status, page := h.do("GET", "/sync/callback?code="+code+"&state="+state, "", "")
	if status != 200 || !strings.Contains(page, "Glorp now syncs with &lt;b&gt;Glorpy&lt;/b&gt;&#39;s settings.") {
		t.Fatalf("callback: %d %s", status, page)
	}
	// The same state again.
	if status, _ := h.do("GET", "/sync/callback?code="+code+"&state="+state, "", ""); status != 400 {
		t.Fatalf("state reused: %d", status)
	}
	status, body := h.do("POST", "/sync/claim", "", `{"claim":"`+secretA+`"}`)
	if status != 200 || !strings.Contains(body, `"nick":"`+jsonString("<b>Glorpy</b>")+`"`) {
		t.Fatalf("claim: %d %s", status, body)
	}
	if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretA+`"}`); status != 404 {
		t.Fatalf("claimed twice: %d", status)
	}
	// The token works, and what's kept on disk holds only its hash.
	var got struct{ Token string }
	_ = json.Unmarshal([]byte(body), &got)
	if raw, _ := base64.RawURLEncoding.DecodeString(got.Token); len(raw) != 32 {
		t.Fatalf("token isn't 32 bytes of base64url: %q", got.Token)
	}
	if status, _ := h.do("GET", "/sync", got.Token, ""); status != 200 {
		t.Fatalf("token: %d", status)
	}
	if h.sync.store.tokens[sha256Hex(got.Token)] == nil || h.sync.store.tokens[got.Token] != nil {
		t.Fatal("the store should key devices by the token's hash")
	}
}

func TestWrongVerifierFails(t *testing.T) {
	h := newSyncHarness(t)
	_, location := h.do("GET", "/sync/login?claim="+claimFor(secretA), "", "")
	code, state := h.dgg.approve(t, location)
	h.dgg.secret = "another secret" // destiny.gg works the challenge out differently
	if status, _ := h.do("GET", "/sync/callback?code="+code+"&state="+state, "", ""); status != http.StatusBadGateway {
		t.Fatalf("callback: %d", status)
	}
	if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretA+`"}`); status != 404 {
		t.Fatalf("claim after a failed sign-in: %d", status)
	}
}

func TestPendingExpires(t *testing.T) {
	h := newSyncHarness(t)
	_, location := h.do("GET", "/sync/login?claim="+claimFor(secretA), "", "")
	code, state := h.dgg.approve(t, location)
	h.wait(11 * time.Minute)
	if status, _ := h.do("GET", "/sync/callback?code="+code+"&state="+state, "", ""); status != 400 {
		t.Fatalf("late callback: %d", status)
	}
	if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretA+`"}`); status != 404 {
		t.Fatalf("late claim: %d", status)
	}
	// A token not claimed within ten minutes is gone too.
	_, location = h.do("GET", "/sync/login?claim="+claimFor(secretB), "", "")
	code, state = h.dgg.approve(t, location)
	h.do("GET", "/sync/callback?code="+code+"&state="+state, "", "")
	h.wait(11 * time.Minute)
	if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretB+`"}`); status != 404 {
		t.Fatalf("unclaimed token: %d", status)
	}
}

func TestClaimPollingFitsTheLimit(t *testing.T) {
	h := newSyncHarness(t)
	h.do("GET", "/sync/login?claim="+claimFor(secretA), "", "")
	// Every 2 s for a minute, from one address.
	for i := 0; i < 30; i++ {
		if status, _ := h.do("POST", "/sync/claim", "", `{"claim":"`+secretA+`"}`); status != 202 {
			t.Fatalf("poll %d: %d", i, status)
		}
	}
	// Logins are limited harder.
	limited := false
	for i := 0; i < 12; i++ {
		if status, _ := h.do("GET", "/sync/login?claim="+claimFor(secretB), "", ""); status == 429 {
			limited = true
		}
	}
	if !limited {
		t.Fatal("logins aren't limited")
	}
}

func TestVersions(t *testing.T) {
	h := newSyncHarness(t)
	token := h.connect(secretA)
	if status, body := h.do("GET", "/sync", token, ""); status != 200 || body != `{"data":{},"nick":"Glorpy","version":0}`+"\n" {
		t.Fatalf("empty: %d %s", status, body)
	}
	if status, body := h.do("PUT", "/sync", token, `{"data":{"theme":{"v":"Glorp","t":1}},"version":0}`); status != 200 || body != `{"version":1}`+"\n" {
		t.Fatalf("first put: %d %s", status, body)
	}
	// Another device that hadn't seen version 1.
	other := h.connect(secretB)
	status, body := h.do("PUT", "/sync", other, `{"data":{"theme":{"v":"AerithDark","t":2}},"version":0}`)
	if status != 409 || body != `{"data":{"theme":{"v":"Glorp","t":1}},"nick":"Glorpy","version":1}`+"\n" {
		t.Fatalf("conflict: %d %s", status, body)
	}
	if status, _ := h.do("PUT", "/sync", other, `{"data":{"theme":{"v":"AerithDark","t":2}},"version":1}`); status != 200 {
		t.Fatalf("retry: %d", status)
	}
	if _, body := h.do("GET", "/sync", token, ""); !strings.Contains(body, "AerithDark") || !strings.Contains(body, `"version":2`) {
		t.Fatalf("after retry: %s", body)
	}
	for _, bad := range []string{`{"data":[1],"version":2}`, `{"data":{}}`, `not json`, `{"data":"x","version":2}`} {
		if status, _ := h.do("PUT", "/sync", token, bad); status != 400 {
			t.Fatalf("%s: %d", bad, status)
		}
	}
	big := `{"data":{"x":{"v":"` + strings.Repeat("a", 64<<10) + `","t":1}},"version":2}`
	if status, _ := h.do("PUT", "/sync", token, big); status != http.StatusRequestEntityTooLarge {
		t.Fatalf("too big: %d", status)
	}
	if status, _ := h.do("GET", "/sync", "not-a-token", ""); status != 401 {
		t.Fatalf("bad token: %d", status)
	}
}

func TestDeleteAndLogout(t *testing.T) {
	h := newSyncHarness(t)
	token := h.connect(secretA)
	other := h.connect(secretB)
	h.do("PUT", "/sync", token, `{"data":{"theme":{"v":"Glorp","t":1}},"version":0}`)
	if status, body := h.do("DELETE", "/sync/data", token, ""); status != 200 || body != `{"version":2}`+"\n" {
		t.Fatalf("delete: %d %s", status, body)
	}
	// Gone for every device of the account, which stay connected; the version goes on counting.
	if _, body := h.do("GET", "/sync", other, ""); body != `{"data":{},"nick":"Glorpy","version":2}`+"\n" {
		t.Fatalf("after delete: %s", body)
	}
	if status, _ := h.do("PUT", "/sync", other, `{"data":{"a":{"v":1,"t":1}},"version":1}`); status != 409 {
		t.Fatalf("an old version after delete: %d", status)
	}
	if status, _ := h.do("POST", "/sync/logout", token, ""); status != 200 {
		t.Fatalf("logout: %d", status)
	}
	if status, _ := h.do("GET", "/sync", token, ""); status != 401 {
		t.Fatalf("after logout: %d", status)
	}
	if status, _ := h.do("GET", "/sync", other, ""); status != 200 {
		t.Fatalf("the other device: %d", status)
	}
}

func TestTokensExpireUnused(t *testing.T) {
	h := newSyncHarness(t)
	token := h.connect(secretA)
	hash := sha256Hex(token)
	created := h.sync.store.tokens[hash].Used

	// Used again within the hour: not written.
	h.wait(30 * time.Minute)
	h.do("GET", "/sync", token, "")
	if h.sync.store.tokens[hash].Used != created {
		t.Fatal("last-used written more than once an hour")
	}
	h.wait(time.Hour)
	h.do("GET", "/sync", token, "")
	if h.sync.store.tokens[hash].Used == created {
		t.Fatal("last-used not updated")
	}
	// 179 days later it still works, and that use keeps it another 180.
	h.wait(179 * 24 * time.Hour)
	if status, _ := h.do("GET", "/sync", token, ""); status != 200 {
		t.Fatalf("179 days: %d", status)
	}
	h.wait(181 * 24 * time.Hour)
	if status, _ := h.do("GET", "/sync", token, ""); status != 401 {
		t.Fatalf("181 days unused: %d", status)
	}
	// The sweep drops unused tokens too.
	other := h.connect(secretB)
	h.wait(181 * 24 * time.Hour)
	if left := h.sync.store.sweep(h.clock()); left != 0 {
		t.Fatalf("after the sweep: %d", left)
	}
	if status, _ := h.do("GET", "/sync", other, ""); status != 401 {
		t.Fatalf("swept token: %d", status)
	}
}

func TestStoreSurvivesRestart(t *testing.T) {
	h := newSyncHarness(t)
	token := h.connect(secretA)
	h.do("PUT", "/sync", token, `{"data":{"theme":{"v":"Glorp","t":1}},"version":0}`)
	again, err := openSyncStore(h.sync.store.dir)
	if err != nil {
		t.Fatal(err)
	}
	if again.token(sha256Hex(token), h.clock()) == nil {
		t.Fatal("token lost")
	}
	if f, _ := again.settings("4242"); f.Version != 1 || !strings.Contains(string(f.Data), "Glorp") {
		t.Fatalf("settings lost: %+v", f)
	}
	if _, err := again.settings("../x"); err == nil {
		t.Fatal("a user id that isn't a number")
	}
}

func TestSyncOffWithoutTheApp(t *testing.T) {
	if s, err := NewSync(SyncConfig{DataDir: t.TempDir()}); s != nil || err == nil {
		t.Fatal("sync should be off without a client id and secret")
	}
	srv := httptest.NewServer(routes(NewStore(time.Hour), &Chat{}, NewVotes(func(Vote) string { return "" }), nil, NewLatest(LatestConfig{}, nil), nil, newLimiter(60, time.Minute)))
	defer srv.Close()
	for _, path := range []string{"/sync", "/sync/login?claim=" + claimFor(secretA)} {
		resp, err := noRedirects.Get(srv.URL + path)
		if err != nil || resp.StatusCode != 503 {
			t.Fatalf("%s: %v %v", path, resp.StatusCode, err)
		}
	}
	if resp, err := http.Get(srv.URL + "/votes"); err != nil || resp.StatusCode != 200 {
		t.Fatalf("/votes without sync: %v", err)
	}
}

// jsonString is how encoding/json writes [s] inside quotes (with < and > escaped).
func jsonString(s string) string {
	raw, _ := json.Marshal(s)
	return string(raw[1 : len(raw)-1])
}
