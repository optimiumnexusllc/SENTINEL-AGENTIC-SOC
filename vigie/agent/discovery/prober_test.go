package discovery

import (
	"context"
	"net"
	"strconv"
	"testing"
	"time"
)

func TestTCPProberReachableAndClosed(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	defer ln.Close()
	_, portStr, _ := net.SplitHostPort(ln.Addr().String())
	port, _ := strconv.Atoi(portStr)

	p := &TCPProber{Timeout: time.Second}
	if !p.Probe(context.Background(), Target{Host: "127.0.0.1", Port: port}) {
		t.Error("un port ouvert doit être joignable")
	}

	// Port fermé : on ferme le listener puis on sonde le même port.
	ln.Close()
	if p.Probe(context.Background(), Target{Host: "127.0.0.1", Port: port}) {
		t.Error("un port fermé ne doit pas être joignable")
	}
}
