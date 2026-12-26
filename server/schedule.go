package main

// Destiny's schedule and the movie nights, read for the userscript (and the app later):
//
//	GET /schedule  →  {"events":[...],"movies":[...],"from":ms,"to":ms,"fetched":ms}
//	GET /movies    →  {"movies":[...],"fetched":ms}
//	GET /votes/{kind}/{id}  →  a dinkdonk poll's or rating's results, as its results page shows them
//
// /schedule: destiny.gg's schedule (a public Google Calendar, its iCal feed),
// with the repeats worked out for five weeks back and ten ahead, and
// dinkdonk.mov's movie-night sessions (its /schedule page: the sessions, their
// Primetime parts, what's booked in them). Times are Unix ms; an all-day
// event has dates instead ("date", "endDate", not included). Read every 15
// minutes, at most.
//
// /movies: dinkdonk's watch log (its /history/export.csv), every 6 hours at most.
//
// /votes/{kind}/{id}: kind poll or rate; every 5 s at most per vote, while chat
// has one open. Nothing about who asks is kept; a source that doesn't answer
// leaves the last good copy served.

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"html"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	destinyCalendar = "https://calendar.google.com/calendar/ical/i54j4cu9pl4270asok3mqgdrhk%40group.calendar.google.com/public/basic.ics"
	scheduleFor     = 15 * time.Minute
	moviesFor       = 6 * time.Hour
	voteResultFor   = 5 * time.Second
)

var newYork = zone("America/New_York")

// Movies serves the schedule, the watch log and vote results from its sources.
type Movies struct {
	Client      *http.Client
	CalendarURL string
	DinkdonkURL string
	Now         func() time.Time

	// One lock each, held while its source is read: a slow calendar doesn't hold up votes.
	scheduleMu, historyMu, resultsMu sync.Mutex
	schedule                         kept
	history                          kept
	// Each source's last good read, used when it doesn't answer.
	lastEvents []scheduleEvent
	lastNights []movieNight
	results    map[string]kept
}

type kept struct {
	body []byte
	at   time.Time
}

func newMovies(client *http.Client) *Movies {
	return &Movies{Client: client, CalendarURL: destinyCalendar, DinkdonkURL: dinkdonk, Now: time.Now, results: map[string]kept{}}
}

func (m *Movies) get(url string, limit int64) ([]byte, error) {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", UserAgent)
	resp, err := m.Client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, errors.New(resp.Status)
	}
	return io.ReadAll(io.LimitReader(resp.Body, limit))
}

// fresh gives [c]'s body while younger than [ttl], else makes it again; a failure
// keeps the last good one (and is tried again after a minute).
func (m *Movies) fresh(c *kept, ttl time.Duration, make func() ([]byte, error)) ([]byte, error) {
	now := m.Now()
	if c.body != nil && now.Sub(c.at) < ttl {
		return c.body, nil
	}
	body, err := make()
	if err != nil {
		if c.body != nil {
			c.at = now.Add(-ttl + time.Minute)
			return c.body, nil
		}
		return nil, err
	}
	*c = kept{body: body, at: now}
	return body, nil
}

// ---- /schedule

type scheduleEvent struct {
	Title   string `json:"title"`
	Desc    string `json:"desc,omitempty"`
	Start   int64  `json:"start,omitempty"`
	End     int64  `json:"end,omitempty"`
	Date    string `json:"date,omitempty"`
	EndDate string `json:"endDate,omitempty"`
}

type span struct {
	Start int64 `json:"start"`
	End   int64 `json:"end"`
}

type movieNight struct {
	Start     int64        `json:"start"`
	End       int64        `json:"end"`
	Primetime []span       `json:"primetime"`
	Booked    []bookedFilm `json:"booked"`
}

type bookedFilm struct {
	Title  string `json:"title"`
	Start  int64  `json:"start,omitempty"`
	Poster string `json:"poster,omitempty"`
}

