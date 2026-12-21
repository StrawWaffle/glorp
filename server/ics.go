package main

// A small iCalendar reader for destiny.gg's schedule, a public Google Calendar:
// its events, with the repeats the calendar uses worked out for a window of
// time. What the calendar holds (read 21 Dec 2026): times in UTC, in a named
// zone (TZID) or all-day dates; repeats weekly on chosen days (some every
// other week), daily and monthly on a day of the month, with an end (UNTIL)
// or a count; dates taken out of a repeat (EXDATE) and single dates changed
// or cancelled (a VEVENT with the same UID and a RECURRENCE-ID). Other rules
// (yearly, a numbered weekday in a month) give the first date only.

import (
	"sort"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // the image has no zone files; the calendar names zones
)

type icsEvent struct {
	UID, Summary, Desc, Status string
	Start, End                 time.Time
	AllDay                     bool
	Loc                        *time.Location
	RRule                      map[string]string
	Ex                         map[int64]bool
	RecurID                    time.Time
	IsOverride                 bool
}

// An occurrence in the window: a timed event, or an all-day one from Start's
// date to End's (End's date not included).
type icsOccurrence struct {
	Title, Desc string
	Start, End  time.Time
	AllDay      bool
}

// icsLines unfolds the calendar's lines (a line starting with a space or tab
// goes on the one before).
func icsLines(text string) []string {
	raw := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
	var out []string
	for _, l := range raw {
		if (strings.HasPrefix(l, " ") || strings.HasPrefix(l, "\t")) && len(out) > 0 {
			out[len(out)-1] += l[1:]
			continue
		}
		out = append(out, l)
	}
	return out
}

// icsProp splits "NAME;P=1;Q=2:value" into its name, parameters and value.
func icsProp(line string) (string, map[string]string, string) {
	colon, quoted := -1, false
	for i, c := range line {
		if c == '"' {
			quoted = !quoted
		} else if c == ':' && !quoted {
			colon = i
			break
		}
	}
	if colon < 0 {
		return "", nil, ""
	}
	head, value := line[:colon], line[colon+1:]
	parts := strings.Split(head, ";")
	params := map[string]string{}
	for _, p := range parts[1:] {
		if k, v, ok := strings.Cut(p, "="); ok {
			params[strings.ToUpper(k)] = strings.Trim(v, `"`)
		}
	}
	return strings.ToUpper(parts[0]), params, value
}

