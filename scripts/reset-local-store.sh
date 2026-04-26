#!/usr/bin/env bash

set -euo pipefail

APP_DATA_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/demand-card-desktop"

TARGET_FILES=(
  "$APP_DATA_DIR/demands.enc"
  "$APP_DATA_DIR/settings.enc"
  "$APP_DATA_DIR/auth.enc"
)

echo "Resetting local encrypted store for demand-card-desktop..."
echo "Target directory: $APP_DATA_DIR"

for target in "${TARGET_FILES[@]}"; do
  if [[ -f "$target" ]]; then
    rm -f "$target"
    echo "Deleted: $target"
  else
    echo "Skipped (not found): $target"
  fi
done

echo "Done."
