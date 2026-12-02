#!/bin/bash
# setup_service.sh
# Installs and enables the brewpi.service systemd unit.

set -e

SERVICE_FILE="scripts/brewpi.service"
TARGET_DIR="/etc/systemd/system"
TARGET_FILE="$TARGET_DIR/brewpi.service"

if [ "$EUID" -ne 0 ]; then
  echo "Please run this script as root (sudo)."
  exit 1
fi

if [ ! -f "$SERVICE_FILE" ]; then
  echo "Error: $SERVICE_FILE not found. Make sure you are running this from the repository root."
  exit 1
fi

echo "Generating a secure SECRET_KEY..."
SECRET_KEY=$(python3 -c "import os; print(os.urandom(32).hex())")

echo "Copying service file to $TARGET_DIR..."
cp "$SERVICE_FILE" "$TARGET_FILE"

echo "Injecting SECRET_KEY into service file..."
sed -i "s/SECRET_KEY=REPLACEME/SECRET_KEY=$SECRET_KEY/g" "$TARGET_FILE"

echo "Setting permissions..."
chmod 644 "$TARGET_FILE"

echo "Reloading systemd daemon..."
systemctl daemon-reload

echo "Enabling brewpi.service to start on boot..."
systemctl enable brewpi.service

echo "Starting brewpi.service..."
systemctl start brewpi.service

echo "Installation complete!"
echo "You can check the status with: sudo systemctl status brewpi.service"
