package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// A calendar as Google's feed writes it (CRLF, folded lines), with what destiny.gg's holds:
// a weekly repeat in New York time across the switch to winter time, a date taken out,
// a date moved, a date cancelled, a daily repeat with an end, a monthly one, an all-day
// event and a one-off in UTC.
const testICS = "BEGIN:VCALENDAR\r\n" +
	"BEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:DAYLIGHT\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE\r\n" +
	"BEGIN:VEVENT\r\nDTSTART;TZID=America/New_York:20261021T150000\r\nDTEND;TZID=America/New_York:20261021T190000\r\n" +
	"RRULE:FREQ=WEEKLY;UNTIL=20261119T045959Z;BYDAY=WE\r\nEXDATE;TZID=America/New_York:20261028T150000\r\n" +
	"UID:pcg@google.com\r\nSUMMARY:Politics/Chillin'/Games\r\nDESCRIPTION:Line one\\nwith a\\, comma and a long\r\n  folded line\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nDTSTART;TZID=America/New_York:20261105T120000\r\nDTEND;TZID=America/New_York:20261105T160000\r\n" +
	"RECURRENCE-ID;TZID=America/New_York:20261104T150000\r\nUID:pcg@google.com\r\nSUMMARY:Politics (moved)\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nDTSTART;TZID=America/New_York:20261111T150000\r\nDTEND;TZID=America/New_York:20261111T190000\r\n" +
	"RECURRENCE-ID;TZID=America/New_York:20261111T150000\r\nUID:pcg@google.com\r\nSTATUS:CANCELLED\r\nSUMMARY:Politics/Chillin'/Games\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nDTSTART:20261201T200000Z\r\nDTEND:20261201T210000Z\r\nRRULE:FREQ=DAILY;UNTIL=20261203T200000Z\r\nUID:daily\r\nSUMMARY:Daily\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nDTSTART;TZID=America/Chicago:20261001T100000\r\nDTEND;TZID=America/Chicago:20261001T110000\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=1\r\nUID:monthly\r\nSUMMARY:Monthly\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261227\r\nUID:allday\r\nSUMMARY:Holiday\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nDTSTART:20261215T233000Z\r\nDTEND:20261216T013000Z\r\nUID:once\r\nSUMMARY:A Debate\r\nEND:VEVENT\r\n" +
	"END:VCALENDAR\r\n"

func occurrencesOf(list []icsOccurrence, title string) []string {
	var out []string
	for _, o := range list {
		if o.Title == title {
			if o.AllDay {
				out = append(out, o.Start.Format("2006-01-02")+".."+o.End.Format("2006-01-02"))
			} else {
				out = append(out, o.Start.UTC().Format("2006-01-02T15:04Z")+"+"+o.End.Sub(o.Start).String())
			}
		}
	}
	return out
}

func TestICSRepeats(t *testing.T) {
	from := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	to := time.Date(2027, 1, 15, 0, 0, 0, 0, time.UTC)
	got := icsWindow(parseICS(testICS), from, to)

	// Weekly on Wednesdays at 15:00 New York time: 19:00 UTC in summer time, 20:00 after
	// 1 Nov. 28 Oct taken out, 4 Nov moved to Thursday noon, 11 Nov cancelled; UNTIL ends it.
	want := []string{"2026-10-21T19:00Z+4h0m0s", "2026-11-18T20:00Z+4h0m0s"}
	if g := occurrencesOf(got, "Politics/Chillin'/Games"); strings.Join(g, " ") != strings.Join(want, " ") {
		t.Errorf("weekly: %v, want %v", g, want)
	}
	if g := occurrencesOf(got, "Politics (moved)"); len(g) != 1 || g[0] != "2026-11-05T17:00Z+4h0m0s" {
		t.Errorf("moved date: %v", g)
	}
	for _, o := range got {
		if o.Title == "Politics/Chillin'/Games" && o.Desc != "Line one\nwith a, comma and a long folded line" {
			t.Errorf("description: %q", o.Desc)
		}
	}
	if g := occurrencesOf(got, "Daily"); len(g) != 3 {
		t.Errorf("daily to its UNTIL: %v", g)
	}
	// The 1st of each month, 10:00 Chicago time, October to January.
	if g := occurrencesOf(got, "Monthly"); len(g) != 4 || g[0] != "2026-10-01T15:00Z+1h0m0s" || g[3] != "2027-01-01T16:00Z+1h0m0s" {
		t.Errorf("monthly: %v", g)
	}
	if g := occurrencesOf(got, "Holiday"); len(g) != 1 || g[0] != "2026-12-25..2026-12-27" {
		t.Errorf("all day: %v", g)
	}
	if g := occurrencesOf(got, "A Debate"); len(g) != 1 || g[0] != "2026-12-15T23:30Z+2h0m0s" {
		t.Errorf("one-off: %v", g)
	}
	// In start order, and only what overlaps the window.
	for i := 1; i < len(got); i++ {
		if got[i].Start.Before(got[i-1].Start) {
			t.Fatalf("not in order at %d", i)
		}
	}
	narrow := icsWindow(parseICS(testICS), time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC), time.Date(2026, 12, 3, 0, 0, 0, 0, time.UTC))
	if g := occurrencesOf(narrow, "Daily"); len(g) != 1 {
		t.Errorf("window: %v", g)
	}
}

