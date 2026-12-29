#!/bin/bash
# Installs Route Roulette on a Mac, step by step. Safe to run again: it updates, repairs, or adds an extra.
#   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/SFLondon2Cologne/route-roulette-installer/main/install.sh)"
# It fetches a copy of Node for itself, into a temporary folder that is deleted at the end.
# For testing, INSTALLER_DIR=<folder> uses the installer's files from there.
set -euo pipefail
NODE=v26.15.1
NODE_ARM64=61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515 # from nodejs.org/dist/v26.15.1/SHASUMS256.txt
NODE_X64=e03baed9ebdf74d98987bff133984d3546458ace517fe6669c6e995ff0c61a32
INSTALLER=https://codeload.github.com/SFLondon2Cologne/route-roulette-installer/tar.gz/refs/heads/main

stop() { printf '\nStopped: %s\n' "$1" >&2; exit 1; }
fetch() { curl -fsSL --proto '=https' --retry 3 --connect-timeout 20 --speed-limit 1000 --speed-time 60 -o "$2" "$1" || stop "a download failed. Check the internet connection, then paste the line again."; }

main() {
  [[ "$(uname)" == Darwin ]] || stop "This is for a Mac."
  [[ "$(id -u)" != 0 ]] || stop "Paste the line without sudo."
  [[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ]] || stop "Route Roulette needs macOS 14 or later."
  local chip checksum folder code=0
  case "$(uname -m)" in
    arm64) chip=arm64 checksum=$NODE_ARM64 ;;
    *) chip=x64 checksum=$NODE_X64 ;;
  esac

  temporary="$(mktemp -d "${TMPDIR:-/tmp}/route-roulette.XXXXXX")"
  trap 'rm -rf "$temporary"' EXIT
  trap 'exit 130' INT
  trap 'exit 129' HUP
  trap 'exit 143' TERM

  echo "Getting ready..."
  fetch "https://nodejs.org/dist/$NODE/node-$NODE-darwin-$chip.tar.gz" "$temporary/node.tgz"
  echo "$checksum  $temporary/node.tgz" | shasum -a 256 -c - >/dev/null 2>&1 || stop "a download did not arrive whole. Paste the line again."
  mkdir "$temporary/node"
  tar -xzf "$temporary/node.tgz" -C "$temporary/node" --strip-components 1
  folder="${INSTALLER_DIR:-}"
  if [[ -z "$folder" ]]; then
    folder="$temporary/installer"
    fetch "$INSTALLER" "$temporary/installer.tgz"
    mkdir "$folder"
    tar -xzf "$temporary/installer.tgz" -C "$folder" --strip-components 1
  fi
  "$temporary/node/bin/node" "$folder/src/main.ts" || code=$?
  exit "$code"
}

main "$@"
