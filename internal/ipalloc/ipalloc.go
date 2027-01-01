package ipalloc

import (
	"errors"
	"net"
	"strings"
)

func NextFreeIP(subnet string, taken []string) (string, error) {
	_, ipNet, err := net.ParseCIDR(subnet)
	if err != nil {
		return "", err
	}
	takenSet := make(map[string]bool, len(taken))
	for _, s := range taken {
		if i := strings.IndexByte(s, '/'); i >= 0 {
			s = s[:i]
		}
		takenSet[s] = true
	}
	ip := make(net.IP, len(ipNet.IP))
	copy(ip, ipNet.IP)
	for i := range ip {
		ip[i] = ipNet.IP[i] & ipNet.Mask[i]
	}
	incIP(ip)
	incIP(ip)
	for ipNet.Contains(ip) {
		if s := ip.String(); !takenSet[s] {
			return s + "/32", nil
		}
		incIP(ip)
	}
	return "", errors.New("subnet exhausted: no free IP addresses")
}

func incIP(ip net.IP) {
	for j := len(ip) - 1; j >= 0; j-- {
		ip[j]++
		if ip[j] > 0 {
			break
		}
	}
}