// dinkdonk's TV guide as its /schedule page writes it (21 Dec 2026), with a booked film
// as its stylesheet's .tv-guide__event classes describe one.
const testGuide = `<div class="tv-guide" data-tv-guide-target="guide">
<div class="tv-guide__session" data-start="2026-12-25 21:00:00" data-end="2026-12-26 12:00:00"> <div class="tv-guide__card">
<span class="tv-guide__primetime" data-start="2026-12-25 21:00:00" data-end="2026-12-26 00:00:00"></span>
<span class="tv-guide__primetime" data-start="2026-12-26 09:00:00" data-end="2026-12-26 12:00:00"></span>
<div class="tv-guide__event" data-start="2026-12-25 21:30:00"><img class="tv-guide__event-poster" src="https://image.tmdb.org/t/p/w92/x.jpg">
<div class="tv-guide__event-info"><span class="tv-guide__event-name">Gremlins &amp; Friends</span></div></div>
</div></div>
<div class="tv-guide__session" data-start="2026-12-27 13:00:00" data-end="2026-12-27 17:00:00"> <div class="tv-guide__card">
<div class="tv-guide__empty">No events scheduled for this session</div></div></div></div>`

func TestMovieNights(t *testing.T) {
	got := movieNights(testGuide)
	if len(got) != 2 {
		t.Fatalf("sessions: %d", len(got))
	}
	if got[0].Start != time.Date(2026, 12, 26, 2, 0, 0, 0, time.UTC).UnixMilli() || got[0].End != time.Date(2026, 12, 26, 17, 0, 0, 0, time.UTC).UnixMilli() {
		t.Errorf("times, New York to UTC: %+v", got[0])
	}
	if len(got[0].Primetime) != 2 || len(got[1].Primetime) != 0 {
		t.Errorf("primetime: %+v", got)
	}
	if len(got[0].Booked) != 1 || got[0].Booked[0].Title != "Gremlins & Friends" || got[0].Booked[0].Poster == "" ||
		got[0].Booked[0].Start != time.Date(2026, 12, 26, 2, 30, 0, 0, time.UTC).UnixMilli() || len(got[1].Booked) != 0 {
		t.Errorf("booked: %+v", got)
	}
}

const testExport = "title,type,imdb_id,rating_id,watched_at_utc,selection_method,polls,conductor,picker,notes\n" +
	"\"The Only Living Pickpocket in New York\",movie,tt36482679,0qcv1,\"2026-12-20 17:49:17\",dictator,,Nuddel,,\"New release\"\n" +
	"Gremlins,movie,tt0087363,rgqTT,\"2026-12-20 10:14:33\",poll,\"FZUuQ,N8KPW\",Ozma,Ozma,\n" +
	"broken,movie,,,not a date,,,,,\n"

func TestWatchLog(t *testing.T) {
	got, err := watchLog([]byte(testExport))
	if err != nil || len(got) != 2 {
		t.Fatalf("%v %+v", err, got)
	}
	g := got[1]
	if g.Title != "Gremlins" || g.IMDb != "tt0087363" || g.Rating != "rgqTT" || g.How != "poll" || g.Conductor != "Ozma" ||
		strings.Join(g.Polls, ",") != "FZUuQ,N8KPW" || g.At != time.Date(2026, 12, 20, 10, 14, 33, 0, time.UTC).UnixMilli() {
		t.Errorf("row: %+v", g)
	}
	if got[0].Notes != "New release" || got[0].Picker != "" {
		t.Errorf("row: %+v", got[0])
	}
}

