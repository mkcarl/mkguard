package peerresolver

import (
	"context"
	"fmt"
	"sync"

	"github.com/google/uuid"
	"golang.org/x/sync/singleflight"
	"gorm.io/gorm"

	"mkguard/internal/models"
)

type PeerIDs struct {
	UserID   string
	PeerID   string
	DeviceID string
}

type Resolver struct {
	db    *gorm.DB
	cache sync.Map
	sf    singleflight.Group
}

func New(db *gorm.DB) *Resolver {
	return &Resolver{db: db}
}

func (r *Resolver) Resolve(ctx context.Context, publicKey string) (PeerIDs, error) {
	if v, ok := r.cache.Load(publicKey); ok {
		return v.(PeerIDs), nil
	}

	v, err, _ := r.sf.Do(publicKey, func() (any, error) {
		var peer models.VpnPeer
		if err := r.db.WithContext(ctx).
			Select("user_id").
			Where("public_key = ?", publicKey).
			First(&peer).Error; err != nil {
			return nil, fmt.Errorf("peer not found for public key: %w", err)
		}
		ids := PeerIDs{
			UserID:   peer.UserID,
			PeerID:   publicKey,
			DeviceID: uuid.Nil.String(),
		}
		r.cache.Store(publicKey, ids)
		return ids, nil
	})
	if err != nil {
		return PeerIDs{}, err
	}
	return v.(PeerIDs), nil
}

// ResolveByVpnIP looks up peer IDs by VPN IP address (e.g. "10.0.0.2").
// The DB stores VPN IPs as CIDR (e.g. "10.0.0.2/32"), so we compare the host part.
func (r *Resolver) ResolveByVpnIP(ctx context.Context, ip string) (PeerIDs, error) {
	cacheKey := "vpnip:" + ip
	if v, ok := r.cache.Load(cacheKey); ok {
		return v.(PeerIDs), nil
	}

	v, err, _ := r.sf.Do(cacheKey, func() (any, error) {
		var peer models.VpnPeer
		if err := r.db.WithContext(ctx).
			Select("user_id, public_key").
			Where("split_part(vpn_ip, '/', 1) = ?", ip).
			First(&peer).Error; err != nil {
			return nil, fmt.Errorf("peer not found for vpn_ip %s: %w", ip, err)
		}
		ids := PeerIDs{
			UserID:   peer.UserID,
			PeerID:   peer.PublicKey,
			DeviceID: uuid.Nil.String(),
		}
		r.cache.Store(cacheKey, ids)
		return ids, nil
	})
	if err != nil {
		return PeerIDs{}, err
	}
	return v.(PeerIDs), nil
}

// Invalidate removes a peer from the cache (call when a peer is deleted or updated).
func (r *Resolver) Invalidate(publicKey string) {
	r.cache.Delete(publicKey)
}
