package admin

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"mkguard/internal/dto"
	"mkguard/internal/models"
)

type EndpointHandler struct {
	db  *gorm.DB
	log *zap.Logger
}

func NewEndpointHandler(db *gorm.DB, log *zap.Logger) *EndpointHandler {
	return &EndpointHandler{db: db, log: log}
}

func (h *EndpointHandler) List(c *gin.Context) {
	var endpoints []models.VpnEndpoint
	if err := h.db.Find(&endpoints).Error; err != nil {
		h.log.Error("list endpoints", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	resp := make([]dto.EndpointResponse, len(endpoints))
	for i, e := range endpoints {
		resp[i] = endpointToResponse(e)
	}
	c.JSON(http.StatusOK, resp)
}

func (h *EndpointHandler) Create(c *gin.Context) {
	var req dto.CreateEndpointRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	e := models.VpnEndpoint{
		Name:            req.Name,
		Country:         req.Country,
		PublicIP:        req.PublicIP,
		Port:            req.Port,
		ServerPublicKey: req.ServerPublicKey,
		Subnet:          req.Subnet,
		Tags:            req.Tags,
		Description:     req.Description,
	}
	if err := h.db.Create(&e).Error; err != nil {
		h.log.Error("create endpoint", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusCreated, endpointToResponse(e))
}

func (h *EndpointHandler) Get(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	var e models.VpnEndpoint
	if err := h.db.First(&e, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get endpoint", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	c.JSON(http.StatusOK, endpointToResponse(e))
}

func (h *EndpointHandler) Update(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	var req dto.UpdateEndpointRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	var e models.VpnEndpoint
	if err := h.db.First(&e, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get endpoint for update", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	if req.Name != "" {
		e.Name = req.Name
	}
	if req.Country != "" {
		e.Country = req.Country
	}
	if req.PublicIP != "" {
		e.PublicIP = req.PublicIP
	}
	if req.Port != 0 {
		e.Port = req.Port
	}
	if req.ServerPublicKey != "" {
		e.ServerPublicKey = req.ServerPublicKey
	}
	if req.Subnet != "" {
		e.Subnet = req.Subnet
	}
	if req.Tags != nil {
		e.Tags = req.Tags
	}
	if req.Description != "" {
		e.Description = req.Description
	}
	if err := h.db.Save(&e).Error; err != nil {
		h.log.Error("update endpoint", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, endpointToResponse(e))
}

func (h *EndpointHandler) Delete(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	var endpoint models.VpnEndpoint
	if err := h.db.First(&endpoint, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get endpoint for delete", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	if err := h.db.Delete(&endpoint).Error; err != nil {
		h.log.Error("delete endpoint", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.Status(http.StatusNoContent)
}

func endpointToResponse(e models.VpnEndpoint) dto.EndpointResponse {
	tags := e.Tags
	if tags == nil {
		tags = []string{}
	}
	return dto.EndpointResponse{
		ID:              e.ID,
		Name:            e.Name,
		Country:         e.Country,
		PublicIP:        e.PublicIP,
		Port:            e.Port,
		ServerPublicKey: e.ServerPublicKey,
		Subnet:          e.Subnet,
		Tags:            tags,
		Description:     e.Description,
		CreatedAt:       e.CreatedAt.Format(time.RFC3339),
	}
}
