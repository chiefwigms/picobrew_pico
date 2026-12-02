# PicoBrew Pico - System Upgrade Plan

## Overview

This document outlines the complete upgrade plan to modernize the PicoBrew Pico application stack from Raspbian 10 (Buster) / Python 3.7 to Raspberry Pi OS 64-bit (Bookworm) / Python 3.11.

**Current System**:
- Hardware: Raspberry Pi 3 Model B Rev 1.2
- OS: Raspbian 10 (Buster) - Debian 10, EOL
- Python: 3.7.3 - EOL since Jan 2020
- Dependencies: See `requirements.txt` (legacy versions)

**Target System**:
- Hardware: Raspberry Pi 3 Model B Rev 1.2 (unchanged)
- OS: Raspberry Pi OS 64-bit (Bookworm) - Debian 12
- Python: 3.11.x (system default)
- Dependencies: See `requirements.txt` (upgraded versions)

---

## Part 1: Code & Dependency Upgrades

### 1.1 Requirements.txt Upgrades

**Status: [x] DONE**

| Package | Old Version | New Version | Reason |
|---------|------------|-------------|--------|
| eventlet | 0.36.1 | 0.40.0 | Python 3.8+ compatibility, async fixes |
| Flask | 2.2.5 | 3.0.0 | Security updates, modern patterns |
| Flask-SocketIO | 5.3.6 | 5.4.1 | CORS improvements, stability |
| Flask-Cors | 4.0.0 | 5.0.0 | Flask 3.x compatibility |
| Werkzeug | 2.2.3 | 3.0.1 | Security fixes, performance |
| MarkupSafe | 2.1.5 | 3.0.1 | Security hardening |
| bleak | 0.20.2 | 0.22.0 | BlueZ/Bluetooth fixes |
| dnspython | 2.3.0 | 2.6.1 | Security, DNS improvements |
| webargs | 8.3.0 | 9.2.0 | Deprecated `use_args` removed, attrs-based |
| packaging | 21.3 | 24.0 | Security, version parsing |
| mock | 5.1.0 | REMOVED | stdlib since Python 3.3 |

### 1.2 Code Changes Required

#### Security Fixes (Critical)

1. [x] **SECRET_KEY** (`app/__init__.py`)
   ```python
   # BEFORE (hardcoded - CRITICAL)
   SECRET_KEY='bosco'

   # AFTER (environment variable)
   SECRET_KEY=os.environ.get('SECRET_KEY', os.urandom(32).hex())
   ```

2. [x] **CORS Configuration** (`app/__init__.py`)
   ```python
   # BEFORE (allows all origins)
   socketio.cors_allowed_origins = "*"

   # AFTER (restrict to known origins)
   socketio.cors_allowed_origins = "https://yourdomain.com"
   # Or use env var:
   socketio.cors_allowed_origins = os.environ.get('CORS_ORIGINS', '*')
   ```

3. [x] **Path Traversal Fix** (`routes_frontend.py:451-461`)
   ```python
   # Add path validation before os.remove()
   filepath = Path(base_path) / args['filename']
   filepath = filepath.resolve()
   if not str(filepath).startswith(str(Path(base_path).resolve())):
       raise ValueError("Invalid file path")
   os.remove(filepath)
   ```

#### File Handle Fixes (High)

4. [x] **File handle leak** (`session_parser.py:532`)
   - Files opened but never closed during session restoration
   - Need context managers or explicit close() in cleanup()

5. [x] **Encoding issue** (`routes_pico_api.py:303`)
   ```python
   # BEFORE
   with open(session_file, 'w') as f:

   # AFTER
   with open(session_file, 'w', encoding='utf-8') as f:
   ```

#### Import Fixes (Medium)

6. [x] **Circular import** (`model.py:136-137`)
   - Move `from .still_polling import new_still_session, FlaskThread` to top of file

7. [x] **HTTP timeout** (`model.py:118`)
   ```python
   # Add timeout to all requests.get() calls
   requests.get(still_data_uri, timeout=5)
   ```

### 1.3 Flask 3.x Compatibility

**Status: [x] DONE**

| Deprecated | Replacement | Location |
|------------|-------------|----------|
| `request.is_ajax()` | `request.headers.get('X-Requested-With')` or proper API detection | `routes_frontend.py:586-593` |
| `app.config.update()` | `app.config.from_mapping()` | `app/__init__.py:52-60` |

---

## Part 2: OS & Python Upgrades

### 2.1 Migration Strategy

**Why Raspberry Pi OS 64-bit (Bookworm)?**
- Official OS, best ARMv7/ARM64 hardware support
- Debian 12 base = Python 3.11 in apt
- Long support cycle (LTS until 2028)
- BlueZ 5.x for Bluetooth (better Tilt/iSpindel support)
- Modern glibc, openssl, etc.

