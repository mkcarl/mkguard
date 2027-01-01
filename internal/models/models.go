package models

import (
	"time"

	"gorm.io/gorm"
)

type Profile struct {
	ID              string    `gorm:"type:uuid;primaryKey"`
	Username        string
	AvatarURL       string
	IsAdmin         bool      `gorm:"default:false"`
	MaxPeers        int       `gorm:"not null;default:5"`
	MonthlyQuotaGB  *int      `gorm:"default:null"`
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

type VpnEndpoint struct {
	ID              int64          `gorm:"primaryKey;autoIncrement"`
	Name            string         `gorm:"not null"`
	Country         string         `gorm:"not null;default:''"`
	PublicIP        string         `gorm:"not null"`
	Port            int            `gorm:"not null"`
	ServerPublicKey string         `gorm:"not null"`
	Subnet          string         `gorm:"not null;default:'10.0.0.0/24'"`
	Tags            []string       `gorm:"serializer:json;default:'[]'"`
	Description     string         `gorm:"default:''"`
	CreatedAt       time.Time
	UpdatedAt       time.Time
	DeletedAt       gorm.DeletedAt `gorm:"index"`
}

func (e *VpnEndpoint) BeforeDelete(tx *gorm.DB) error {
	return tx.Where("vpn_endpoint_id = ?", e.ID).Delete(&VpnPeer{}).Error
}

type VpnPeer struct {
	ID            int64          `gorm:"primaryKey;autoIncrement"`
	UserID        string         `gorm:"type:uuid;not null"`
	User          Profile        `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE"`
	VpnEndpointID int64          `gorm:"not null"`
	Endpoint      VpnEndpoint    `gorm:"foreignKey:VpnEndpointID;constraint:OnDelete:CASCADE"`
	Name          string         `gorm:"not null;default:''"`
	VpnIP         string         `gorm:"not null"`
	PublicKey     string         `gorm:"not null;uniqueIndex"`
	PresharedKey  string         `gorm:"not null"`
	Status        string         `gorm:"not null;default:'active'"`
	CreatedAt     time.Time
	UpdatedAt     time.Time
	DeletedAt     gorm.DeletedAt `gorm:"index"`
}

type ChRawWgPeerStat struct {
	Ts            time.Time `ch:"ts"`
	UserID        string    `ch:"user_id"`
	PeerID        string    `ch:"peer_id"`
	DeviceID      string    `ch:"device_id"`
	RxBytes       uint64    `ch:"rx_bytes"`
	TxBytes       uint64    `ch:"tx_bytes"`
	LastHandshake time.Time `ch:"last_handshake"`
}

func (ChRawWgPeerStat) TableName() string { return "raw_wg_peer_stat" }

type ChRawDnsQuery struct {
	Ts              time.Time `ch:"ts"`
	UserID          string    `ch:"user_id"`
	DeviceID        string    `ch:"device_id"`
	PeerID          string    `ch:"peer_id"`
	QueryName       string    `ch:"query_name"`
	QueryType       string    `ch:"query_type"`
	ResponseCode    string    `ch:"response_code"`
	QueryDurationMs float64   `ch:"query_duration_ms"`
}

func (ChRawDnsQuery) TableName() string { return "raw_dns_queries" }