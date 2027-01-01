package portal

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
	"gorm.io/gorm"

	"mkguard/internal/agentregistry"
	"mkguard/internal/dto"
	"mkguard/internal/ipalloc"
	"mkguard/internal/middleware"
	"mkguard/internal/models"
)

type PeerHandler struct {
	db       *gorm.DB
	log      *zap.Logger
	registry agentregistry.Registry
}

func NewPeerHandler(db *gorm.DB, log *zap.Logger, registry agentregistry.Registry) *PeerHandler {
	return &PeerHandler{db: db, log: log, registry: registry}
}

func (h *PeerHandler) List(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	var peers []models.VpnPeer
	if err := h.db.Where("user_id = ?", userID).Find(&peers).Error; err != nil {
		h.log.Error("list portal peers", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	resp := make([]dto.PeerResponse, len(peers))
	for i, p := range peers {
		resp[i] = portalPeerToResponse(p)
	}
	c.JSON(http.StatusOK, resp)
}

func (h *PeerHandler) Create(c *gin.Context) {
	traceID := middleware.GetTraceID(c)
	userID, _ := middleware.GetUserID(c)

	var req dto.CreatePortalPeerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var profile models.Profile
	if err := h.db.First(&profile, "id = ?", userID).Error; err != nil {
		h.log.Error("get profile for peer create", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	var peerCount int64
	if err := h.db.Model(&models.VpnPeer{}).Where("user_id = ?", userID).Count(&peerCount).Error; err != nil {
		h.log.Error("count user peers", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	if int(peerCount) >= profile.MaxPeers {
		c.JSON(http.StatusForbidden, gin.H{"error": "peer limit reached"})
		return
	}

	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, req.VpnEndpointID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "vpn_endpoint_id not found"})
		} else {
			h.log.Error("get endpoint for peer create", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}

	if !h.registry.IsConnected(endpoint.ID) {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "agent not connected for this endpoint"})
		return
	}

	var takenIPs []string
	if err := h.db.Model(&models.VpnPeer{}).
		Where("vpn_endpoint_id = ?", endpoint.ID).
		Pluck("vpn_ip", &takenIPs).Error; err != nil {
		h.log.Error("fetch taken IPs", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	vpnIP, err := ipalloc.NextFreeIP(endpoint.Subnet, takenIPs)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		return
	}

	privateKey, err := wgtypes.GenerateKey()
	if err != nil {
		h.log.Error("generate private key", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	pubKey := privateKey.PublicKey()

	presharedKey, err := wgtypes.GenerateKey()
	if err != nil {
		h.log.Error("generate preshared key", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	if err := h.registry.Get(endpoint.ID).AddPeer(pubKey, presharedKey, vpnIP, traceID); err != nil {
		h.log.Error("add peer to wg", zap.Error(err), zap.String("trace_id", traceID))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to add peer"})
		return
	}

	peer := models.VpnPeer{
		UserID:        userID,
		VpnEndpointID: endpoint.ID,
		Name:          req.Name,
		VpnIP:         vpnIP,
		PublicKey:     pubKey.String(),
		PresharedKey:  presharedKey.String(),
		Status:        "active",
	}
	if err := h.db.Create(&peer).Error; err != nil {
		h.log.Error("create peer", zap.Error(err), zap.String("trace_id", traceID))
		_ = h.registry.Get(endpoint.ID).RemovePeer(pubKey, traceID)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	config := buildWGConfig(vpnIP, privateKey.String(), endpoint.ServerPublicKey, presharedKey.String(), endpoint.PublicIP, endpoint.Port)

	c.JSON(http.StatusCreated, dto.PortalCreatePeerResponse{
		PeerResponse: portalPeerToResponse(peer),
		PrivateKey:   privateKey.String(),
		Config:       config,
	})
}

func (h *PeerHandler) GetConfig(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	var peer models.VpnPeer
	if err := h.db.First(&peer, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get peer config", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}

	if peer.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "forbidden"})
		return
	}

	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, "id = ?", peer.VpnEndpointID).Error; err != nil {
		h.log.Error("get endpoint for config", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	config := buildWGConfig(peer.VpnIP, "", endpoint.ServerPublicKey, peer.PresharedKey, endpoint.PublicIP, endpoint.Port)
	c.JSON(http.StatusOK, dto.PeerConfigResponse{Config: config})
}

func (h *PeerHandler) Remove(c *gin.Context) {
	traceID := middleware.GetTraceID(c)
	userID, _ := middleware.GetUserID(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	var peer models.VpnPeer
	if err := h.db.First(&peer, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get peer for remove", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	if peer.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "forbidden"})
		return
	}

	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, peer.VpnEndpointID).Error; err != nil {
		h.log.Error("get endpoint for remove", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	pubKey, err := wgtypes.ParseKey(peer.PublicKey)
	if err != nil {
		h.log.Error("parse public key for remove", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	if err := h.registry.Get(endpoint.ID).RemovePeer(pubKey, traceID); err != nil {
		h.log.Error("remove peer from wg", zap.Error(err), zap.String("trace_id", traceID))
	}

	if err := h.db.Delete(&peer).Error; err != nil {
		h.log.Error("delete peer", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	c.Status(http.StatusNoContent)
}

func (h *PeerHandler) RotateKeys(c *gin.Context) {
	traceID := middleware.GetTraceID(c)
	userID, _ := middleware.GetUserID(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	var old models.VpnPeer
	if err := h.db.First(&old, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get peer for rotate", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	if old.UserID != userID {
		c.JSON(http.StatusForbidden, gin.H{"error": "forbidden"})
		return
	}

	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, old.VpnEndpointID).Error; err != nil {
		h.log.Error("get endpoint for rotate", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	if !h.registry.IsConnected(endpoint.ID) {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "agent not connected for this endpoint"})
		return
	}

	privateKey, err := wgtypes.GenerateKey()
	if err != nil {
		h.log.Error("generate private key for rotate", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	newPubKey := privateKey.PublicKey()

	presharedKey, err := wgtypes.GenerateKey()
	if err != nil {
		h.log.Error("generate preshared key for rotate", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	oldPubKey, err := wgtypes.ParseKey(old.PublicKey)
	if err != nil {
		h.log.Error("parse old public key for rotate", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	// Add the new peer to WireGuard before touching the DB.
	if err := h.registry.Get(endpoint.ID).AddPeer(newPubKey, presharedKey, old.VpnIP, traceID); err != nil {
		h.log.Error("add new peer to wg for rotate", zap.Error(err), zap.String("trace_id", traceID))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to add peer"})
		return
	}

	var newPeer models.VpnPeer
	txErr := h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Delete(&old).Error; err != nil {
			return err
		}
		newPeer = models.VpnPeer{
			UserID:        userID,
			VpnEndpointID: endpoint.ID,
			Name:          old.Name,
			VpnIP:         old.VpnIP,
			PublicKey:     newPubKey.String(),
			PresharedKey:  presharedKey.String(),
			Status:        "active",
		}
		return tx.Create(&newPeer).Error
	})
	if txErr != nil {
		h.log.Error("rotate keys transaction", zap.Error(txErr), zap.String("trace_id", traceID))
		// Roll back the WireGuard state: remove new key, reinstate old key.
		_ = h.registry.Get(endpoint.ID).RemovePeer(newPubKey, traceID)
		_ = h.registry.Get(endpoint.ID).AddPeer(oldPubKey, presharedKey, old.VpnIP, traceID)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	// Remove the old WireGuard peer now that the DB is consistent.
	if err := h.registry.Get(endpoint.ID).RemovePeer(oldPubKey, traceID); err != nil {
		h.log.Error("remove old peer from wg after rotate", zap.Error(err), zap.String("trace_id", traceID))
	}

	config := buildWGConfig(newPeer.VpnIP, privateKey.String(), endpoint.ServerPublicKey, presharedKey.String(), endpoint.PublicIP, endpoint.Port)

	c.JSON(http.StatusOK, dto.PortalCreatePeerResponse{
		PeerResponse: portalPeerToResponse(newPeer),
		PrivateKey:   privateKey.String(),
		Config:       config,
	})
}

// buildWGConfig returns a WireGuard client config. Pass an empty privateKey to
// emit a placeholder comment instead (used when the key is no longer available).
func buildWGConfig(vpnIP, privateKey, serverPubKey, presharedKey, publicIP string, port int) string {
	privKeyLine := "PrivateKey = " + privateKey
	if privateKey == "" {
		privKeyLine = "# PrivateKey — not stored; substitute your private key here"
	}
	return fmt.Sprintf(
		"[Interface]\nAddress = %s\n%s\nDNS = 10.0.0.1\n\n[Peer]\nPublicKey = %s\nPresharedKey = %s\nEndpoint = %s:%d\nAllowedIPs = 0.0.0.0/0\n",
		vpnIP, privKeyLine, serverPubKey, presharedKey, publicIP, port,
	)
}

func portalPeerToResponse(p models.VpnPeer) dto.PeerResponse {
	isOnline := p.Status == "active"
	lastHandshake := "22s ago"
	rx := "2.41 GB"
	tx := "0.46 GB"
	if !isOnline {
		lastHandshake = "3h 14m ago"
		rx = "310 MB"
		tx = "88 MB"
	}
	return dto.PeerResponse{
		ID:                p.ID,
		UserID:            p.UserID,
		VpnEndpointID:     p.VpnEndpointID,
		Name:              p.Name,
		VpnIP:             p.VpnIP,
		PublicKey:         p.PublicKey,
		PresharedKey:      p.PresharedKey,
		Status:            p.Status,
		CreatedAt:         p.CreatedAt.Format(time.RFC3339),
		IsOnline:          isOnline,
		LastHandshakeText: lastHandshake,
		RxBytesText:       rx,
		TxBytesText:       tx,
	}
}
