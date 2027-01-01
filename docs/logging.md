# Logging

The project uses [go.uber.org/zap](https://github.com/uber-go/zap) via a thin wrapper in `internal/logger`.

## Logger config

```go
log := logger.Must(logger.Config{
    Level:   os.Getenv("LOG_LEVEL"), // "debug" | "info" | "warn" | "error" — default: "info"
    Dev:     os.Getenv("APP_ENV") != "production", // pretty console vs JSON
    Service: "my-service",           // stamped on every log entry
    LogFile: os.Getenv("LOG_FILE"),  // optional file path; logs go to both stdout and file
})
defer log.Sync()
zap.ReplaceGlobals(log) // enables zap.L() / zap.S() as a fallback anywhere
```

`Must` panics on misconfiguration — appropriate for process startup.
Use `New` instead if you need to handle the error explicitly.

## Logging calls

```go
log.Info("server started", zap.String("addr", ":8080"))
log.Error("query failed", zap.Error(err), zap.String("query", q))
log.Debug("event received", zap.Int64("rx_bytes", rx), zap.Int64("tx_bytes", tx))
```

For a more ergonomic API at the cost of slight overhead, use the sugared logger:

```go
s := log.Sugar()
s.Infow("peer connected", "peer", pubKey, "ip", addr)
```

## Output modes

| `APP_ENV`      | Format          | Stack traces | Caller info |
|----------------|-----------------|--------------|-------------|
| anything else  | Console (colour)| Warn+        | Yes         |
| `production`   | JSON            | Error+       | Yes         |

## Gin middleware

The API uses a custom request-logging middleware (`internal/middleware.Logger`) instead of `gin.Default()`:

```go
r := gin.New()
r.Use(middleware.Logger(log), gin.Recovery())
```

Each request logs: `method`, `path`, `status`, `latency`, `ip`.

## Using in a DE pipeline worker

`internal/logger` has no Gin dependency — import it directly in any Go binary:

```go
import "mkguard/internal/logger"

log := logger.Must(logger.Config{
    Level:   os.Getenv("LOG_LEVEL"),
    Dev:     os.Getenv("APP_ENV") != "production",
    Service: "clickhouse-loader", // or "kafka-consumer", "dbt-runner", etc.
})
defer log.Sync()
```

Structured fields are consistent across all pipeline stages, making it easy to
correlate logs in a centralised store (Loki, ClickHouse, Datadog, etc.).
