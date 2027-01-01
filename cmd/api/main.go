package main

import (
	"net"
	"os"
	"strings"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/credentials/insecure"

	agentv1 "mkguard/gen/go/mkguard/v1"
	"mkguard/internal/agentregistry"
	dbpkg "mkguard/internal/db"
	"mkguard/internal/grpchandler"
	"mkguard/internal/peerresolver"
	adminhandler "mkguard/internal/handler/admin"
	portalhandler "mkguard/internal/handler/portal"
	"mkguard/internal/logger"
	"mkguard/internal/middleware"
	"mkguard/internal/models"
	"mkguard/internal/peermanager"
	"mkguard/internal/tlsconfig"
)

func main() {
	log := logger.Must(logger.Config{
		Level:   os.Getenv("LOG_LEVEL"),
		Dev:     os.Getenv("APP_ENV") != "production",
		Service: "api",
		LogFile: os.Getenv("LOG_FILE"),
	})
	defer log.Sync()
	zap.ReplaceGlobals(log)

	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Fatal("DATABASE_URL is required")
	}
	clickhouseURL := os.Getenv("CLICKHOUSE_URL")
	if clickhouseURL == "" {
		log.Fatal("CLICKHOUSE_URL is required")
	}
	supabaseURL := os.Getenv("SUPABASE_URL")
	if supabaseURL == "" {
		log.Fatal("SUPABASE_URL is required")
	}

	jwks, err := keyfunc.NewDefault([]string{supabaseURL + "/auth/v1/.well-known/jwks.json"})
	if err != nil {
		log.Fatal("failed to fetch JWKS", zap.Error(err))
	}

	db, err := dbpkg.Open(databaseURL)
	if err != nil {
		log.Fatal("failed to open DB", zap.Error(err))
	}
	chConn, err := dbpkg.OpenClickHouse(clickhouseURL)
	if err != nil {
		log.Fatal("failed to open ClickHouse", zap.Error(err))
	}
	defer chConn.Close()
	if err := db.AutoMigrate(&models.Profile{}, &models.VpnEndpoint{}, &models.VpnPeer{}); err != nil {
		log.Fatal("auto-migrate failed", zap.Error(err))
	}

	resolver := peerresolver.New(db)
	registry := agentregistry.New()

	mockAgent := os.Getenv("MOCK_AGENT") == "true"
	var reg agentregistry.Registry
	if mockAgent {
		reg = &agentregistry.MockRegistry{PM: &peermanager.MockPeerManager{Log: log}}
		log.Warn("mock agent active — gRPC server disabled")
	} else {
		reg = registry
	}

	if !mockAgent {
		lis, err := net.Listen("tcp", ":50051")
		if err != nil {
			log.Fatal("failed to listen for gRPC", zap.Error(err))
		}
		var grpcCreds credentials.TransportCredentials
		if certFile := os.Getenv("GRPC_CERT_FILE"); certFile != "" {
			tlsCfg, err := tlsconfig.Server(certFile, os.Getenv("GRPC_KEY_FILE"), os.Getenv("GRPC_CA_FILE"))
			if err != nil {
				log.Fatal("failed to load gRPC TLS config", zap.Error(err))
			}
			grpcCreds = credentials.NewTLS(tlsCfg)
			log.Info("gRPC mTLS enabled")
		} else {
			grpcCreds = insecure.NewCredentials()
			log.Warn("gRPC running without TLS — set GRPC_CERT_FILE/GRPC_KEY_FILE/GRPC_CA_FILE for mTLS")
		}
		grpcServer := grpc.NewServer(grpc.Creds(grpcCreds))
		agentv1.RegisterAgentServiceServer(grpcServer, &grpchandler.AgentHandler{
			Registry: registry,
			Log:      log,
			CH:       chConn,
			Resolver: resolver,
			DB:       db,
		})

		go func() {
			log.Info("gRPC server listening", zap.String("addr", ":50051"))
			if err := grpcServer.Serve(lis); err != nil {
				log.Error("gRPC server failed", zap.Error(err))
			}
		}()
	}

	endpointHandler := adminhandler.NewEndpointHandler(db, log)
	peerHandler := adminhandler.NewPeerHandler(db, log, reg)
	profileHandler := adminhandler.NewProfileHandler(db, log)
	portalPeerHandler := portalhandler.NewPeerHandler(db, log, reg)
	portalProfileHandler := portalhandler.NewProfileHandler(db, log)
	portalEndpointHandler := portalhandler.NewEndpointHandler(db, log)
	portalSessionHandler := portalhandler.NewSessionHandler()
	portalAnalyticsHandler := portalhandler.NewAnalyticsHandler(db, chConn, log)

	r := gin.New()
	defaultOrigins := []string{"http://localhost:5173", "http://localhost:5174"}
	allowOrigins := defaultOrigins
	if extra := os.Getenv("CORS_ORIGINS"); extra != "" {
		allowOrigins = append(allowOrigins, strings.Split(extra, ",")...)
	}

	r.Use(cors.New(cors.Config{
		AllowOrigins:     allowOrigins,
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Authorization", "Content-Type"},
		AllowCredentials: true,
	}))
	r.Use(middleware.Logger(log), gin.Recovery())

	authed := r.Group("/", middleware.Auth(jwks.Keyfunc))
	{
		admin := authed.Group("/admin", middleware.Admin(db))
		{
			admin.GET("/endpoints", endpointHandler.List)
			admin.POST("/endpoints", endpointHandler.Create)
			admin.GET("/endpoints/:id", endpointHandler.Get)
			admin.PUT("/endpoints/:id", endpointHandler.Update)
			admin.DELETE("/endpoints/:id", endpointHandler.Delete)

			admin.GET("/peers", peerHandler.List)
			admin.DELETE("/peers/:id", peerHandler.Delete)
			admin.PATCH("/peers/:id/status", peerHandler.PatchStatus)
			admin.POST("/endpoints/:id/reconcile", peerHandler.Reconcile)

			admin.GET("/profiles", profileHandler.List)
			admin.GET("/profiles/:id", profileHandler.Get)
			admin.PATCH("/profiles/:id", profileHandler.Patch)
		}

		portal := authed.Group("/portal")
		{
			portal.POST("/profile/sync", portalProfileHandler.Sync)
			portal.GET("/endpoints", portalEndpointHandler.List)
			portal.GET("/peers", portalPeerHandler.List)
			portal.POST("/peers", portalPeerHandler.Create)
			portal.DELETE("/peers/:id", portalPeerHandler.Remove)
			portal.POST("/peers/:id/rotate", portalPeerHandler.RotateKeys)
			portal.GET("/peers/:id/config", portalPeerHandler.GetConfig)
			portal.GET("/sessions", portalSessionHandler.List)

			portal.GET("/analytics/sessions", portalAnalyticsHandler.Sessions)
			portal.GET("/analytics/usage/monthly", portalAnalyticsHandler.MonthlyUsage)
			portal.GET("/analytics/usage/timeseries", portalAnalyticsHandler.Timeseries)
			portal.GET("/analytics/usage/devices", portalAnalyticsHandler.DeviceUsage)
			portal.GET("/analytics/devices/status", portalAnalyticsHandler.DeviceStatus)
		}
	}

	log.Info("HTTP server listening", zap.String("addr", ":8080"))
	if err := r.Run(":8080"); err != nil {
		log.Fatal("HTTP server failed", zap.Error(err))
	}
}
