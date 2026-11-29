package main

// Settings sync for Glorp's own settings, tied to a destiny.gg account through
// destiny.gg's OAuth (see README.md). A device asks for a login with the hash
// of a secret it keeps; the browser goes through destiny.gg and back to
// /sync/callback, which mints a device token; the device then claims it with
// the secret. The settings are plain JSON the server can read.
//
//	GET    /sync/login?claim=<sha256 hex of the device's secret>  → 302 to destiny.gg
//	GET    /sync/callback?code&state                              → a page saying it worked
//	POST   /sync/claim {"claim":"<secret hex>"}                   → 200 {"token","nick"} once, 202 pending, 404
//	GET    /sync         (Bearer)                                 → {"data":{...},"version":n,"nick":"…"}
//	PUT    /sync         (Bearer) {"data":{...},"version":n}      → {"version":n+1}, or 409 with the current ones
//	DELETE /sync/data    (Bearer)                                 → the account's settings removed
//	POST   /sync/logout  (Bearer)                                 → this device's token removed

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

var logf = log.Printf

// SyncConfig is how sync reaches destiny.gg and where it keeps its files.
type SyncConfig struct {
	ClientID     string
	ClientSecret string
	// This server's own address as destiny.gg sends people back to it.
	PublicURL string
	// destiny.gg itself (a fake one in tests).
	DggURL  string
	DataDir string
	HTTP    *http.Client
	Now     func() time.Time
}

type Sync struct {
	cfg   SyncConfig
	store *syncStore

	mu     sync.Mutex
	logins map[string]*pendingLogin // by state
	claims map[string]*pendingClaim // by claim hash

	loginIP, callbackIP, claimIP, apiIP, apiToken *limiter
}

type pendingLogin struct {
	verifier  string
	claimHash string
	until     time.Time
	// The callback has taken it: a second use of the state fails.
	used bool
}

type pendingClaim struct {
	token string
	user  string
	nick  string
	until time.Time
}

const (
	// How long a login and its token wait to be claimed.
	pendingFor = 10 * time.Minute
	// At most this many logins (and tokens waiting to be claimed) at once.
	maxPending = 1000
	// A PUT's body at most.
	maxSettings = 64 << 10
)

var hex64 = regexp.MustCompile(`^[0-9a-f]{64}$`)

// NewSync gives sync, or nil and why it is off: no OAuth app configured, or no writable folder.
func NewSync(cfg SyncConfig) (*Sync, error) {
	if cfg.ClientID == "" || cfg.ClientSecret == "" {
		return nil, errors.New("GLORP_DGG_CLIENT_ID and GLORP_DGG_CLIENT_SECRET aren't set")
	}
	if cfg.HTTP == nil {
		cfg.HTTP = &http.Client{Timeout: 8 * time.Second}
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	cfg.PublicURL = strings.TrimRight(cfg.PublicURL, "/")
	cfg.DggURL = strings.TrimRight(cfg.DggURL, "/")
	store, err := openSyncStore(cfg.DataDir)
	if err != nil {
		return nil, fmt.Errorf("data folder: %w", err)
	}
	return &Sync{
		cfg:    cfg,
		store:  store,
		logins: map[string]*pendingLogin{},
		claims: map[string]*pendingClaim{},
		// Per caller: a few logins, a claim poll every 2 s with room to spare.
		loginIP:    newLimiter(10, 10*time.Minute),
		callbackIP: newLimiter(20, 10*time.Minute),
		claimIP:    newLimiter(60, time.Minute),
		apiIP:      newLimiter(120, time.Minute),
		apiToken:   newLimiter(30, time.Minute),
	}, nil
}

// Mount puts sync's endpoints on [mux]; with a nil Sync each answers 503.
func (s *Sync) Mount(mux *http.ServeMux) {
	mux.HandleFunc("GET /sync/login", s.on(s.login))
	mux.HandleFunc("GET /sync/callback", s.on(s.callback))
	mux.HandleFunc("POST /sync/claim", s.on(s.claim))
	mux.HandleFunc("GET /sync", s.on(s.authed((*Sync).get)))
	mux.HandleFunc("PUT /sync", s.on(s.authed((*Sync).put)))
	mux.HandleFunc("DELETE /sync/data", s.on(s.authed((*Sync).deleteData)))
	mux.HandleFunc("POST /sync/logout", s.on(s.authed((*Sync).logout)))
}

func (s *Sync) on(h http.HandlerFunc) http.HandlerFunc {
	if s == nil {
		return func(w http.ResponseWriter, r *http.Request) {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "sync isn't set up on this server"})
		}
	}
	return h
}

