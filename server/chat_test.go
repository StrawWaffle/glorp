package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
)

// chatServer sends one BROADCAST naming itself to each connection, then holds
// it open; while refusing it answers 503, as the relay does when it has no chat.
func chatServer(t *testing.T, name string, refusing *atomic.Bool) *httptest.Server {
	t.Helper()
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if refusing != nil && refusing.Load() {
			http.Error(w, "no chat from the collector just now", http.StatusServiceUnavailable)
			return
		}
		conn, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		defer conn.CloseNow()
		_ = conn.Write(r.Context(), websocket.MessageText, []byte(`BROADCAST {"data":"from `+name+`","timestamp":1}`))
		<-r.Context().Done()
	}))
	t.Cleanup(s.Close)
	return s
}

func wsURL(s *httptest.Server) string { return "ws" + strings.TrimPrefix(s.URL, "http") }

func TestChatFallsBackAndReturnsToTheRelay(t *testing.T) {
	var refusing atomic.Bool
	refusing.Store(true)
	relay := chatServer(t, "relay", &refusing)
	direct := chatServer(t, "direct", nil)

	got := make(chan string, 10)
	c := &Chat{
		URL:         wsURL(relay),
		Fallback:    wsURL(direct),
		PreferAgain: 700 * time.Millisecond,
		OnBroadcast: func(text string, at int64) { got <- text },
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go c.Run(ctx)

	wait := func(want string) {
		t.Helper()
		select {
		case text := <-got:
			if text != want {
				t.Fatalf("got %q, want %q", text, want)
			}
		case <-time.After(5 * time.Second):
			t.Fatalf("no %q", want)
		}
	}
	wait("from direct")
	refusing.Store(false)
	wait("from relay")
}

func TestChatWithoutFallbackStaysOnItsURL(t *testing.T) {
	direct := chatServer(t, "only", nil)
	got := make(chan string, 1)
	c := &Chat{URL: wsURL(direct), OnBroadcast: func(text string, at int64) { got <- text }}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go c.Run(ctx)
	select {
	case text := <-got:
		if text != "from only" {
			t.Fatalf("got %q", text)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("nothing arrived")
	}
}
