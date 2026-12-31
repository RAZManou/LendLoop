#!/usr/bin/env bash
# Scans the Git history and the tracked files (n8n workflow exports included)
# for secrets. Used by `npm run scan:secrets` and by CI, so both run the same
# gitleaks version. Needs no credentials.
set -euo pipefail

VERSION="8.30.1"
SHA256="551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb" # linux_x64 tarball

cd "$(dirname "$0")/.."

if command -v gitleaks >/dev/null 2>&1 && [ "$(gitleaks version)" = "$VERSION" ]; then
  GITLEAKS="gitleaks"
else
  if [ "$(uname -s)-$(uname -m)" != "Linux-x86_64" ]; then
    echo "Install gitleaks $VERSION (https://github.com/gitleaks/gitleaks/releases) and re-run." >&2
    exit 2
  fi
  CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/lendloop/gitleaks-$VERSION"
  GITLEAKS="$CACHE/gitleaks"
  if [ ! -x "$GITLEAKS" ]; then
    mkdir -p "$CACHE"
    tarball="$CACHE/gitleaks.tar.gz"
    curl -sSfL -o "$tarball" "https://github.com/gitleaks/gitleaks/releases/download/v$VERSION/gitleaks_${VERSION}_linux_x64.tar.gz"
    echo "$SHA256  $tarball" | sha256sum -c - >/dev/null
    tar -xzf "$tarball" -C "$CACHE" gitleaks
    rm "$tarball"
  fi
fi

# --redact: a finding must never print the secret into a public CI log.
"$GITLEAKS" git --no-banner --redact --config .gitleaks.toml .