func (m *Movies) makeSchedule() ([]byte, error) {
	now := m.Now()
	from := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, -35)
	to := from.AddDate(0, 0, 35+70)
	out := struct {
		Events  []scheduleEvent `json:"events"`
		Movies  []movieNight    `json:"movies"`
		From    int64           `json:"from"`
		To      int64           `json:"to"`
		Fetched int64           `json:"fetched"`
	}{Events: []scheduleEvent{}, Movies: []movieNight{}, From: from.UnixMilli(), To: to.UnixMilli(), Fetched: now.UnixMilli()}
	cal, calErr := m.get(m.CalendarURL, 8<<20)
	if calErr != nil && m.lastEvents != nil {
		out.Events = m.lastEvents
	}
	if calErr == nil {
		for _, o := range icsWindow(parseICS(string(cal)), from, to) {
			e := scheduleEvent{Title: o.Title, Desc: trimText(o.Desc, 400)}
			if o.AllDay {
				e.Date, e.EndDate = o.Start.Format("2006-01-02"), o.End.Format("2006-01-02")
			} else {
				e.Start, e.End = o.Start.UnixMilli(), o.End.UnixMilli()
			}
			out.Events = append(out.Events, e)
		}
	}
	page, ddErr := m.get(m.DinkdonkURL+"/schedule", 4<<20)
	if ddErr == nil {
		out.Movies = movieNights(string(page))
	} else if m.lastNights != nil {
		out.Movies = m.lastNights
	}
	if calErr != nil && ddErr != nil {
		return nil, calErr
	}
	if calErr == nil {
		m.lastEvents = out.Events
	}
	if ddErr == nil {
		m.lastNights = out.Movies
	}
	return json.Marshal(out)
}

func trimText(s string, n int) string {
	s = strings.TrimSpace(s)
	if len([]rune(s)) <= n {
		return s
	}
	return string([]rune(s)[:n]) + "…"
}

var (
	sessionStart = regexp.MustCompile(`class="tv-guide__session[^"]*"\s+data-start="([^"]+)"\s+data-end="([^"]+)"`)
	primetimeAt  = regexp.MustCompile(`class="tv-guide__primetime"\s+data-start="([^"]+)"\s+data-end="([^"]+)"`)
	eventName    = regexp.MustCompile(`class="tv-guide__event-name"[^>]*>([^<]*)<`)
	eventStart   = regexp.MustCompile(`data-start="([^"]+)"`)
	eventPoster  = regexp.MustCompile(`<img[^>]+src="([^"]+)"`)
	tagText      = regexp.MustCompile(`<[^>]+>`)
)

// dinkdonkTime reads the schedule page's "2026-12-25 21:00:00", New York time.
func dinkdonkTime(s string) int64 {
	t, err := time.ParseInLocation("2006-01-02 15:04:05", s, newYork)
	if err != nil {
		return 0
	}
	return t.UnixMilli()
}

// movieNights reads dinkdonk's TV guide: each session, its Primetime parts and
// the films booked in it.
func movieNights(page string) []movieNight {
	out := []movieNight{}
	locs := sessionStart.FindAllStringSubmatchIndex(page, -1)
	for i, l := range locs {
		end := len(page)
		if i+1 < len(locs) {
			end = locs[i+1][0]
		}
		block := page[l[1]:end]
		n := movieNight{Start: dinkdonkTime(page[l[2]:l[3]]), End: dinkdonkTime(page[l[4]:l[5]]), Primetime: []span{}, Booked: []bookedFilm{}}
		for _, p := range primetimeAt.FindAllStringSubmatch(block, -1) {
			n.Primetime = append(n.Primetime, span{dinkdonkTime(p[1]), dinkdonkTime(p[2])})
		}
		parts := strings.Split(block, `class="tv-guide__event"`)
		for _, ev := range parts[1:] {
			name := eventName.FindStringSubmatch(ev)
			if name == nil {
				continue
			}
			f := bookedFilm{Title: strings.TrimSpace(html.UnescapeString(name[1]))}
			if s := eventStart.FindStringSubmatch(ev); s != nil {
				f.Start = dinkdonkTime(s[1])
			}
			if p := eventPoster.FindStringSubmatch(ev); p != nil {
				f.Poster = p[1]
			}
			n.Booked = append(n.Booked, f)
		}
		if n.Start > 0 && n.End > n.Start {
			out = append(out, n)
		}
	}
	return out
}

