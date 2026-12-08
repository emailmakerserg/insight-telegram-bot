#!/usr/bin/env bash
# Deploy to a VPS over SSH: pushes committed code from local git straight to the server repository.
# No remote Git host or credentials are needed on the server. Uncommitted changes are not deployed.
#
#   scripts/deploy-vds.sh root@<server-ip> [path-to-ssh-key]
#
# On the server: code lives in /opt/insight-telegram-bot (owned by user `bot`), systemd service `studio-bot` — see docs/DEPLOY_VDS.md
set -euo pipefail

HOST="${1:?Usage: scripts/deploy-vds.sh root@<server-ip> [path-to-ssh-key]}"
KEY="${2:-$HOME/.ssh/id_ed25519}"
REPO=/opt/insight-telegram-bot
SSH=(ssh -i "$KEY" -o BatchMode=yes)

echo "== Deploying $(git log --oneline -1)"
# Receive objects as user `bot` so the server repository stays owned by `bot`
GIT_SSH_COMMAND="${SSH[*]}" git push --receive-pack="sudo -u bot git-receive-pack" "ssh://$HOST$REPO" HEAD:refs/heads/deploy

"${SSH[@]}" "$HOST" "bash -s" <<REMOTE
set -euo pipefail
sudo -u bot -H bash -c 'cd $REPO && git merge --ff-only deploy && cd chatbot-web-studio && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent && npm prune --omit=dev --no-audit --no-fund --loglevel=error'
systemctl restart studio-bot
sleep 8
echo "== Service: \$(systemctl is-active studio-bot), commit: \$(sudo -u bot git -C $REPO log --oneline -1)"
journalctl -u studio-bot --no-pager -n 4 -o cat | sed -E 's/[0-9]{5,}:[A-Za-z0-9_-]{30,}/<token>/g'
REMOTE