**Why not Ubuntu?**
- Raspberry Pi OS has better Bluetooth/WiFi support out of the box
- More conservative updates = more stable for embedded use
- Official support from Raspberry Pi Ltd

### 2.2 SD Card Strategy

```
┌─────────────────────────────────────────────────────┐
│  Current Production        Spare SD Card           │
│  ┌─────────────────┐      ┌─────────────────┐      │
│  │ Raspbian 10     │      │ Pi OS 64-bit    │      │
│  │ Python 3.7      │ ───► │ Python 3.11     │      │
│  │ Old deps        │      │ New deps        │      │
│  │ (LABELED: OLD)  │      │ (LABELED: NEW)  │      │
│  └─────────────────┘      └─────────────────┘      │
│         ▲                        │                  │
│         │                        ▼                  │
│         │               ┌─────────────────┐         │
│         │               │ SMOKE TESTING   │         │
│         │               │ All features    │         │
│         │               │ validated?      │         │
│         └───────────────┤                 │         │
│                         └─────────────────┘         │
│                                  │                  │
│                                  ▼                  │
│                         ┌─────────────────┐         │
│                         │ PRODUCTION      │         │
│                         │ SWAP            │         │
│                         └─────────────────┘         │
└─────────────────────────────────────────────────────┘
```

### 2.3 Python 3.11 Benefits

- 10-60% faster than Python 3.7
- Native f-strings, structural pattern matching
- Better memory management
- Security updates (no EOL risk)
- `asyncio` improvements

---

## Part 3: Auto-Start Configuration

### 3.1 Systemd Service (Recommended)

**File**: `/etc/systemd/system/brewpi.service`

**Status: [x] DONE** - A setup script has been created to automate this process.

To install the service on your new SD card, run:
```bash
sudo ./scripts/setup_service.sh
```

*(For reference, the script uses the `scripts/brewpi.service` template):*

```ini
[Unit]
Description=PicoBrew Server
Documentation=https://github.com/your-username/picobrew_pico
After=network.target bluetooth.target network-online.target
Wants=network-online.target bluetooth.target

[Service]
Type=simple
User=pi
Group=pi
WorkingDirectory=/home/pi/picobrew_pico
Environment="PATH=/home/pi/picobrew_pico/venv/bin"
Environment="SECRET_KEY=<generate-random-key>"
ExecStart=/home/pi/picobrew_pico/venv/bin/python /home/pi/picobrew_pico/server.py
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

### 3.2 Service Management Commands

```bash
# Enable on boot
sudo systemctl enable brewpi.service

# Start now
sudo systemctl start brewpi.service

# Stop
sudo systemctl stop brewpi.service

# Restart
sudo systemctl restart brewpi.service

### 3.2 Troubleshooting Auto-Start

If the service fails to start, check the logs:
```bash
journalctl -u brewpi.service -n 50 -f
```

---

## Part 4: Web UI Parity & Modernization

This section documents the feature parity between the old Flask/Jinja2 templates and the new React-based Web UI.

### 4.1 Device Management
**Status: ✅ Parity Achieved**
- **Old UI**: `devices.html` handled adding PicoBrew, Zymatic, ZSeries, PicoFerm, PicoStill, iSpindel, and Tilt.
- **New UI**: `Devices.jsx` implements full device management. It successfully handles specific configurations like IP addresses for PicoStill and Alternative Firmware toggles for PicoBrew C.

### 4.2 History & Active Sessions (Brew / Clean)
**Status: ✅ Parity Achieved**
- **Old UI**: Relied on heavy JSON flat-file parsing which scaled poorly.
- **New UI**: 
  - `Dashboard.jsx` correctly shows live Active sessions (Brew, Clean, Fermentation, Still) via WebSocket/API polling.
  - `History.jsx` has been modernized with an **SQLite Database** backend. It properly displays `session.name` (distinguishing between "Pale Ale" and "Deep Clean" sessions) with instantaneous filtering and pagination.

### 4.3 Recipe Management (Add / Edit / Delete)
**Status: ⚠️ Parity Gaps Identified**
While basic Pico recipe editing exists in the new UI, several advanced features from the old UI are missing:

1. **Pico Recipe Images**:
   - **Old UI** (`new_pico_recipe.html`): Allowed users to upload a custom image, which was processed via HTML5 Canvas (thresholding and color inversion) into a 128x64 monochrome bitmap for the Pico's OLED screen.
   - **New UI**: The `RecipeFormModal.jsx` lacks image upload and processing capabilities entirely.
   - **Required Action**: Implement a bitmap generation tool in `RecipeFormModal.jsx`.