// ---- /movies

type watched struct {
	Title     string   `json:"title"`
	Type      string   `json:"type"`
	IMDb      string   `json:"imdb,omitempty"`
	At        int64    `json:"at"`
	How       string   `json:"how,omitempty"`
	Conductor string   `json:"conductor,omitempty"`
	Picker    string   `json:"picker,omitempty"`
	Rating    string   `json:"rating,omitempty"`
	Polls     []string `json:"polls,omitempty"`
	Notes     string   `json:"notes,omitempty"`
}

func (m *Movies) makeHistory() ([]byte, error) {
	body, err := m.get(m.DinkdonkURL+"/history/export.csv", 16<<20)
	if err != nil {
		return nil, err
	}
	list, err := watchLog(body)
	if err != nil {
		return nil, err
	}
	return json.Marshal(struct {
		Movies  []watched `json:"movies"`
		Fetched int64     `json:"fetched"`
	}{list, m.Now().UnixMilli()})
}

// watchLog reads dinkdonk's export: title, type, imdb_id, rating_id,
// watched_at_utc, selection_method, polls, conductor, picker, notes; newest first.
func watchLog(body []byte) ([]watched, error) {
	r := csv.NewReader(bytes.NewReader(body))
	r.FieldsPerRecord = -1
	rows, err := r.ReadAll()
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, errors.New("empty export")
	}
	col := map[string]int{}
	for i, h := range rows[0] {
		col[strings.TrimSpace(h)] = i
	}
	cell := func(row []string, name string) string {
		if i, ok := col[name]; ok && i < len(row) {
			return strings.TrimSpace(row[i])
		}
		return ""
	}
	out := make([]watched, 0, len(rows)-1)
	for _, row := range rows[1:] {
		at, err := time.ParseInLocation("2006-01-02 15:04:05", cell(row, "watched_at_utc"), time.UTC)
		if err != nil || cell(row, "title") == "" {
			continue
		}
		w := watched{Title: cell(row, "title"), Type: cell(row, "type"), IMDb: cell(row, "imdb_id"), At: at.UnixMilli(),
			How: cell(row, "selection_method"), Conductor: cell(row, "conductor"), Picker: cell(row, "picker"),
			Rating: cell(row, "rating_id"), Notes: trimText(cell(row, "notes"), 200)}
		for _, p := range strings.FieldsFunc(cell(row, "polls"), func(r rune) bool { return r == ',' || r == ' ' || r == ';' }) {
			w.Polls = append(w.Polls, p)
		}
		out = append(out, w)
	}
	return out, nil
}

// ---- /votes/{kind}/{id}

// Votes and Share are left out while dinkdonk hides them (until the vote ends).
// An option is a film (with its link) or plain words ("Continue Conducting"), and
// can have a choice of its own under it (Sub: "With New Conductor"), whose shares
// are of the option's votes.
type voteOption struct {
	Title  string       `json:"title"`
	Link   string       `json:"link,omitempty"`
	Poster string       `json:"poster,omitempty"`
	Votes  *int         `json:"votes,omitempty"`
	Share  *float64     `json:"share,omitempty"`
	Sub    []voteOption `json:"sub,omitempty"`
}

