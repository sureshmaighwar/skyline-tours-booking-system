#!/usr/bin/env bash
# One-time VPS setup: GitHub deploy key (read-only) so git pull works non-interactively.
# Run on the server as root: bash scripts/setup-vps-git-deploy-key.sh
#
# After this, GitHub Actions deploy user can run deploy-vps-production.sh without HTTPS password prompts.

set -euo pipefail

REPO="${REPO_ROOT:-/var/www/stayline/skyline_booking}"
STAYLINE_USER="${STAYLINE_USER:-stayline}"
GITHUB_REPO="${GITHUB_REPO:-git@github.com:sureshbarach2001/skyline-tours-booking-system.git}"
KEY="/home/${STAYLINE_USER}/.ssh/github_deploy"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash scripts/setup-vps-git-deploy-key.sh"
  exit 1
fi

if [ ! -d "$REPO/.git" ]; then
  echo "Not a git repo: $REPO"
  exit 1
fi

install -d -m 700 -o "$STAYLINE_USER" -g "$STAYLINE_USER" "/home/${STAYLINE_USER}/.ssh"

if [ ! -f "$KEY" ]; then
  sudo -u "$STAYLINE_USER" ssh-keygen -t ed25519 -f "$KEY" -N "" -C "vps-${STAYLINE_USER}-deploy"
  echo ""
  echo "=== Add this deploy key to GitHub ==="
  echo "Repo → Settings → Deploy keys → Add deploy key (read-only, no write access needed)"
  echo ""
  cat "${KEY}.pub"
  echo ""
  read -r -p "Press Enter after the deploy key is saved on GitHub..."
fi

touch "/home/${STAYLINE_USER}/.ssh/known_hosts"
chown "$STAYLINE_USER:$STAYLINE_USER" "/home/${STAYLINE_USER}/.ssh/known_hosts"
chmod 600 "/home/${STAYLINE_USER}/.ssh/known_hosts"
if ! grep -q '^github.com' "/home/${STAYLINE_USER}/.ssh/known_hosts" 2>/dev/null; then
  sudo -u "$STAYLINE_USER" ssh-keyscan github.com >> "/home/${STAYLINE_USER}/.ssh/known_hosts"
fi

sudo -u "$STAYLINE_USER" git -C "$REPO" config --global --add safe.directory "$REPO" 2>/dev/null || true
sudo -u "$STAYLINE_USER" git -C "$REPO" remote set-url origin "$GITHUB_REPO"

sudo -u "$STAYLINE_USER" env \
  GIT_TERMINAL_PROMPT=0 \
  GIT_SSH_COMMAND="ssh -i ${KEY} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new" \
  git -C "$REPO" fetch origin main

echo "OK: git fetch over SSH works for ${STAYLINE_USER}@${REPO}"
echo "Re-run GitHub Actions → Deploy Production"