// A poll's and a rating's results pages, cut down to the markup they had on 21 Dec 2026.
const testPoll = `<div class="section-header__content"> <h2 class="section-header__heading">12/20/26 Poll</h2> <div class="section-header__footer-group"> <span class="section-header__footer">Multiple Choice Poll created by Ozma</span> <span class="section-header__footer">Ended on <time data-controller="unix-timestamp" data-unix-timestamp-unix-value="1797748317"></time></span> </div>
<div data-controller="poll-result" data-poll-result-type-value="multi_choice" data-poll-result-users-value="200"> <div class="options">
<div class="option-group"> <div class="option"> <div class="option__top"> <img src="https://image.tmdb.org/t/p/w92/a.jpg"> <div class="option__details"> <div class="option__title-row"> <a class="link" href="https://imdb.com/title/tt0075148" target="_blank">Rocky (1976)</a> </div>
<span><span data-controller="format-number" data-format-number-value-value="78.08">78.08</span> % (<span data-controller="format-number" data-format-number-value-value="9252">9,252</span> reviews)</span> </div> </div>
<div class="option__end"> <span><span data-controller="format-number" data-format-number-value-value="112">112</span> votes (<span data-controller="format-number" data-format-number-value-value="22.535211267606">22.54</span>%)</span> </div> </div> </div>
<div class="option-group"> <div class="option"> <div class="option__top"> <img src="https://image.tmdb.org/t/p/w92/b.jpg"> <div class="option__details"> <div class="option__title-row"> <a class="link" href="https://imdb.com/title/tt0241527" target="_blank">Harry Potter and the Philosopher&#039;s Stone (2001)</a> </div> </div>
<div class="option__end"> <span><span data-controller="format-number" data-format-number-value-value="98">98</span> votes (<span data-controller="format-number" data-format-number-value-value="19.7">19.70</span>%)</span> </div> </div> </div>
</div></div>`

const testRating = `<h2 class="section-header__heading">Rating Poll</h2> <div class="section-header__footer-group"> <span class="section-header__footer">Created by Ozma</span> <span class="section-header__footer">Ended on <time data-unix-timestamp-unix-value="1797768333"></time></span> </div>
<div id="rating"> <div class="option-group"> <div class="option"> <div class="option__top"> <img src="https://image.tmdb.org/t/p/w92/g.jpg"> <div class="option__details"> <div class="option__title-row"> <a class="link" href="https://imdb.com/title/tt0087363" target="_blank">Gremlins (1984)</a> </div> </div> </div> </div>
<div class="rating-stars"> <span>Average <span data-controller="format-number" data-format-number-value-value="3.3214285714286">3.32</span> / 5</span>
<span><span data-controller="format-number" data-format-number-value-value="14">14</span> total votes (and <span data-controller="format-number" data-format-number-value-value="3">3</span> didn't watch)</span> </div></div>`

// An open rating as it was on 26 Dec 2026: "not yet public" above its own heading, and
// "Ended on" already there with the planned end.
const testOpenRating = `<h2 class="section-header__heading">The results of this rating poll are not yet public</h2>
<div class="section-header__footer-group"> <span class="section-header__footer" data-controller="view-results" data-seconds="185"></span> </div>
<h2 class="section-header__heading">Rating Poll</h2> <div class="section-header__footer-group"> <span class="section-header__footer">Created by Ozma</span>
<span class="section-header__footer">Ended on <time data-controller="unix-timestamp" data-unix-timestamp-unix-value="1798270176"></time></span> </div>
<div id="rating"> <div class="option-group"> <div class="option"> <div class="option__top"> <div class="option__details"> <div class="option__title-row"> <a class="link" href="https://imdb.com/title/tt0104431" target="_blank">Home Alone 2: Lost in New York (1992)</a> </div> </div> </div> </div> </div>
<div class="rating-stars"> <span>Average TBD / 5</span> </div></div>`

