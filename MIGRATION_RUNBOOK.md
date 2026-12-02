# PicoBrew Pi Migration Runbook

## Overview
Migrate from Raspbian 10 (Buster) + Python 3.7 to Raspberry Pi OS 64-bit (Bookworm) + Python 3.11

**Time required**: ~2-3 hours (mostly waiting for downloads/flashes)
**Risk level**: Low — parallel SD cards, production system untouched until validated
**Hardware**: Raspberry Pi 3 Model B Rev 1.2 (64-bit capable)

---

## Phase 1: Setup New SD Card (on your Mac/PC)

### 1.1 Download Raspberry Pi Imager
- Download from: https://www.raspberrypi.com/software/
- Install on your Mac/PC

### 1.2 Flash OS to Spare SD Card

1. Insert spare SD card (16GB+)
2. Open Raspberry Pi Imager
3. Click **Choose Device** → select **Raspberry Pi 3**
4. Click **Choose OS** → select **Raspberry Pi OS (64-bit)** (Debian 12 Bookworm)
5. Click **Choose Storage** → select your SD card
6. Click the **gear icon** (⚙️) for advanced options:

   | Setting | Value |
   |---------|-------|
   | Set hostname | `brewpi2` |
   | Enable SSH | ✅ Yes |
   | Set password | `brewpi` (or your choice) |
   | Configure WiFi | Add your WiFi SSID + password |
   | Set WiFi country | Your country code (e.g., `US`) |
   | Locale settings | Set timezone, keyboard layout |

7. Click **Save**
8. Click **Write**
9. Wait ~10-15 minutes for flash + verify

### 1.3 First Boot
1. Remove SD card, insert into Pi
2. Power on Pi (leave running headless)
3. Wait ~2 minutes for first boot
4. Find Pi on your network:
   ```bash
   ping brewpi2.local
   # or
   nmap -sn 192.168.1.0/24 | grep -i brewpi
   ```

---

## Phase 2: Initial Setup (via SSH)

SSH into your new Pi:
```bash
ssh brewpi2 -l pi
# Password: (whatever you set in step 1.2)
```

### 2.1 Run First-Time Setup
```bash
sudo raspi-config
```

Navigate and set:

| Setting | Location | Value |
|---------|----------|-------|
| Change password | System Options → Password | (your choice) |
| Hostname | System Options → Hostname | `brewpi2` |
| Network at boot | System Options → Network | Wait for network |
| Boot / Login | Boot Options → Desktop/CLI | CLI (headless) |
| SSH | Interface Options → SSH | Enable |
| WiFi | Localisation Options → WLAN Country | Your country |

**Reboot**: `sudo reboot`

### 2.2 Verify Network and Updates
```bash
ssh brewpi2 -l pi
hostname -I          # Check IP address
sudo apt update
sudo apt upgrade -y   # May take 10+ minutes
```

### 2.3 Install Required System Packages
```bash
sudo apt install -y python3-pip python3-venv git libbluetooth-dev bluetooth
```

### 2.4 Enable Bluetooth
```bash
sudo systemctl enable bluetooth
sudo systemctl start bluetooth
sudo rfkill unblock bluetooth
```

---

## Phase 3: Install PicoBrew-Pico

### 3.1 Clone Repository
```bash
cd ~
git clone https://github.com/your-username/picobrew_pico.git
# Or if you've already cloned locally, copy the repo:
# scp -r ~/path/to/picobrew_pico pi@brewpi2:~/picobrew_pico
```

### 3.2 Create Virtual Environment (Recommended)
```bash
cd ~/picobrew_pico
python3 -m venv venv
source venv/bin/activate
```

### 3.3 Install Dependencies
```bash
cd ~/picobrew_pico
pip install --upgrade pip
pip install -r requirements.txt
```

### 3.4 Test the App
```bash
cd ~/picobrew_pico
python3 server.py
# Press Ctrl+C to stop after verifying it starts
```

Expected output:
```
INFO:werkzeug:WARNING: This is a development server...
* Running on http://0.0.0.0:80/
```

---

## Phase 4: Configure Auto-Start on Boot

