#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$ROOT_DIR/.studio.pid"
LOG_FILE="$ROOT_DIR/.studio.log"
HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-4173}"

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE")"
  if [[ -n "$OLD_PID" ]] && kill -0 "$OLD_PID" 2>/dev/null; then
    echo "Server đang chạy (PID: $OLD_PID) tại http://localhost:$PORT (bind $HOST:$PORT)"
    exit 0
  else
    rm -f "$PID_FILE"
  fi
fi

HOST="$HOST" PORT="$PORT" nohup node "$ROOT_DIR/studio/server.mjs" >"$LOG_FILE" 2>&1 &
SERVER_PID=$!
echo "$SERVER_PID" >"$PID_FILE"

sleep 0.5
if kill -0 "$SERVER_PID" 2>/dev/null; then
  echo "Đã khởi động 2D Asset Studio (PID: $SERVER_PID)"
  echo "Truy cập: http://localhost:$PORT (bind $HOST:$PORT)"
  echo "Log: $LOG_FILE"
else
  rm -f "$PID_FILE"
  echo "Khởi động thất bại. Xem log tại $LOG_FILE" >&2
  exit 1
fi