// A poll of plain words, one of them with a choice of its own (w4r98, 25 Dec 2026).
const testWordsPoll = `<h2 class="section-header__heading">Continuation Poll</h2> <div class="section-header__footer-group"> <span class="section-header__footer">Single Choice Poll created by Ozma</span> <span class="section-header__footer">Ended on <time data-unix-timestamp-unix-value="1798261867"></time></span> </div>
<div data-controller="poll-result" data-poll-result-type-value="single_choice" data-poll-result-users-value="61"> <div class="options">
<div class="option-group"> <div class="option"> <div class="option__top"> <div class="option__details">
 <span>Continue Conducting</span> </div> <div class="option__end"> <span><span data-format-number-value-value="49">49</span> votes (<span data-format-number-value-value="80.327868852459">80.33</span>%)</span> </div> </div> </div>
<div class="option option-group__sub"> <div class="option__top"> <div class="option__details"> <span>With Current Conductor</span> </div> <div class="option__end"> <span><span data-format-number-value-value="31">31</span> votes (<span data-format-number-value-value="63.26">63.26</span>%)</span> </div> </div> </div>
<div class="option option-group__sub"> <div class="option__top"> <div class="option__details"> <span>With New Conductor</span> </div> <div class="option__end"> <span><span data-format-number-value-value="18">18</span> votes (<span data-format-number-value-value="36.73">36.73</span>%)</span> </div> </div> </div> </div>
<div class="option-group"> <div class="option"> <div class="option__top"> <div class="option__details"> <span>End Conducting</span> </div> <div class="option__end"> <span><span data-format-number-value-value="12">12</span> votes (<span data-format-number-value-value="19.67">19.67</span>%)</span> </div> </div> </div> </div>
</div></div>`

// After every vote above ended.
var voteDay = time.UnixMilli(1798300000000)

func TestOpenVote(t *testing.T) {
	ends := int64(1798270176000)
	open := voteResults("rate", "QgApX", testOpenRating, time.UnixMilli(ends-60_000))
	if open.Title != "Rating Poll" || open.Ends != ends || open.Ended != 0 || !open.Hidden || open.Options[0].Title != "Home Alone 2: Lost in New York (1992)" {
		t.Errorf("open: %+v", open)
	}
	// An open poll's end came with decimals (wyDBn), and its plain-word options read "TBA" too.
	poll := voteResults("poll", "wyDBn", `<h2 class="section-header__heading">The results of this poll are not yet public</h2> <h2 class="section-header__heading">Christmas moobie poll 2</h2>
<span class="section-header__footer">Multiple Choice Poll created by Ozma</span> <span class="section-header__footer">Ended on <time data-unix-timestamp-unix-value="1798270772.9743"></time></span> </div>
<div class="option-group"> <div class="option"> <div class="option__top"> <div class="option__details"> <a class="link" href="https://imdb.com/title/tt0099496" target="_blank">Elves (1989)</a> </div> <div class="option__end"> <span>TBA</span> </div> </div> </div> </div>
<div class="option-group"> <div class="option"> <div class="option__top"> <div class="option__details"> <span>Ozma&#039;s Choice</span> </div> <div class="option__end"> <span>TBA</span> </div> </div> </div> </div>`, time.UnixMilli(ends))
	if poll.Title != "Christmas moobie poll 2" || poll.Ends != 1798270772000 || poll.Ended != 0 || !poll.Hidden || poll.Pick != "multi" || len(poll.Options) != 2 || poll.Options[1].Title != "Ozma's Choice" {
		t.Errorf("open poll: %+v", poll)
	}
	if after := voteResults("rate", "QgApX", testOpenRating, time.UnixMilli(ends)); after.Ended != ends {
		t.Errorf("over: %+v", after)
	}
}

func TestPollOfWords(t *testing.T) {
	v := voteResults("poll", "w4r98", testWordsPoll, voteDay)
	if v.Pick != "single" || v.Hidden || len(v.Options) != 2 || v.Options[0].Title != "Continue Conducting" || *v.Options[0].Votes != 49 || v.Options[1].Title != "End Conducting" || v.Options[1].Sub != nil {
		t.Fatalf("poll: %+v", v)
	}
	if sub := v.Options[0].Sub; len(sub) != 2 || sub[1].Title != "With New Conductor" || *sub[1].Votes != 18 {
		t.Errorf("sub: %+v", sub)
	}
}