type voteResult struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	URL   string `json:"url"`
	Title string `json:"title"`
	About string `json:"about,omitempty"`
	// How a poll is answered: "single", "multi" (any number; shares are of all the picks,
	// not of the voters) or "ranked" (votes are points).
	Pick string `json:"pick,omitempty"`
	// When it closes or closed, and the same again only once that has passed: dinkdonk
	// writes "Ended on" with the planned end from the moment a vote opens.
	Ends    int64        `json:"ends,omitempty"`
	Ended   int64        `json:"ended,omitempty"`
	Voters  int          `json:"voters,omitempty"`
	Options []voteOption `json:"options"`
	Average *float64     `json:"average,omitempty"`
	Skipped int          `json:"skipped,omitempty"`
	// The page shows no counts (yet): dinkdonk keeps them back while it's open.
	Hidden bool `json:"hidden,omitempty"`
}

var (
	voteID       = regexp.MustCompile(`^[A-Za-z0-9]{3,12}$`)
	headerFooter = regexp.MustCompile(`class="section-header__footer">([\s\S]*?)</span>\s*(?:<span|</div>)`)
	endedAt      = regexp.MustCompile(`Ended on\s*<time[^>]*data-unix-timestamp-unix-value="(\d+)(?:\.\d+)?"`)
	voterCount   = regexp.MustCompile(`data-poll-result-users-value="(\d+)"`)
	optionLink   = regexp.MustCompile(`<a class="link" href="([^"]*)"[^>]*>([^<]*)</a>`)
	optionWords  = regexp.MustCompile(`class="option__details">\s*<span>([^<]*)</span>`)
	optionStart  = regexp.MustCompile(`class="option(?: option-group__sub)?"`)
	numberValue  = regexp.MustCompile(`data-format-number-value-value="([0-9.]+)"`)
	averageAt    = regexp.MustCompile(`Average\s*<span[^>]*data-format-number-value-value="([0-9.]+)"`)
	totalVotes   = regexp.MustCompile(`data-format-number-value-value="(\d+)"[^>]*>[^<]*</span>\s*total votes?(?: \(and <span[^>]*data-format-number-value-value="(\d+)")?`)
)

// pickOf tells how a poll is answered from the page's "… Choice Poll created by …".
func pickOf(about string) string {
	switch {
	case strings.HasPrefix(about, "Single Choice"):
		return "single"
	case strings.HasPrefix(about, "Multiple Choice"):
		return "multi"
	case strings.HasPrefix(about, "Ranked Choice"):
		return "ranked"
	}
	return ""
}

// optionIn reads one option's block: a film or plain words, with its votes once shown.
func optionIn(block string, counts bool) (voteOption, bool) {
	var o voteOption
	if link := optionLink.FindStringSubmatch(block); link != nil {
		o = voteOption{Title: link[2], Link: link[1]}
	} else if words := optionWords.FindStringSubmatch(block); words != nil {
		o = voteOption{Title: words[1]}
	}
	o.Title = strings.TrimSpace(html.UnescapeString(o.Title))
	if o.Title == "" {
		return o, false
	}
	if p := eventPoster.FindStringSubmatch(block); p != nil {
		o.Poster = p[1]
	}
	if end := strings.Index(block, `class="option__end"`); counts && end >= 0 {
		nums := numberValue.FindAllStringSubmatch(block[end:], 2)
		if len(nums) == 2 {
			votes, _ := strconv.Atoi(strings.Split(nums[0][1], ".")[0])
			share, _ := strconv.ParseFloat(nums[1][1], 64)
			o.Votes, o.Share = &votes, &share
		}
	}
	return o, true
}

