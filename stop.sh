#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$ROOT_DIR/.studio.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "Server không chạy (không tìm thấy file $PID_FILE)."
  exit 0
fi

PID="$(cat "$PID_FILE")"
if [[ -z "$PID" ]]; then
  rm -f "$PID_FILE"
  echo "PID rỗng, đã xóa file PID."
  exit 0
fi

if kill -0 "$PID" 2>/dev/null; then
  kill "$PID"
  for _ in {1..20}; do
    if ! kill -0 "$PID" 2>/dev/null; then
      break
    fi
    sleep 0.1
  done
  if kill -0 "$PID" 2>/dev/null; then
    kill -9 "$PID"
  fi
  echo "Đã dừng 2D Asset Studio (PID: $PID)."
else
  echo "Tiến trình (PID: $PID) đã dừng từ trước."
fi

rm -f "$PID_FILE"
