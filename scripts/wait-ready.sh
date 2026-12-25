#!/usr/bin/env bash
# Waits until something answers:  scripts/wait-ready.sh <url | port> [seconds, default 60]
url="${1:?usage: wait-ready.sh <url | port> [seconds]}"; [[ "$url" =~ ^[0-9]+$ ]] && url="http://127.0.0.1:$url/"
end=$((SECONDS + ${2:-60}))
until curl -s -o /dev/null --max-time 2 "$url"; do
  [ $SECONDS -lt $end ] || { echo "NOT READY: $url" >&2; exit 1; }
  sleep 0.3
done
echo "READY: $url"