func icsText(v string) string {
	r := strings.NewReplacer(`\n`, "\n", `\N`, "\n", `\,`, ",", `\;`, ";", `\\`, `\`)
	return r.Replace(v)
}

var zones = map[string]*time.Location{}

func zone(name string) *time.Location {
	if name == "" {
		return time.UTC
	}
	if l, ok := zones[name]; ok {
		return l
	}
	l, err := time.LoadLocation(name)
	if err != nil {
		l = time.UTC
	}
	zones[name] = l
	return l
}

// icsTime reads a DATE or DATE-TIME value: UTC with a Z, in TZID's zone, or
// (all-day) a date at midnight UTC.
func icsTime(params map[string]string, v string) (time.Time, bool, *time.Location, bool) {
	v = strings.TrimSpace(v)
	if params["VALUE"] == "DATE" || len(v) == 8 {
		t, err := time.Parse("20060102", v)
		return t, true, time.UTC, err == nil
	}
	if strings.HasSuffix(v, "Z") {
		t, err := time.Parse("20060102T150405Z", v)
		return t, false, time.UTC, err == nil
	}
	loc := zone(params["TZID"])
	t, err := time.ParseInLocation("20060102T150405", v, loc)
	return t, false, loc, err == nil
}

// parseICS reads the calendar's VEVENTs.
func parseICS(text string) []icsEvent {
	var out []icsEvent
	var ev *icsEvent
	for _, line := range icsLines(text) {
		name, params, value := icsProp(line)
		switch {
		case name == "BEGIN" && value == "VEVENT":
			ev = &icsEvent{Ex: map[int64]bool{}, Loc: time.UTC}
		case name == "END" && value == "VEVENT":
			if ev != nil && !ev.Start.IsZero() {
				if ev.End.IsZero() || !ev.End.After(ev.Start) {
					if ev.AllDay {
						ev.End = ev.Start.AddDate(0, 0, 1)
					} else {
						ev.End = ev.Start.Add(time.Hour)
					}
				}
				out = append(out, *ev)
			}
			ev = nil
		case ev == nil:
		case name == "UID":
			ev.UID = value
		case name == "SUMMARY":
			ev.Summary = icsText(value)
		case name == "DESCRIPTION":
			ev.Desc = icsText(value)
		case name == "STATUS":
			ev.Status = strings.ToUpper(value)
		case name == "DTSTART":
			if t, all, loc, ok := icsTime(params, value); ok {
				ev.Start, ev.AllDay, ev.Loc = t, all, loc
			}
		case name == "DTEND":
			if t, _, _, ok := icsTime(params, value); ok {
				ev.End = t
			}
		case name == "RRULE":
			ev.RRule = map[string]string{}
			for _, p := range strings.Split(value, ";") {
				if k, v, ok := strings.Cut(p, "="); ok {
					ev.RRule[strings.ToUpper(k)] = strings.ToUpper(v)
				}
			}
		case name == "EXDATE":
			for _, v := range strings.Split(value, ",") {
				if t, _, _, ok := icsTime(params, v); ok {
					ev.Ex[t.Unix()] = true
				}
			}
		case name == "RECURRENCE-ID":
			if t, _, _, ok := icsTime(params, value); ok {
				ev.RecurID, ev.IsOverride = t, true
			}
		}
	}
	return out
}

var weekdays = map[string]time.Weekday{"SU": time.Sunday, "MO": time.Monday, "TU": time.Tuesday, "WE": time.Wednesday, "TH": time.Thursday, "FR": time.Friday, "SA": time.Saturday}

// starts lists a repeating event's starts, in its own zone and at its own time of
// day, from its first up to [to], stopping at its UNTIL or COUNT.
func (ev icsEvent) starts(to time.Time) []time.Time {
	first := ev.Start.In(ev.Loc)
	if ev.RRule == nil {
		return []time.Time{ev.Start}
	}
	interval, _ := strconv.Atoi(ev.RRule["INTERVAL"])
	if interval < 1 {
		interval = 1
	}
	count, _ := strconv.Atoi(ev.RRule["COUNT"])
	var until time.Time
	if u := ev.RRule["UNTIL"]; u != "" {
		if t, all, _, ok := icsTime(map[string]string{"TZID": ev.Loc.String()}, u); ok {
			until = t
			if all { // the whole of that day
				until = time.Date(t.Year(), t.Month(), t.Day(), 23, 59, 59, 0, ev.Loc)
			}
		}
	}
	at := func(d time.Time) time.Time {
		return time.Date(d.Year(), d.Month(), d.Day(), first.Hour(), first.Minute(), first.Second(), 0, ev.Loc)
	}
	var out []time.Time
	add := func(t time.Time) bool { // false: no more
		if (!until.IsZero() && t.After(until)) || t.After(to) || (count > 0 && len(out) >= count) {
			return false
		}
		if !t.Before(ev.Start) {
			out = append(out, t)
		}
		return true
	}
	switch ev.RRule["FREQ"] {
	case "WEEKLY":
		var days []time.Weekday
		for _, d := range strings.Split(ev.RRule["BYDAY"], ",") {
			if w, ok := weekdays[strings.TrimLeft(d, "+-0123456789")]; ok {
				days = append(days, w)
			}
		}
		if len(days) == 0 {
			days = []time.Weekday{first.Weekday()}
		}
		wkst := time.Monday
		if w, ok := weekdays[ev.RRule["WKST"]]; ok {
			wkst = w
		}
		// Days in the order they come in a week starting on WKST.
		sort.Slice(days, func(i, j int) bool { return (days[i]-wkst+7)%7 < (days[j]-wkst+7)%7 })
		weekStart := first.AddDate(0, 0, -int((first.Weekday()-wkst+7)%7))
		for w := 0; w < 3000; w += interval {
			week := weekStart.AddDate(0, 0, 7*w)
			for _, d := range days {
				if !add(at(week.AddDate(0, 0, int((d-wkst+7)%7)))) {
					return out
				}
			}
		}
	case "DAILY":
		for n := 0; n < 20000; n += interval {
			if !add(at(first.AddDate(0, 0, n))) {
				return out
			}
		}
	case "MONTHLY":
		day := first.Day()
		if d, err := strconv.Atoi(ev.RRule["BYMONTHDAY"]); err == nil && d > 0 {
			day = d
		}
		for m := 0; m < 1200; m += interval {
			month := time.Date(first.Year(), first.Month()+time.Month(m), 1, 0, 0, 0, 0, ev.Loc)
			if day > time.Date(month.Year(), month.Month()+1, 0, 0, 0, 0, 0, ev.Loc).Day() {
				continue
			}
			if !add(at(time.Date(month.Year(), month.Month(), day, 0, 0, 0, 0, ev.Loc))) {
				return out
			}
		}
	default:
		return []time.Time{ev.Start}
	}
	return out
}

// icsWindow gives the calendar's occurrences that overlap [from, to], in start order.
func icsWindow(events []icsEvent, from, to time.Time) []icsOccurrence {
	changed := map[string]bool{} // "uid|start" of a repeat's date that has its own VEVENT
	for _, e := range events {
		if e.IsOverride {
			changed[e.UID+"|"+strconv.FormatInt(e.RecurID.Unix(), 10)] = true
		}
	}
	var out []icsOccurrence
	for _, e := range events {
		if e.Status == "CANCELLED" {
			continue
		}
		length := e.End.Sub(e.Start)
		for _, s := range e.starts(to) {
			if !e.IsOverride && (e.Ex[s.Unix()] || changed[e.UID+"|"+strconv.FormatInt(s.Unix(), 10)]) {
				continue
			}
			end := s.Add(length)
			if e.AllDay {
				end = s.AddDate(0, 0, int(length.Hours()/24+0.5))
			}
			if !end.After(from) || s.After(to) {
				continue
			}
			out = append(out, icsOccurrence{Title: e.Summary, Desc: e.Desc, Start: s, End: end, AllDay: e.AllDay})
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Start.Before(out[j].Start) })
	return out
}