2. **Zymatic & ZSeries Recipe Support**:
   - **Old UI** (`new_zymatic_recipe.html`, `new_zseries_recipe.html`): Featured complex Tabulator grids tailored to the unique hardware of these machines (e.g., Zymatic specific step locations like `Heat 1`, `Adjunct 1-4`; ZSeries locations like `Hop 1-4`, `Wort`, `Water`).
   - **New UI**: The `RecipeFormModal.jsx` hardcodes the step locations to Pico defaults (`Mash`, `Boil`, `PassThru`, `Hop`, `Cool`). It cannot correctly create or edit Zymatic/ZSeries recipes.
   - **Required Action**: Refactor `RecipeFormModal.jsx` to dynamically render step locations and inputs based on the selected `recipeType`.

3. **ZSeries ID Typing**:
   - **Backend Requirement**: ZSeries recipes require the `id` field to be an Integer, while Pico/Zymatic use UUID strings. The new UI must handle this type coercion when creating ZSeries recipes.

### 4.4 System Setup & Configuration
**Status: ⚠️ Parity Gaps Identified**
- **Old UI**: `setup.html` provided critical configuration forms for network management on the Raspberry Pi:
  - **Setup Wireless Interface**: Connect the Pi to the user's home Wi-Fi network (BSSID, SSID, WPA-PSK).
  - **Setup Access Point Interface**: Configure the `ap0` interface that PicoBrew devices connect to.
  - **Setup Hostname**: Change the Raspberry Pi's hostname.
- **New UI**: `Settings.jsx` only handles UI preferences (Dark Mode, Units) and system actions (Restart/Logs). The networking> [!IMPORTANT]
> The system settings (`update_boot`, `tilt_monitoring`, and OTA `firmware`) will be migrated to the database, and new UI controls will be added to the Settings page so you never have to manually edit `config.yaml` again.

---

configuration forms are completely missing.
- **Required Action**: Implement a new `Setup.jsx` or expand `Settings.jsx` to securely interface with the backend `/api/system` routes to update network configuration files (`wpa_supplicant`, `hostapd`, `hostname`).

### 4.5 Active Session Management (Start / Stop)
**Status: ⚠️ Parity Gaps Identified**
- **Old UI**: `index.html` displayed all configured auxiliary devices (PicoFerm, Tilt, iSpindel, PicoStill) and provided explicit "Start Fermentation / Monitoring" and "Stop" buttons, which triggered `/device/<uid>/sessions/<type>` to begin logging telemetry.
- **New UI**: `Dashboard.jsx` only displays sessions that are *already active*. Because inactive devices are hidden, there is absolutely no way to trigger a "Start" action for a new fermentation or distillation session from the Web UI.
- **Required Action**: Update `Dashboard.jsx` or `Devices.jsx` to show inactive auxiliary devices and provide the "Start" and "Stop" action buttons.

### 4.6 Recipe Synchronization (Archive)
**Status: ⚠️ Parity Gaps Identified**
- **Old UI**: `recipe_list.html` had a "Sync / Archive" toggle button. Archiving a recipe prevents the server from sending it to the PicoBrew device when you turn it on, keeping the device's small OLED screen uncluttered.
- **New UI**: While `Recipes.jsx` displays an "Archived" badge and has the API mutation (`syncMutation`) defined in code, there is no UI button to actually toggle this state.
- **Required Action**: Add a "Sync / Archive" toggle button to the Recipe cards in `Recipes.jsx`.
# View last 50 lines
journalctl -u brewpi.service --no-pager -n 50
```

### 3.3 Alternative: Virtual Environment Isolation

For better isolation, create a dedicated system user:

```bash
sudo useradd -r -s /bin/false brewpi
sudo chown -R brewpi:brewpi /home/pi/picobrew_pico
# Update Service User=brewpi
```

### Frontend UI (`frontend/src/pages/Settings.jsx`)

#### [MODIFY] `Settings.jsx`
- Add a new "System Configuration" card below Network Setup.
- Include a toggle for `update_boot` (Auto-update on boot).
- Include a toggle for `tilt_monitoring` (Enable Tilt Bluetooth) and an input for `tilt_monitoring_interval`.
- Add an OTA Firmware configuration section to view/edit the default firmware versions mapped to each device type (ZSeries, PicoBrewC, PicoFerm, etc.).
- Tie these inputs to a new `/api/settings` backend endpoint to read/write from the SQLite database.

---

## Verification Plan

### 4.1 Pre-Migration Testing (Current System)

| Test | Command | Expected |
|------|---------|----------|
| App starts | `python3 server.py` | Runs on port 80 |
| API works | `curl localhost/api/active_sessions` | JSON response |
| Bluetooth | `bluetoothctl power on` | OK response |

### 4.2 Post-Migration Testing (New SD Card)

| Test | Command | Expected |
|------|---------|----------|
| App starts | `python3 server.py` | Runs on port 80 |
| Service auto-start | `sudo reboot && ssh` | App running after reboot |
| API works | `curl localhost/api/active_sessions` | JSON response |
| Web UI | `http://<ip>/` | PicoBrew interface loads |
| Tilt scan | `python3 -c "from app.main.tilt import find_tilt; find_tilt()"` | Finds Tilt if nearby |
| iSpindel scan | `python3 -c "from app.main.iSpindel import find_iSpindel; find_iSpindel()"` | Finds iSpindel if nearby |
| Logs clean | `journalctl -u brewpi.service -p err` | No errors |

