package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Line is one chat message as Glorp shows it: an id to key it by, who, what,
// when (milliseconds) and the flairs chat sent with it.
type Line struct {
	ID     int64    `json:"id"`
	Nick   string   `json:"nick"`
	Text   string   `json:"text"`
	At     int64    `json:"at"`
	Flairs []string `json:"flairs"`
}

// Archive asks StrawWaffle's chat archive (dgg-archive) on the Docker network.
// It keeps every message since 2013; mentions cover its hot store, the last
// ~35 days, and time ranges the whole history.
type Archive struct {
	URL    string
	Client *http.Client
	// ModstateURL is the relay's nukes and mutelinks (community.go).
	ModstateURL string
}

type archiveRow struct {
	ID     int64    `json:"id"`
	TS     string   `json:"ts"`
	Nick   string   `json:"nick"`
	Text   string   `json:"text"`
	Flairs []string `json:"flairs"`
}

func (a *Archive) get(ctx context.Context, path string, q url.Values, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(a.URL, "/")+path+"?"+q.Encode(), nil)
	if err != nil {
		return err
	}
	resp, err := a.Client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("archive %s: %s", path, resp.Status)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

// seconds is a millisecond time as the archive takes it: unix seconds with a fraction.
func seconds(ms int64) string {
	return strconv.FormatFloat(float64(ms)/1000, 'f', 3, 64)
}

func lineOf(r archiveRow) (Line, bool) {
	t, err := time.Parse(time.RFC3339Nano, r.TS)
	if err != nil {
		return Line{}, false
	}
	flairs := r.Flairs
	if flairs == nil {
		flairs = []string{}
	}
	return Line{ID: r.ID, Nick: r.Nick, Text: r.Text, At: t.UnixMilli(), Flairs: flairs}, true
}

// Mentions are messages naming nick as a word, by someone else, oldest first:
// the newest limit after since, or with before (non-zero) the newest limit
// before it, for paging back. windowFrom says how far back the archive can
// answer (milliseconds).
func (a *Archive) Mentions(ctx context.Context, nick string, since, before int64, limit int) (lines []Line, windowFrom int64, err error) {
	q := url.Values{"nick": {nick}, "limit": {strconv.Itoa(limit)}}
	if before > 0 {
		q.Set("before", seconds(before))
	} else {
		q.Set("since", seconds(since))
	}
	var body struct {
		AsOf struct {
			WindowFrom string `json:"window_from"`
		} `json:"as_of"`
		Messages []archiveRow `json:"messages"`
	}
	if err := a.get(ctx, "/mentions", q, &body); err != nil {
		return nil, 0, err
	}
	if t, err := time.Parse(time.RFC3339Nano, body.AsOf.WindowFrom); err == nil {
		windowFrom = t.UnixMilli()
	}
	lines = []Line{}
	// The archive answers newest first.
	for i := len(body.Messages) - 1; i >= 0; i-- {
		if l, ok := lineOf(body.Messages[i]); ok {
			lines = append(lines, l)
		}
	}
	return lines, windowFrom, nil
}

const (
	// The archive reads at most 6 hours of everyone, or 31 days of a few users.
	rangeAll   = 6 * time.Hour
	rangeUsers = 31 * 24 * time.Hour
	// One /convo request reads at most this many ranges before handing back a
	// cursor, so a quiet stretch can't keep one request busy.
	convoRanges = 4
)

// Convo is chat after `after` (milliseconds) up to `to`, oldest first, for
// everyone or only users: at least one page of `page` lines unless it runs
// out, never splitting a millisecond between pages. next is the cursor for
// the following page (the last line's time, or how far it read), 0 once `to`
// is reached.
func (a *Archive) Convo(ctx context.Context, users []string, after, to int64, page int) (lines []Line, next int64, err error) {
	span := rangeAll
	if len(users) > 0 {
		span = rangeUsers
	}
	lines = []Line{}
	from := after + 1
	for i := 0; i < convoRanges && from < to; i++ {
		end := min(to, from+span.Milliseconds())
		q := url.Values{"from": {seconds(from)}, "to": {seconds(end)}, "limit": {strconv.Itoa(page - len(lines) + 1)}}
		if len(users) > 0 {
			q.Set("users", strings.Join(users, ","))
		}
		var body struct {
			Truncated bool         `json:"truncated"`
			Messages  []archiveRow `json:"messages"`
		}
		if err := a.get(ctx, "/chat/range", q, &body); err != nil {
			return nil, 0, err
		}
		got := make([]Line, 0, len(body.Messages))
		for _, r := range body.Messages {
			if l, ok := lineOf(r); ok {
				got = append(got, l)
			}
		}
		if body.Truncated || len(lines)+len(got) > page {
			// Stop before the last millisecond, so the next page starts whole with it.
			last := got[len(got)-1].At
			for len(got) > 0 && got[len(got)-1].At == last {
				got = got[:len(got)-1]
			}
			if len(lines)+len(got) == 0 {
				// More than a page in one millisecond: hand them all over.
				got, _, err = a.sameMillisecond(ctx, users, last)
				if err != nil {
					return nil, 0, err
				}
			}
			lines = append(lines, got...)
			return withIDs(lines), lines[len(lines)-1].At, nil
		}
		lines = append(lines, got...)
		from = end
		if len(lines) >= page {
			break
		}
	}
	if from >= to {
		return withIDs(lines), 0, nil
	}
	return withIDs(lines), from - 1, nil
}

func (a *Archive) sameMillisecond(ctx context.Context, users []string, at int64) ([]Line, int64, error) {
	q := url.Values{"from": {seconds(at)}, "to": {seconds(at + 1)}, "limit": {"20000"}}
	if len(users) > 0 {
		q.Set("users", strings.Join(users, ","))
	}
	var body struct {
		Messages []archiveRow `json:"messages"`
	}
	if err := a.get(ctx, "/chat/range", q, &body); err != nil {
		return nil, 0, err
	}
	out := []Line{}
	for _, r := range body.Messages {
		if l, ok := lineOf(r); ok {
			out = append(out, l)
		}
	}
	return out, at, nil
}

// withIDs keys each line by its time and its place within that millisecond.
// A millisecond is never split between pages, so the ids are unique across
// a conversation.
func withIDs(lines []Line) []Line {
	for i := range lines {
		n := int64(0)
		if i > 0 && lines[i-1].At == lines[i].At {
			n = lines[i-1].ID%100 + 1
		}
		lines[i].ID = lines[i].At*100 + n
	}
	return lines
}