// Sweep drops expired device tokens every hour until [stop] closes.
func (s *Sync) Sweep(stop <-chan struct{}) {
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-stop:
			return
		case <-t.C:
			s.store.sweep(s.cfg.Now())
		}
	}
}

// ---- Signing in -----------------------------------------------------------

// challenge is destiny.gg's PKCE challenge, read from its OAuthController: the
// site keeps hash('sha256', secret) (hex), and compares the challenge with
// base64_encode(hash('sha256', verifier . that)), PHP's hash() giving lowercase
// hex and base64_encode the standard alphabet with padding.
func challenge(verifier, clientSecret string) string {
	secret := sha256.Sum256([]byte(clientSecret))
	sum := sha256.Sum256([]byte(verifier + hex.EncodeToString(secret[:])))
	return base64.StdEncoding.EncodeToString([]byte(hex.EncodeToString(sum[:])))
}

func randomBytes(n int) []byte {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand doesn't fail on supported systems
	}
	return b
}

func sha256Hex(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

func (s *Sync) redirectURI() string { return s.cfg.PublicURL + "/sync/callback" }

// prune drops logins and claims past their time; s.mu is held.
func (s *Sync) prune(now time.Time) {
	for k, l := range s.logins {
		if now.After(l.until) {
			delete(s.logins, k)
		}
	}
	for k, c := range s.claims {
		if now.After(c.until) {
			delete(s.claims, k)
		}
	}
}

func (s *Sync) login(w http.ResponseWriter, r *http.Request) {
	if !s.loginIP.allow(callerIP(r)) {
		page(w, http.StatusTooManyRequests, "Too many sign-ins from here. Wait a few minutes, then try again from Glorp.")
		return
	}
	claim := r.URL.Query().Get("claim")
	if !hex64.MatchString(claim) {
		page(w, http.StatusBadRequest, "This link is missing what Glorp adds to it. Start again from Glorp's settings.")
		return
	}
	// 32 bytes as base64url: 43 URL-safe characters. 24 bytes as hex: 48 letters and digits.
	verifier := base64.RawURLEncoding.EncodeToString(randomBytes(32))
	state := hex.EncodeToString(randomBytes(24))
	now := s.cfg.Now()
	s.mu.Lock()
	s.prune(now)
	if len(s.logins) >= maxPending {
		s.mu.Unlock()
		page(w, http.StatusServiceUnavailable, "Too many people are signing in right now. Try again in a few minutes.")
		return
	}
	s.logins[state] = &pendingLogin{verifier: verifier, claimHash: claim, until: now.Add(pendingFor)}
	s.mu.Unlock()
	q := url.Values{
		"response_type":  {"code"},
		"client_id":      {s.cfg.ClientID},
		"redirect_uri":   {s.redirectURI()},
		"state":          {state},
		"code_challenge": {challenge(verifier, s.cfg.ClientSecret)},
	}
	w.Header().Set("Cache-Control", "no-store")
	http.Redirect(w, r, s.cfg.DggURL+"/oauth/authorize?"+q.Encode(), http.StatusFound)
}

func (s *Sync) callback(w http.ResponseWriter, r *http.Request) {
	if !s.callbackIP.allow(callerIP(r)) {
		page(w, http.StatusTooManyRequests, "Too many sign-ins from here. Wait a few minutes, then try again from Glorp.")
		return
	}
	state, code := r.URL.Query().Get("state"), r.URL.Query().Get("code")
	now := s.cfg.Now()
	s.mu.Lock()
	s.prune(now)
	l := s.logins[state]
	if l == nil || l.used || state == "" {
		s.mu.Unlock()
		page(w, http.StatusBadRequest, "This sign-in has expired or was already used. Go back to Glorp and choose Sync with destiny.gg again.")
		return
	}
	l.used = true
	s.mu.Unlock()
	done := func() {
		s.mu.Lock()
		delete(s.logins, state)
		s.mu.Unlock()
	}
	if code == "" {
		done()
		page(w, http.StatusBadRequest, "destiny.gg didn't finish the sign-in. Go back to Glorp and try again.")
		return
	}
	user, nick, err := s.identify(code, l.verifier)
	if err != nil {
		done()
		logf("sync: sign-in failed: %v", err)
		page(w, http.StatusBadGateway, "Glorp couldn't confirm the sign-in with destiny.gg. Go back to Glorp and try again.")
		return
	}
	token := base64.RawURLEncoding.EncodeToString(randomBytes(32))
	s.mu.Lock()
	delete(s.logins, state)
	s.prune(now)
	if len(s.claims) >= maxPending {
		s.mu.Unlock()
		page(w, http.StatusServiceUnavailable, "Too many people are signing in right now. Try again in a few minutes.")
		return
	}
	s.claims[l.claimHash] = &pendingClaim{token: token, user: user, nick: nick, until: now.Add(pendingFor)}
	s.mu.Unlock()
	page(w, http.StatusOK, "Glorp now syncs with "+nick+"'s settings. You can close this page and go back to Glorp.")
}

// identify trades the code for destiny.gg's tokens, asks who signed in, and lets the tokens go.
func (s *Sync) identify(code, verifier string) (user, nick string, err error) {
	q := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"client_id":     {s.cfg.ClientID},
		"redirect_uri":  {s.redirectURI()},
		"code_verifier": {verifier},
	}
	var tok struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
		Message     string `json:"message"`
	}
	if err := s.getJSON(s.cfg.DggURL+"/oauth/token?"+q.Encode(), &tok); err != nil {
		return "", "", fmt.Errorf("token exchange: %w", err)
	}
	if tok.AccessToken == "" {
		return "", "", fmt.Errorf("token exchange: no token (%q: %q)", tok.Error, short(tok.Message))
	}
	var info struct {
		UserID   json.RawMessage `json:"userId"`
		Nick     string          `json:"nick"`
		Username string          `json:"username"`
		Error    string          `json:"error"`
		Message  string          `json:"message"`
	}
	if err := s.getJSON(s.cfg.DggURL+"/api/userinfo?"+url.Values{"token": {tok.AccessToken}}.Encode(), &info); err != nil {
		return "", "", fmt.Errorf("user info: %w", err)
	}
	// The site's PDO gives the id as a string ("123"); a number works too.
	user = strings.Trim(string(info.UserID), `"`)
	nick = info.Nick
	if nick == "" {
		nick = info.Username
	}
	if !userShape.MatchString(user) || nick == "" || len(nick) > 64 {
		return "", "", fmt.Errorf("user info: no user (%q: %q)", info.Error, short(info.Message))
	}
	return user, nick, nil
}