### 4.3 Smoke Test Checklist

- [ ] Web interface loads without errors
- [ ] Recipe list displays
- [ ] Active sessions visible
- [ ] Firmware version shown
- [ ] Tilt/iSpindel data updating (if configured)
- [ ] Service survives `sudo reboot`
- [ ] Logs show no ERROR level messages

---

## Part 5: Rollback Procedures

### 5.1 If New System Fails

1. Power off Pi
2. Remove new SD card, insert old SD card
3. Power on — production resumes
4. Investigate issue on new card

### 5.2 If Service Fails on New Card

```bash
# Check service status
sudo systemctl status brewpi.service

# View logs
sudo journalctl -u brewpi.service -p err -n 20

# Try manual start for debugging
sudo systemctl stop brewpi
cd ~/picobrew_pico
source venv/bin/activate
python3 server.py
```

---

## Part 6: Post-Migration Tasks

### 6.1 Verify All Features

- [ ] Web UI fully functional
- [ ] All API endpoints responding
- [ ] Tilt monitoring working (if used)
- [ ] iSpindel monitoring working (if used)
- [ ] Recipe import/export working
- [ ] Session history accessible

### 6.2 Cleanup Old SD Card

After 30 days of stable operation:
```bash
# On Mac/PC
diskutil partitionDisk /dev/diskN GPT FAT32 BREWPI_BACKUP 100%
# Or use Raspberry Pi Imager to reformat
```

### 6.3 Documentation Updates

- [ ] Update README with new installation steps
- [ ] Document any config.yaml changes
- [ ] Note any custom firmware files
- [ ] Update hardware notes if applicable

---

## Appendix A: Dependency Change Summary

### Added
- None (all existing packages retained)

### Removed
- `mock==5.1.0` (stdlib since Python 3.3)

### Major Version Bumps
- eventlet: 0.36.1 → 0.40.0 (breaking change for Python 3.7)
- Flask: 2.2.5 → 3.0.0 (breaking change for deprecated APIs)
- Flask-SocketIO: 5.3.6 → 5.4.1 (breaking change for CORS)
- Werkzeug: 2.2.3 → 3.0.1 (breaking change for Jinja)

---

## Appendix B: Security Improvements

| Issue | Severity | Fix Applied |
|-------|----------|------------|
| Hardcoded SECRET_KEY | CRITICAL | Environment variable |
| Wildcard CORS | HIGH | Explicit origin whitelist |
| Path traversal | CRITICAL | Path validation |
| No HTTP timeouts | MEDIUM | Added timeout=5 |
| File handle leaks | HIGH | Context managers |

---

## Appendix C: Performance Improvements

| Area | Before | After |
|------|--------|-------|
| Python runtime | 3.7.3 | 3.11.x (10-60% faster) |
| Async I/O | eventlet 0.36 | eventlet 0.40 (better) |
| Bluetooth stack | BlueZ 5.5 | BlueZ 5.66 |

---

## Appendix D: Timeline

| Phase | Duration | Risk |
|-------|----------|------|
| Phase 1: Flash new OS | 15-20 min | Low |
| Phase 2: Initial setup | 15-20 min | Low |
| Phase 3: Install app + deps | 10-15 min | Low |
| Phase 4: Configure auto-start | 5-10 min | Low |
| Phase 5: Restore config | 5 min | Low |
| Phase 6: Smoke testing | 15-20 min | Medium |
| Phase 7: Production swap | 5 min | Low |

**Total active time**: ~1.5 hours
**Total elapsed time**: ~2-3 hours (mostly waiting)

---

## Appendix E: Contact & Support

- Repository: https://github.com/your-username/picobrew_pico
- Issues: https://github.com/your-username/picobrew_pico/issues