func TestVoteResults(t *testing.T) {
	p := voteResults("poll", "FZUuQ", testPoll, voteDay)
	if p.Title != "12/20/26 Poll" || p.About != "Multiple Choice Poll created by Ozma" || p.Ended != 1797748317000 || p.Ends != p.Ended || p.Pick != "multi" || p.Voters != 200 {
		t.Errorf("poll: %+v", p)
	}
	if len(p.Options) != 2 || p.Hidden || p.Options[0].Title != "Rocky (1976)" || *p.Options[0].Votes != 112 || *p.Options[0].Share < 22.5 ||
		p.Options[1].Title != "Harry Potter and the Philosopher's Stone (2001)" || *p.Options[1].Votes != 98 || p.Options[0].Poster == "" {
		t.Errorf("options: %+v", p.Options)
	}
	r := voteResults("rate", "rgqTT", testRating, voteDay)
	if len(r.Options) != 1 || r.Hidden || r.Options[0].Title != "Gremlins (1984)" || *r.Average < 3.32 || *r.Average > 3.33 || r.Voters != 14 || r.Skipped != 3 {
		t.Errorf("rating: %+v", r)
	}
	// Nobody said they didn't watch it: the page leaves that part out.
	all := voteResults("rate", "QgApX", strings.Replace(testRating, `total votes (and <span data-controller="format-number" data-format-number-value-value="3">3</span> didn't watch)`, "total votes", 1), voteDay)
	if all.Voters != 14 || all.Skipped != 0 || all.Hidden {
		t.Errorf("rating everyone watched: %+v", all)
	}
	// Open: dinkdonk lists the options but keeps their counts back.
	open := voteResults("poll", "OPEN1", `<h2 class="section-header__heading">12/22/26 Poll</h2> <span class="section-header__footer">Multiple Choice Poll created by Ozma</span> </div>
<div class="option-group"> <div class="option"> <img src="https://image.tmdb.org/t/p/w92/a.jpg"> <a class="link" href="https://imdb.com/title/tt0075148" target="_blank">Rocky (1976)</a> </div> </div>`, voteDay)
	if !open.Hidden || open.Ended != 0 || len(open.Options) != 1 || open.Options[0].Votes != nil {
		t.Errorf("open poll: %+v", open)
	}
	if b, _ := json.Marshal(open); strings.Contains(string(b), `"votes"`) || !strings.Contains(string(b), `"hidden":true`) {
		t.Errorf("open poll's JSON: %s", b)
	}
}

func TestScheduleEndpoints(t *testing.T) {
	asked := map[string]int{}
	calendarDown := false
	src := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		asked[r.URL.Path]++
		switch r.URL.Path {
		case "/cal.ics":
			if calendarDown {
				http.Error(w, "down", http.StatusBadGateway)
				return
			}
			w.Write([]byte(testICS))
		case "/schedule":
			w.Write([]byte(testGuide))
		case "/history/export.csv":
			w.Write([]byte(testExport))
		case "/poll/FZUuQ/results":
			w.Write([]byte(testPoll))
		default:
			http.NotFound(w, r)
		}
	}))
	defer src.Close()
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)
	m := newMovies(src.Client())
	m.CalendarURL, m.DinkdonkURL, m.Now = src.URL+"/cal.ics", src.URL, func() time.Time { return now }
	mux := http.NewServeMux()
	mountMovies(mux, m, newLimiter(100, time.Minute))
	get := func(path string) (int, map[string]any) {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		var body map[string]any
		json.Unmarshal(rec.Body.Bytes(), &body)
		return rec.Code, body
	}

	code, s := get("/schedule")
	if code != 200 {
		t.Fatalf("schedule: %d", code)
	}
	events, _ := s["events"].([]any)
	movies, _ := s["movies"].([]any)
	// The window is 16 Nov to 1 Mar: the weekly repeat's 18 Nov, the daily repeat's three,
	// the 1st of December, January and February, the debate and the holiday.
	if len(events) != 9 || len(movies) != 2 {
		t.Errorf("schedule: %d events, %d movie nights: %v", len(events), len(movies), s)
	}
	// Cached for 15 minutes; when it's stale and the calendar is down, the last good copy.
	get("/schedule")
	if asked["/cal.ics"] != 1 {
		t.Errorf("asked the calendar %d times", asked["/cal.ics"])
	}
	now = now.Add(16 * time.Minute)
	calendarDown = true
	if code, s2 := get("/schedule"); code != 200 || len(s2["events"].([]any)) != 9 {
		t.Errorf("stale copy: %d %v", code, s2)
	}

	if code, h := get("/movies"); code != 200 || len(h["movies"].([]any)) != 2 {
		t.Errorf("movies: %d %v", code, h)
	}
	if code, v := get("/votes/poll/FZUuQ"); code != 200 || len(v["options"].([]any)) != 2 || v["url"] != "https://dinkdonk.mov/poll/FZUuQ" {
		t.Errorf("vote: %d %v", code, v)
	}
	if code, _ := get("/votes/poll/no!"); code != 404 {
		t.Errorf("a bad id: %d", code)
	}
	if code, _ := get("/votes/other/FZUuQ"); code != 404 {
		t.Errorf("a bad kind: %d", code)
	}
	if code, _ := get("/votes/rate/zzzzz"); code != 502 {
		t.Errorf("a vote the source doesn't have: %d", code)
	}
}