// short keeps destiny.gg's error message to a log-sized line (it names what was wrong, never a value).
func short(s string) string {
	if len(s) > 120 {
		return s[:120]
	}
	return s
}

func (s *Sync) getJSON(u string, into any) error {
	req, err := http.NewRequest(http.MethodGet, u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Glorp API (settings sync)")
	req.Header.Set("Accept", "application/json")
	resp, err := s.cfg.HTTP.Do(req)
	if err != nil {
		// The error names the URL, which holds the code: keep only what kind of failure it was.
		var ue *url.Error
		if errors.As(err, &ue) {
			return fmt.Errorf("request failed: %v", ue.Err)
		}
		return errors.New("request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("status %d", resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 64<<10)).Decode(into)
}

func (s *Sync) claim(w http.ResponseWriter, r *http.Request) {
	if !s.claimIP.allow(callerIP(r)) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
		return
	}
	var body struct {
		Claim string `json:"claim"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&body); err != nil || !hex64.MatchString(body.Claim) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "claim: 64 hex digits"})
		return
	}
	hash := sha256Hex(body.Claim)
	now := s.cfg.Now()
	s.mu.Lock()
	s.prune(now)
	c := s.claims[hash]
	if c == nil {
		pending := false
		for _, l := range s.logins {
			if l.claimHash == hash {
				pending = true
				break
			}
		}
		s.mu.Unlock()
		if pending {
			writeJSON(w, http.StatusAccepted, map[string]string{"status": "pending"})
		} else {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "no such sign-in, or it expired"})
		}
		return
	}
	delete(s.claims, hash)
	s.mu.Unlock()
	if err := s.store.addToken(sha256Hex(c.token), c.user, c.nick, now); err != nil {
		logf("sync: couldn't save a device token: %v", err)
		// Put it back, so the next poll can try again.
		s.mu.Lock()
		s.claims[hash] = c
		s.mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't save"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"token": c.token, "nick": c.nick})
}

// ---- Settings -------------------------------------------------------------

type device struct {
	hash string
	*deviceToken
}

func (s *Sync) authed(h func(*Sync, http.ResponseWriter, *http.Request, device)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.apiIP.allow(callerIP(r)) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || token == "" || len(token) > 100 {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "not connected"})
			return
		}
		hash := sha256Hex(token)
		t := s.store.token(hash, s.cfg.Now())
		if t == nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "not connected"})
			return
		}
		if !s.apiToken.allow(hash) {
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			return
		}
		h(s, w, r, device{hash, t})
	}
}

func settingsBody(f settingsFile, nick string) map[string]any {
	data := f.Data
	if data == nil {
		data = json.RawMessage("{}")
	}
	return map[string]any{"data": data, "version": f.Version, "nick": nick}
}

func (s *Sync) get(w http.ResponseWriter, r *http.Request, d device) {
	f, err := s.store.settings(d.User)
	if err != nil {
		logf("sync: couldn't read settings: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't read"})
		return
	}
	writeJSON(w, http.StatusOK, settingsBody(f, d.Nick))
}

func (s *Sync) put(w http.ResponseWriter, r *http.Request, d device) {
	var body struct {
		Data    json.RawMessage `json:"data"`
		Version *int64          `json:"version"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxSettings)).Decode(&body); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "at most 64 KB"})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "not JSON"})
		return
	}
	var object map[string]json.RawMessage
	if body.Version == nil || json.Unmarshal(body.Data, &object) != nil || object == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": `want {"data":{...},"version":n}`})
		return
	}
	f, ok, err := s.store.putSettings(d.User, body.Data, *body.Version)
	if err != nil {
		logf("sync: couldn't save settings: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't save"})
		return
	}
	if !ok {
		writeJSON(w, http.StatusConflict, settingsBody(f, d.Nick))
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"version": f.Version})
}

