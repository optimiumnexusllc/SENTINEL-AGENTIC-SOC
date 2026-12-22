package discovery

import (
	"context"
	"net"
	"strconv"
	"time"
)

const defaultDialTimeout = 2 * time.Second

// TCPProber sonde une cible par une connexion TCP (ouverture = joignable).
// Prober de production ; les tests utilisent un prober factice déterministe.
type TCPProber struct {
	Timeout time.Duration
	dialer  *net.Dialer
}

// NewTCPProber construit un prober TCP avec un délai raisonnable.
func NewTCPProber() *TCPProber {
	return &TCPProber{Timeout: defaultDialTimeout}
}

func (p *TCPProber) timeout() time.Duration {
	if p.Timeout > 0 {
		return p.Timeout
	}
	return defaultDialTimeout
}

// Probe ouvre puis ferme une connexion TCP : succès => cible joignable.
func (p *TCPProber) Probe(ctx context.Context, t Target) bool {
	d := net.Dialer{Timeout: p.timeout()}
	addr := net.JoinHostPort(t.Host, strconv.Itoa(t.Port))
	conn, err := d.DialContext(ctx, "tcp", addr)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}
