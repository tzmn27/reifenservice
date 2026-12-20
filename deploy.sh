#!/usr/bin/env bash
# Überträgt den aktuellen Stand auf den Homeserver und startet den Container neu.
# Aufruf (Git Bash): ./deploy.sh            Ziel ändern: SERVER=user@host ./deploy.sh
# .env und data/ auf dem Server bleiben unverändert.
set -euo pipefail
SERVER="${SERVER:-thomas@192.168.178.146}"
DIR="${DIR:-reifenservice}"
cd "$(dirname "$0")"

echo "→ Übertrage Dateien nach $SERVER:~/$DIR"
git ls-files -co --exclude-standard | grep -vE '^(dev/|\.claude/)' | tar -cf - -T - \
  | ssh "$SERVER" "mkdir -p ~/$DIR/data && tar -xf - -C ~/$DIR"

echo "→ Baue und starte Container"
ssh "$SERVER" "cd ~/$DIR && docker compose up -d --build && sleep 5 && docker compose ps --format '{{.Name}}: {{.Status}}'"
echo "✓ Fertig: http://${SERVER#*@}:5173"