// voteResults reads a dinkdonk results page: a poll's options with their votes
// and share, or a rating's film, average out of 5, votes and "didn't watch".
func voteResults(kind, id, page string, now time.Time) voteResult {
	v := voteResult{Kind: kind, ID: id, URL: dinkdonk + "/" + kind + "/" + id, Title: pageHeading(page), Options: []voteOption{}}
	if f := headerFooter.FindStringSubmatch(page); f != nil {
		v.About = strings.TrimSpace(html.UnescapeString(tagText.ReplaceAllString(f[1], "")))
	}
	if kind == "poll" {
		v.Pick = pickOf(v.About)
	}
	if e := endedAt.FindStringSubmatch(page); e != nil {
		s, _ := strconv.ParseInt(e[1], 10, 64)
		v.Ends = s * 1000
		if v.Ends <= now.UnixMilli() {
			v.Ended = v.Ends
		}
	}
	if u := voterCount.FindStringSubmatch(page); u != nil {
		v.Voters, _ = strconv.Atoi(u[1])
	}
	for _, group := range strings.Split(page, `class="option-group"`)[1:] {
		starts := optionStart.FindAllStringIndex(group, -1)
		first := len(v.Options)
		for i, at := range starts {
			end := len(group)
			if i+1 < len(starts) {
				end = starts[i+1][0]
			}
			o, ok := optionIn(group[at[0]:end], kind == "poll")
			if !ok {
				continue
			}
			if len(v.Options) > first {
				v.Options[first].Sub = append(v.Options[first].Sub, o)
			} else {
				v.Options = append(v.Options, o)
			}
		}
	}
	if kind == "rate" {
		if a := averageAt.FindStringSubmatch(page); a != nil {
			avg, _ := strconv.ParseFloat(a[1], 64)
			v.Average = &avg
		}
		if t := totalVotes.FindStringSubmatch(page); t != nil {
			v.Voters, _ = strconv.Atoi(t[1])
			v.Skipped, _ = strconv.Atoi(t[2])
		}
	}
	counted := v.Average != nil
	for _, o := range v.Options {
		counted = counted || o.Votes != nil
	}
	v.Hidden = !counted
	return v
}

func (m *Movies) result(kind, id string) ([]byte, error) {
	m.resultsMu.Lock()
	defer m.resultsMu.Unlock()
	key := kind + "/" + id
	c := m.results[key]
	body, err := m.fresh(&c, voteResultFor, func() ([]byte, error) {
		page, err := m.get(m.DinkdonkURL+"/"+kind+"/"+id+"/results", 4<<20)
		if err != nil {
			return nil, err
		}
		return json.Marshal(voteResults(kind, id, string(page), m.Now()))
	})
	if err == nil {
		m.results[key] = c
		// Old ones go: a vote is open for minutes.
		for k, r := range m.results {
			if m.Now().Sub(r.at) > time.Hour {
				delete(m.results, k)
			}
		}
	}
	return body, err
}

func mountMovies(mux *http.ServeMux, m *Movies, limit *limiter) {
	serve := func(make func() ([]byte, error)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if !limit.allow(clientIP(r)) {
				writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
				return
			}
			body, err := make()
			if err != nil {
				writeJSON(w, http.StatusBadGateway, map[string]string{"error": "the source didn't answer"})
				return
			}
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Cache-Control", "public, max-age=60")
			w.Write(body)
		}
	}
	mux.HandleFunc("GET /schedule", serve(func() ([]byte, error) {
		m.scheduleMu.Lock()
		defer m.scheduleMu.Unlock()
		return m.fresh(&m.schedule, scheduleFor, m.makeSchedule)
	}))
	mux.HandleFunc("GET /movies", serve(func() ([]byte, error) {
		m.historyMu.Lock()
		defer m.historyMu.Unlock()
		return m.fresh(&m.history, moviesFor, m.makeHistory)
	}))
	mux.HandleFunc("GET /votes/{kind}/{id}", func(w http.ResponseWriter, r *http.Request) {
		kind, id := r.PathValue("kind"), r.PathValue("id")
		if (kind != "poll" && kind != "rate") || !voteID.MatchString(id) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "no such vote"})
			return
		}
		serve(func() ([]byte, error) { return m.result(kind, id) })(w, r)
	})
}