### 4.1 Create Systemd Service File
```bash
sudo nano /etc/systemd/system/brewpi.service
```

Paste this content (adjust paths as needed):
```ini
[Unit]
Description=PicoBrew Server
After=network.target bluetooth.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/picobrew_pico
ExecStart=/home/pi/picobrew_pico/venv/bin/python /home/pi/picobrew_pico/server.py
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
```

### 4.2 Enable and Start Service
```bash
sudo systemctl daemon-reload
sudo systemctl enable brewpi.service
sudo systemctl start brewpi.service
```

### 4.3 Verify Service Status
```bash
sudo systemctl status brewpi.service
```

If running, you'll see: `Active: active (running)`

### 4.4 View Logs
```bash
sudo journalctl -u brewpi.service -f
```

---

## Phase 5: Restore Configuration

### 5.1 Copy config.yaml
If you backed up your config:
```bash
# From your Mac/PC:
scp ~/path/to/config.yaml pi@brewpi2:/home/pi/picobrew_pico/
# Or from the old Pi:
scp pi@brewpi:/home/pi/picobrew_pico/config.yaml pi@brewpi2:/home/pi/picobrew_pico/
```

### 5.2 Restore Recipes (if needed)
```bash
# Copy recipes from old system
scp -r pi@brewpi:/home/pi/picobrew_pico/app/recipes/ pi@brewpi2:/home/pi/picobrew_pico/app/
```

### 5.3 Restart to Apply Config
```bash
sudo systemctl restart brewpi.service
```

---

## Phase 6: Smoke Tests

### 6.1 Web UI
- Visit: `http://brewpi2/` (or IP address)
- Should see PicoBrew interface

### 6.2 API Endpoint
```bash
curl http://localhost/api/active_sessions
# Should return JSON with active sessions
```

### 6.3 Bluetooth / Tilt / iSpindel
```bash
# Test bleak can find Bluetooth adapter
python3 -c "import bleak; print('bleak OK')"

# Test Bluetooth scanning
hcitool scan

# If you have a Tilt nearby, test with:
cd ~/picobrew_pico
python3 -c "from app.main.tilt import find_tilt; print(find_tilt())"
```

### 6.4 Check Logs for Errors
```bash
sudo journalctl -u brewpi.service --no-pager -n 50
```

---

## Phase 7: Finalize Migration

### 7.1 Compare Old vs New
- [ ] Web UI works?
- [ ] API calls work?
- [ ] Tilt/iSpindel connecting?
- [ ] Auto-start on boot working?
- [ ] No errors in logs?

### 7.2 Swap SD Cards (when ready)
1. Power off Pi: `sudo shutdown -h now`
2. Remove old SD card (label it "old" or "backup")
3. Insert new SD card with Bookworm
4. Power on
5. Pi should boot and auto-start brewpi service

### 7.3 Old Card Backup
- Keep old SD card as backup for 30 days
- After 30 days, it's safe to reformat and reuse

---

## Rollback Plan (If Something Goes Wrong)

1. Power off Pi
2. Put old SD card back in
3. Power on — back to production
4. Investigate issue on new card

---

## Quick Reference Commands

```bash
# Restart service
sudo systemctl restart brewpi.service

# View logs (live)
sudo journalctl -u brewpi.service -f

# Check if running
sudo systemctl status brewpi.service

# View recent logs
sudo journalctl -u brewpi.service --no-pager -n 50

# View startup errors only
sudo journalctl -u brewpi.service -p err

# SSH into new Pi
ssh brewpi2 -l pi

# Stop service and run manually for debugging
sudo systemctl stop brewpi && cd ~/picobrew_pico && python3 server.py
```

---

## Troubleshooting

### "Address already in use" when starting
Another process is using port 80:
```bash
sudo lsof -i :80
sudo kill <PID>
```

### Bluetooth not working
```bash
sudo rfkill list
sudo rfkill unblock bluetooth
sudo systemctl status bluetooth
```

### Service fails on boot
```bash
sudo journalctl -u brewpi.service -p err
# Check paths in service file match actual installation
```