func (s *Sync) deleteData(w http.ResponseWriter, r *http.Request, d device) {
	version, err := s.store.deleteSettings(d.User)
	if err != nil {
		logf("sync: couldn't delete settings: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't delete"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"version": version})
}

func (s *Sync) logout(w http.ResponseWriter, r *http.Request, d device) {
	if err := s.store.removeToken(d.hash); err != nil {
		logf("sync: couldn't remove a device token: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't remove"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// callerIP is who is asking, for rate limits only (never stored or logged). Behind
// the Cloudflare tunnel that is CF-Connecting-IP, which Cloudflare sets itself; this
// trusts that every request comes through the tunnel (compose publishes the port for
// the tunnel only). Without the header it is the connection's address.
func callerIP(r *http.Request) string {
	if ip := r.Header.Get("CF-Connecting-IP"); ip != "" {
		return ip
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// page is the small plain page the browser shows after signing in, or when it went wrong.
func page(w http.ResponseWriter, status int, text string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.WriteHeader(status)
	fmt.Fprintf(w, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`+
		`<title>Glorp sync</title><style>body{font:17px/1.5 system-ui,sans-serif;max-width:32em;margin:3em auto;padding:0 16px;background:#0a0f08;color:#eef6e4}</style></head>`+
		`<body><p>%s</p></body></html>`, html.EscapeString(text))
}
