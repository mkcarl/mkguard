package admin

import (
	"errors"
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
	"mkguard/internal/peermanager"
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
	var peers []models.VpnPeer
	if err := h.db.Find(&peers).Error; err != nil {
		h.log.Error("list peers", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	resp := make([]dto.PeerResponse, len(peers))
	for i, p := range peers {
		resp[i] = adminPeerToResponse(p)
	}
	c.JSON(http.StatusOK, resp)
}

func (h *PeerHandler) Create(c *gin.Context) {
	traceID := middleware.GetTraceID(c)
	var req dto.CreatePeerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, req.VpnEndpointID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "vpn_endpoint_id not found"})
		} else {
			h.log.Error("check endpoint", zap.Error(err))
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
		h.log.Error("assign IP", zap.Error(err))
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
		UserID:        req.UserID,
		VpnEndpointID: req.VpnEndpointID,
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

	c.JSON(http.StatusCreated, dto.CreatePeerResponse{
		PeerResponse: adminPeerToResponse(peer),
		PrivateKey:   privateKey.String(),
	})
}

func (h *PeerHandler) Delete(c *gin.Context) {
	traceID := middleware.GetTraceID(c)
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
			h.log.Error("get peer for delete", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}

	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, peer.VpnEndpointID).Error; err != nil {
		h.log.Error("get endpoint for delete", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	pubKey, err := wgtypes.ParseKey(peer.PublicKey)
	if err != nil {
		h.log.Error("parse public key", zap.Error(err))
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

func (h *PeerHandler) PatchStatus(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	var req dto.PatchPeerStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	var peer models.VpnPeer
	if err := h.db.First(&peer, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get peer for patch", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	peer.Status = req.Status
	if err := h.db.Save(&peer).Error; err != nil {
		h.log.Error("patch peer status", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, adminPeerToResponse(peer))
}

func (h *PeerHandler) Reconcile(c *gin.Context) {
	traceID := middleware.GetTraceID(c)
	endpointID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	if !h.registry.IsConnected(endpointID) {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "agent not connected for this endpoint"})
		return
	}

	var dbPeers []models.VpnPeer
	if err := h.db.WithContext(c.Request.Context()).Where("vpn_endpoint_id = ?", endpointID).Find(&dbPeers).Error; err != nil {
		h.log.Error("reconcile: query peers", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	desired := make([]peermanager.DesiredPeer, 0, len(dbPeers))
	for _, p := range dbPeers {
		pubKey, err := wgtypes.ParseKey(p.PublicKey)
		if err != nil {
			h.log.Error("reconcile: invalid public key", zap.Int64("peer_id", p.ID), zap.Error(err))
			continue
		}
		presharedKey, err := wgtypes.ParseKey(p.PresharedKey)
		if err != nil {
			h.log.Error("reconcile: invalid preshared key", zap.Int64("peer_id", p.ID), zap.Error(err))
			continue
		}
		desired = append(desired, peermanager.DesiredPeer{
			PublicKey:    pubKey,
			PresharedKey: presharedKey,
			VpnIP:        p.VpnIP,
		})
	}

	if err := h.registry.Get(endpointID).Reconcile(desired, traceID); err != nil {
		h.log.Error("reconcile: command failed", zap.Int64("endpoint_id", endpointID), zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"reconciled": len(desired)})
}

func adminPeerToResponse(p models.VpnPeer) dto.PeerResponse {
	return dto.PeerResponse{
		ID:            p.ID,
		UserID:        p.UserID,
		VpnEndpointID: p.VpnEndpointID,
		Name:          p.Name,
		VpnIP:         p.VpnIP,
		PublicKey:     p.PublicKey,
		PresharedKey:  p.PresharedKey,
		Status:        p.Status,
		CreatedAt:     p.CreatedAt.Format(time.RFC3339),
	}
}
