package main

import (
	"context"
	"encoding/json"
	"log"
	"math/rand/v2"
	"net/http"
	"strings"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"
)

// UserAgent names this service to destiny.gg, so whoever runs its servers can
// see what is connecting and where to find it.
const UserAgent = "Glorp API (+https://github.com/StrawWaffle/glorp)"

const (
	// One that stays up this long resets the backoff: the server completes
	// the handshake before it can reject a client.
	stableAfter = 5 * time.Second
	// Chat pings every 10 s; half a minute of nothing means it's gone.
	silenceLimit     = 30 * time.Second
	handshakeTimeout = 10 * time.Second
	// The user list on connect is a few hundred kilobytes at busy times.
	readLimit = 8 << 20
	// On the fallback, how long before trying the preferred socket again.
	preferAgainAfter = 5 * time.Minute
)

// Chat holds one anonymous connection to destiny.gg chat and hands every
// broadcast to OnBroadcast; chat messages themselves come from the archive.
// An anonymous connection gets `ME null`, the backlog (HISTORY), the user list
// (NAMES), then the live stream.
//
// URL is normally the chat archive's relay, which passes on the frames of the
// archive's own destiny.gg connection (NAMES first, no backlog). When it
// refuses or drops before it is stable, Fallback (destiny.gg itself) takes
// over, and after PreferAgain the relay is tried again.
type Chat struct {
	URL      string
	Fallback string
	// How long to stay on Fallback before trying URL again (preferAgainAfter when zero).
	PreferAgain time.Duration
	// Broadcasts (chat's system announcements): text and when, in milliseconds.
	OnBroadcast func(text string, at int64)
	connected   atomic.Bool
}

func (c *Chat) Connected() bool { return c.connected.Load() }

// Run connects and reconnects, with chat-gui's backoff, until ctx ends.
func (c *Chat) Run(ctx context.Context) {
	attempts := 0
	var fallbackSince time.Time // zero: on URL
	preferAgain := c.PreferAgain
	if preferAgain == 0 {
		preferAgain = preferAgainAfter
	}
	for ctx.Err() == nil {
		attempts++
		url, connCtx, cancel := c.URL, ctx, context.CancelFunc(func() {})
		if !fallbackSince.IsZero() {
			// The fallback runs until it's time to try the preferred socket again.
			url = c.Fallback
			connCtx, cancel = context.WithDeadline(ctx, fallbackSince.Add(preferAgain))
		}
		openedAt := c.connectOnce(connCtx, url)
		cancel()
		stable := !openedAt.IsZero() && time.Since(openedAt) >= stableAfter
		if stable {
			attempts = 0
		}
		switch {
		case fallbackSince.IsZero() && !stable && c.Fallback != "":
			log.Printf("chat: %s unavailable, using %s", c.URL, c.Fallback)
			fallbackSince, attempts = time.Now(), 0
			continue
		case !fallbackSince.IsZero() && time.Since(fallbackSince) >= preferAgain:
			log.Printf("chat: trying %s again", c.URL)
			fallbackSince, attempts = time.Time{}, 0
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(retryDelay(attempts, rand.Float64)):
		}
	}
}

// retryDelay is chat-gui's backoff: full jitter over a window that doubles
// with each failed attempt, from 3 s up to a minute.
func retryDelay(attempts int, random func() float64) time.Duration {
	const window, windowCap, least = 3 * time.Second, 60 * time.Second, 500 * time.Millisecond
	w := windowCap
	if attempts < 6 {
		w = min(windowCap, window*time.Duration(1<<attempts))
	}
	return least + time.Duration(random()*float64(w-least))
}

func (c *Chat) connectOnce(ctx context.Context, url string) time.Time {
	var last atomic.Int64
	touch := func() { last.Store(time.Now().UnixNano()) }
	dialCtx, cancelDial := context.WithTimeout(ctx, handshakeTimeout)
	// No Origin header: destiny.gg refuses other sites' origins and takes none.
	conn, _, err := websocket.Dial(dialCtx, url, &websocket.DialOptions{
		HTTPHeader:     http.Header{"User-Agent": []string{UserAgent}},
		OnPingReceived: func(context.Context, []byte) bool { touch(); return true },
		OnPongReceived: func(context.Context, []byte) { touch() },
	})
	cancelDial()
	if err != nil {
		if ctx.Err() == nil {
			log.Printf("chat: %v", err)
		}
		return time.Time{}
	}
	conn.SetReadLimit(readLimit)
	opened := time.Now()
	touch()
	c.connected.Store(true)
	log.Printf("chat: connected to %s", url)
	defer func() {
		c.connected.Store(false)
		_ = conn.CloseNow()
	}()

	connCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	go func() {
		tick := time.NewTicker(5 * time.Second)
		defer tick.Stop()
		for {
			select {
			case <-connCtx.Done():
				return
			case <-tick.C:
				if time.Since(time.Unix(0, last.Load())) >= silenceLimit {
					log.Printf("chat: went quiet, reconnecting")
					_ = conn.CloseNow()
					return
				}
			}
		}
	}()
	for {
		kind, data, err := conn.Read(connCtx)
		if err != nil {
			if ctx.Err() == nil {
				log.Printf("chat: %v", err)
			}
			return opened
		}
		touch()
		if kind == websocket.MessageText {
			if c.OnBroadcast != nil {
				for _, b := range broadcastsIn(string(data)) {
					c.OnBroadcast(b.Text, b.At)
				}
			}
		}
	}
}

// broadcast is one of chat's announcements: its text and when, in milliseconds.
type broadcast struct {
	Text string
	At   int64
}

type wireMessage struct {
	Nick      string `json:"nick"`
	Data      string `json:"data"`
	Timestamp int64  `json:"timestamp"`
}

// broadcastsIn reads chat's broadcasts in one frame, or in a HISTORY
// backlog: `BROADCAST {"data":"…","timestamp":…}`, with no nick.
func broadcastsIn(raw string) []broadcast {
	event, payload, _ := strings.Cut(raw, " ")
	switch strings.ToUpper(event) {
	case "BROADCAST":
		var w wireMessage
		if json.Unmarshal([]byte(payload), &w) != nil || w.Data == "" || w.Timestamp == 0 {
			return nil
		}
		return []broadcast{{Text: w.Data, At: w.Timestamp}}
	case "HISTORY":
		var lines []string
		if json.Unmarshal([]byte(payload), &lines) != nil {
			return nil
		}
		var out []broadcast
		for _, line := range lines {
			out = append(out, broadcastsIn(line)...)
		}
		return out
	}
	return nil
}
