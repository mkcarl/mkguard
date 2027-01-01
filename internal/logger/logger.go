package logger

import (
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

// Config controls logger behaviour.
// Intended to be populated from environment variables or flags in main().
type Config struct {
	// Level is the minimum log level: "debug", "info", "warn", "error".
	// Defaults to "info" when empty or invalid.
	Level string

	// Dev enables human-readable console output (colour, stack traces on Warn+).
	// Set false for JSON output in production or pipeline workers.
	Dev bool

	// Service is attached as a "service" field on every log entry.
	// Useful when shipping logs to a centralised store (e.g. ClickHouse, Loki).
	Service string

	// LogFile, when set, writes logs to this file path in addition to stdout.
	LogFile string
}

// New constructs a *zap.Logger from cfg.
// Call zap.ReplaceGlobals(log) in main() if you want package-level zap.L() / zap.S().
func New(cfg Config) (*zap.Logger, error) {
	level, err := zapcore.ParseLevel(cfg.Level)
	if err != nil {
		level = zapcore.InfoLevel
	}

	var base zap.Config
	if cfg.Dev {
		base = zap.NewDevelopmentConfig()
	} else {
		base = zap.NewProductionConfig()
	}
	base.Level = zap.NewAtomicLevelAt(level)
	if cfg.LogFile != "" {
		base.OutputPaths = append(base.OutputPaths, cfg.LogFile)
		base.ErrorOutputPaths = append(base.ErrorOutputPaths, cfg.LogFile)
	}

	log, err := base.Build()
	if err != nil {
		return nil, err
	}

	if cfg.Service != "" {
		log = log.With(zap.String("service", cfg.Service))
	}

	return log, nil
}

// Must is a convenience wrapper for main(): panics on error.
func Must(cfg Config) *zap.Logger {
	log, err := New(cfg)
	if err != nil {
		panic("logger: failed to build: " + err.Error())
	}
	return log
}
