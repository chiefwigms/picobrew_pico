import json
import os
import uuid
from datetime import timedelta
from flask import jsonify, request
from pathlib import Path

from . import main
from .config import MachineType, SessionType, recipe_path, base_path, server_config, resolve_session_type
from .session_parser import (
    active_brew_sessions, active_ferm_sessions, active_iSpindel_sessions,
    active_tilt_sessions, active_still_sessions,
    BrewSessionType, dirty_sessions_since_clean, last_session_metadata
)
from .model import PICO_LOCATION
from .recipe_parser import PicoBrewRecipe, ZymaticRecipe, ZSeriesRecipe
from .routes_frontend import (parse_recipe, load_pico_recipe, load_zymatic_recipe, load_zseries_recipe,
                              load_active_recipes)
from .recipe_import import import_recipes
from .frontend_common import active_session
from ruamel.yaml import YAML

yaml = YAML()
file_glob_pattern = "[!._]*.json"


def _recipe_to_dict(recipe):
    return json.loads(json.dumps(recipe, default=lambda r: r.__dict__))


# -------- Device API --------
@main.route('/api/devices', methods=['GET'])
def api_get_devices():
    config = server_config()
    devices = []

    machine_stats = {}
    if len(active_brew_sessions) > 0:
        for uid in active_brew_sessions:
            machine_stats[uid] = {}
            session = active_brew_sessions[uid]
            last_session_type, last_session_name = last_session_metadata(uid, session.machine_type)
            machine_stats[uid].update({
                'last_session': {
                    'type': BrewSessionType(last_session_type.name).value,
                    'name': last_session_name,
                },
                'dirty_sessions_since_clean': dirty_sessions_since_clean(uid, session.machine_type)
            })

    for machine_type, uids in config.get('aliases', {}).items():
        if uids is None:
            continue
        for uid, alias in uids.items():
            device = {
                'uid': uid,
                'alias': alias,
                'machine_type': machine_type,
                'online': uid in active_brew_sessions or uid in active_ferm_sessions or uid in active_iSpindel_sessions or uid in active_tilt_sessions or uid in active_still_sessions,
            }

            if uid in machine_stats:
                device['stats'] = machine_stats[uid]

            if machine_type == 'PicoStill' and uid in active_still_sessions:
                device['ip_address'] = active_still_sessions[uid].ip_address

            if machine_type in ['PicoBrewC', 'PicoBrewC_Alt'] and uid in active_brew_sessions:
                device['has_alt_firmware'] = active_brew_sessions[uid].has_alt_firmware

            devices.append(device)

    return jsonify(devices)


@main.route('/api/devices', methods=['POST'])
def api_create_device():
    from flask import current_app
    data = request.get_json()

    mtype = MachineType(data.get('machine_type'))
    uid = str(data.get('uid', '')).strip()
    alias = str(data.get('alias', '')).strip()
    ip_addr = data.get('ip_addr')
    alt_firmware = data.get('alt_firmware')

    if alt_firmware:
        mtype = MachineType.PICOBREW_C_ALT

    if len(uid) == 0 or len(alias) == 0:
        return jsonify({'error': 'Machine/Product ID and Alias are required'}), 400

    existing_uids = {**active_brew_sessions, **active_ferm_sessions, **active_iSpindel_sessions, **active_tilt_sessions, **active_still_sessions}
    if uid in existing_uids and active_session(uid).alias != '':
        return jsonify({'error': f'Product ID {uid} already configured'}), 400

    cfg_file = base_path().joinpath('config.yaml')
    try:
        with open(cfg_file, 'r') as f:
            server_cfg = yaml.load(f)

        if mtype not in server_cfg['aliases'] or server_cfg['aliases'][mtype] is None:
            server_cfg['aliases'][str(mtype)] = dict()
        server_cfg['aliases'][mtype][uid] = alias

        with open(cfg_file, 'w') as f:
            yaml.dump(server_cfg, f)

        current_app.config.update(SERVER_CONFIG=server_cfg)

        from .model import PicoBrewSession, PicoFermSession, PicoStillSession, iSpindelSession, TiltSession
        if mtype is MachineType.PICOFERM:
            if uid not in active_ferm_sessions:
                active_ferm_sessions[uid] = PicoFermSession()
            active_ferm_sessions[uid].alias = alias
        elif mtype is MachineType.PICOSTILL:
            if uid not in active_still_sessions:
                active_still_sessions[uid] = PicoStillSession(uid)
            active_still_sessions[uid].alias = alias
            active_still_sessions[uid].ip_address = ip_addr
        elif mtype is MachineType.ISPINDEL:
            if uid not in active_iSpindel_sessions:
                active_iSpindel_sessions[uid] = iSpindelSession()
            active_iSpindel_sessions[uid].alias = alias
        elif mtype is MachineType.TILT:
            if uid not in active_tilt_sessions:
                active_tilt_sessions[uid] = TiltSession()
            active_tilt_sessions[uid].alias = alias
        else:
            if uid not in active_brew_sessions:
                active_brew_sessions[uid] = PicoBrewSession(mtype)
            active_brew_sessions[uid].machine_type = mtype
            active_brew_sessions[uid].is_pico = True if mtype in [MachineType.PICOBREW, MachineType.PICOBREW_C, MachineType.PICOBREW_C_ALT] else False
            active_brew_sessions[uid].has_alt_firmware = mtype in [MachineType.PICOBREW_C_ALT]
            active_brew_sessions[uid].alias = alias

        return jsonify({'success': True}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@main.route('/api/devices/<uid>', methods=['PUT', 'DELETE'])
def api_device(uid):
    from flask import current_app

    if request.method == 'DELETE':
        data = request.get_json() or {}
        mtype = MachineType(data.get('machine_type', 'PicoBrew'))
    else:
        data = request.get_json()
        mtype = MachineType(data.get('machine_type', 'PicoBrew'))
        alias = data.get('alias', '')
        ip_addr = data.get('ip_addr')
        alt_firmware = data.get('alt_firmware')

        if alt_firmware:
            mtype = MachineType.PICOBREW_C_ALT

    cfg_file = base_path().joinpath('config.yaml')
    try:
        with open(cfg_file, 'r') as f:
            server_cfg = yaml.load(f)

        existing_uids = {**active_brew_sessions, **active_ferm_sessions, **active_iSpindel_sessions, **active_tilt_sessions, **active_still_sessions}
        found_in_aliases = False
        # a machine type with no configured devices holds None, not a mapping
        for type_aliases in (server_cfg.get('aliases') or {}).values():
            if type_aliases and uid in type_aliases:
                found_in_aliases = True
                break

        if uid not in existing_uids and not found_in_aliases:
            return jsonify({'error': f'Product ID {uid} not found'}), 404

        if request.method == 'DELETE':
            if uid in (server_cfg['aliases'].get(str(mtype)) or {}):
                del server_cfg['aliases'][str(mtype)][uid]
        else:
            if not server_cfg['aliases'].get(str(mtype)):
                server_cfg['aliases'][str(mtype)] = dict()
            server_cfg['aliases'][str(mtype)][uid] = alias

        with open(cfg_file, 'w') as f:
            yaml.dump(server_cfg, f)

        current_app.config.update(SERVER_CONFIG=server_cfg)

        if request.method == 'DELETE':
            if mtype is MachineType.PICOFERM and uid in active_ferm_sessions:
                del active_ferm_sessions[uid]
            elif mtype is MachineType.PICOSTILL and uid in active_still_sessions:
                del active_still_sessions[uid]
            elif mtype is MachineType.ISPINDEL and uid in active_iSpindel_sessions:
                del active_iSpindel_sessions[uid]
            elif mtype is MachineType.TILT and uid in active_tilt_sessions:
                del active_tilt_sessions[uid]
            elif uid in active_brew_sessions:
                del active_brew_sessions[uid]
            return '', 204

        if mtype is MachineType.PICOFERM:
            active_ferm_sessions[uid].alias = alias
        elif mtype is MachineType.PICOSTILL:
            active_still_sessions[uid].alias = alias
            active_still_sessions[uid].ip_address = ip_addr
        elif mtype is MachineType.ISPINDEL:
            active_iSpindel_sessions[uid].alias = alias
        elif mtype is MachineType.TILT:
            active_tilt_sessions[uid].alias = alias
        else:
            active_brew_sessions[uid].alias = alias
            active_brew_sessions[uid].has_alt_firmware = True if mtype in [MachineType.PICOBREW_C_ALT] else False

        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# -------- Recipe API --------
@main.route('/api/recipes/<recipe_type>', methods=['GET'])
def api_get_recipes(recipe_type):
    if recipe_type == 'pico':
        mtype = MachineType.PICOBREW
    elif recipe_type == 'zymatic':
        mtype = MachineType.ZYMATIC
    elif recipe_type == 'zseries':
        mtype = MachineType.ZSERIES
    else:
        return jsonify({'error': 'Invalid recipe type'}), 400

    synced_files = list(recipe_path(mtype).glob(file_glob_pattern))
    archived_files = list(recipe_path(mtype, True).glob(file_glob_pattern))
    files = synced_files + archived_files

    recipes = []
    for filename in files:
        if mtype == MachineType.PICOBREW:
            recipe = load_pico_recipe(filename)
        elif mtype == MachineType.ZYMATIC:
            recipe = load_zymatic_recipe(filename)
        elif mtype == MachineType.ZSERIES:
            recipe = load_zseries_recipe(filename)
        recipes.append(_recipe_to_dict(recipe))

    return jsonify(recipes)


@main.route('/api/recipes/<recipe_type>', methods=['POST'])
def api_create_recipe(recipe_type):
    data = request.get_json()

    if recipe_type == 'pico':
        mtype = MachineType.PICOBREW
        recipe = data
        # PicoBrewRecipe.parse() skips a recipe with a location the Pico has
        # no slot for, so a saved one would vanish from the device's list.
        unsupported = [step.get('location') for step in recipe.get('steps') or []
                       if (step.get('location') or 'PassThru') not in PICO_LOCATION]
        if unsupported:
            return jsonify({'error': f"Unsupported Pico step location: {', '.join(map(str, unsupported))}"}), 400
        recipe['id'] = uuid.uuid4().hex[:14]
        filename = _build_recipe_filename(recipe_path(mtype), recipe['name'])
        # Names that differ only in characters secure_filename drops resolve to
        # the same file; never truncate an existing recipe.
        if filename.exists():
            return jsonify({'error': f"A recipe named '{recipe['name']}' already exists"}), 409
        _write_recipe_file(filename, recipe)
    elif recipe_type == 'zymatic':
        mtype = MachineType.ZYMATIC
        return jsonify({'error': 'Zymatic recipe creation not yet implemented'}), 501
    elif recipe_type == 'zseries':
        mtype = MachineType.ZSERIES
        return jsonify({'error': 'ZSeries recipe creation not yet implemented'}), 501
    else:
        return jsonify({'error': 'Invalid recipe type'}), 400

    load_active_recipes(mtype)
    return jsonify({'success': True, 'id': recipe['id']}), 201


@main.route('/api/recipes/<recipe_type>/<recipe_id>', methods=['PUT', 'DELETE'])
def api_recipe(recipe_type, recipe_id):
    if recipe_type == 'pico':
        mtype = MachineType.PICOBREW
    elif recipe_type == 'zymatic':
        mtype = MachineType.ZYMATIC
    elif recipe_type == 'zseries':
        mtype = MachineType.ZSERIES
    else:
        return jsonify({'error': 'Invalid recipe type'}), 400

    synced_files = list(recipe_path(mtype).glob(file_glob_pattern))
    archived_files = list(recipe_path(mtype, True).glob(file_glob_pattern))
    files = synced_files + archived_files

    for filename in files:
        if mtype == MachineType.PICOBREW:
            recipe = load_pico_recipe(filename)
        elif mtype == MachineType.ZYMATIC:
            recipe = load_zymatic_recipe(filename)
        elif mtype == MachineType.ZSERIES:
            recipe = load_zseries_recipe(filename)

        if str(recipe.id) == str(recipe_id):
            if request.method == 'DELETE':
                os.remove(filename)
                load_active_recipes(mtype)
                return '', 204
            else:
                update_data = request.get_json()
                try:
                    recipe.update_recipe(filename, update_data)
                except ValueError as e:
                    # an unsupported step location is refused before the file is written
                    return jsonify({'error': str(e)}), 400
                load_active_recipes(mtype)
                return jsonify({'success': True})

    return jsonify({'error': 'Recipe not found'}), 404


@main.route('/api/recipes/<recipe_type>/import', methods=['POST'])
def api_import_recipe(recipe_type):
    data = request.get_json()
    rfid = data.get('rfid')
    uid = data.get('uid')

    if recipe_type == 'pico':
        mtype = MachineType.PICOBREW
    elif recipe_type == 'zymatic':
        mtype = MachineType.ZYMATIC
    elif recipe_type == 'zseries':
        mtype = MachineType.ZSERIES
    else:
        return jsonify({'error': 'Invalid recipe type'}), 400

    try:
        import_recipes(uid, None, rfid, mtype)
        return jsonify({'success': True}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 400


def _build_recipe_filename(dirpath, name):
    safe_name = secure_filename(name).replace(' ', '_')
    return dirpath / f"{safe_name}.json"


def _write_recipe_file(filename, recipe):
    # 'x' fails rather than overwrite a recipe created since the existence check
    with open(filename, 'x') as f:
        json.dump(recipe, f, indent=2)


def _json_safe_session(session):
    # load_active_brew_sessions() reports time_remaining as a timedelta for the
    # Jinja dashboard; the JSON API sends it as whole seconds.
    return {key: (int(value.total_seconds()) if isinstance(value, timedelta) else value)
            for key, value in session.items()}


# -------- Session Active Data API --------
@main.route('/api/sessions/active/<session_type>', methods=['GET'])
def api_get_active_sessions(session_type):
    from .routes_frontend import load_active_brew_sessions, load_active_ferm_sessions, load_active_still_sessions, load_active_tilt_sessions, load_active_iSpindel_sessions

    stype = resolve_session_type(session_type)
    loaders = {
        SessionType.BREW: load_active_brew_sessions,
        SessionType.PICOFERM: load_active_ferm_sessions,
        SessionType.ISPINDEL: load_active_iSpindel_sessions,
        SessionType.TILT: load_active_tilt_sessions,
        SessionType.PICOSTILL: load_active_still_sessions,
    }
    if stype not in loaders:
        return jsonify({'error': 'Invalid session type'}), 400

    try:
        sessions = [_json_safe_session(session) for session in loaders[stype]()]
    except Exception as e:
        return jsonify({'error': str(e)}), 500

    return jsonify(sessions)


# -------- Session History API --------
@main.route('/api/sessions/<session_type>', methods=['GET'])
def api_get_sessions(session_type):
    offset = request.args.get('offset', 0, type=int)
    limit = request.args.get('limit', 10, type=int)
    uid = request.args.get('uid', None)

    from .routes_frontend import _paginated_sessions

    stype = resolve_session_type(session_type)
    if stype is None:
        return jsonify({'error': 'Invalid session type'}), 400

    try:
        sessions = _paginated_sessions(stype, uid, offset, limit)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

    sessions_data = []
    for s in sessions:
        if isinstance(s, dict):
            sessions_data.append({
                'uid': s.get('uid'),
                'alias': s.get('alias', ''),
                'machine_type': s.get('machine_type', s.get('type')),
                'date': s.get('date').isoformat() if s.get('date') else None,
                'end_date': s.get('end_date').isoformat() if s.get('end_date') else None,
                'active': s.get('active', False),
                'graph': s.get('graph'),
                'name': s.get('name'),
            })
        else:
            sessions_data.append({
                'uid': s.uid,
                'alias': s.alias,
                'machine_type': getattr(s, 'machine_type', None),
                'date': s.date.isoformat() if getattr(s, 'date', None) else None,
                'end_date': s.end_date.isoformat() if getattr(s, 'end_date', None) else None,
                'active': getattr(s, 'active', False),
                'graph': getattr(s, 'graph', None),
                'name': getattr(s, 'name', None),
            })

    return jsonify(sessions_data)


# -------- System API --------
@main.route('/api/system/about', methods=['GET'])
def api_system_about():
    from flask import current_app
    from .routes_server import hostname, ip_addresses, git_version, latest_git_sha, local_git_changes
    import subprocess

    import platform as pyplatform

    server_info = {
        'hostname': hostname(),
        'ip_addresses': ip_addresses(),
        'os_version': f"{pyplatform.system()} {pyplatform.release()} ({pyplatform.machine()})"
    }

    return jsonify({
        'server_info': server_info,
        'git_version': git_version(),
        # the upstream sha is refreshed in the background - `git fetch` needs
        # the network and must not block the request
        'latest_git_sha': latest_git_sha(),
        'local_changes': local_git_changes(),
    })


@main.route('/api/system/logs/<log_type>', methods=['GET'])
def api_system_logs(log_type):
    from flask import current_app, send_file
    import subprocess

    if platform() != "RaspberryPi":
        return jsonify({'error': 'Not available on this platform'}), 404

    filename = ""
    if log_type == 'nginx.access':
        filename = "/var/log/nginx/picobrew.access.log"
    elif log_type == 'nginx.error':
        filename = "/var/log/nginx/picobrew.error.log"
    elif log_type == 'picobrew_pico':
        max_lines = request.args.get('max', 20000)
        filename = f"{current_app.config['BASE_PATH']}/app/logs/picobrew_pico.log"
        subprocess.check_output(f"systemctl status rc.local -n {max_lines} > {filename}", shell=True)
    else:
        return jsonify({'error': f'Invalid log type: {log_type}'}), 400

    try:
        return send_file(filename, as_attachment=True, cache_timeout=0)
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@main.route('/api/system/shutdown', methods=['POST'])
def api_system_shutdown():
    if platform() != "RaspberryPi":
        return jsonify({'error': 'Not available on this platform'}), 404
    try:
        res = os.system('sudo shutdown -h now')
        if res != 0:
            raise Exception(f"Shutdown command failed with exit code {res}")
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@main.route('/api/system/restart', methods=['POST'])
def api_system_restart():
    if platform() != "RaspberryPi":
        return jsonify({'error': 'Not available on this platform'}), 404
    try:
        res = os.system('sudo shutdown -r now')
        if res != 0:
            raise Exception(f"Restart command failed with exit code {res}")
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@main.route('/api/system/restart_server', methods=['POST'])
def api_system_restart_server():
    from .routes_server import restart_server
    try:
        restart_server()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@main.route('/api/system/setup', methods=['GET', 'POST'])
def api_system_setup():
    from flask import current_app
    from threading import Thread
    import subprocess
    import re
    import sys
    import traceback
    from .routes_server import hostname, accesspoint_credentials, wireless_credentials, available_networks

    if platform() != "RaspberryPi":
        return jsonify({'error': 'Not available on this platform'}), 404

    if request.method == 'GET':
        return jsonify({
            'hostname': hostname(),
            'ap0': accesspoint_credentials(),
            'wireless_credentials': wireless_credentials(),
            'available_networks': available_networks()
        })

    if request.method == 'POST':
        payload = request.get_json()

        if 'hostname' in payload:
            new_hostname = payload['hostname']
            if not re.match(r"^[a-zA-Z0-9\-_]+$", new_hostname):
                return jsonify({'error': 'Invalid Hostname (only supports a-z, 0-9, - and _)'}), 400
            try:
                subprocess.check_output(f"hostnamectl set-hostname --static {new_hostname}", shell=True)
                os.system('shutdown -r now')
                return jsonify({'success': True})
            except Exception as e:
                return jsonify({'error': str(e)}), 500

        elif 'interface' in payload:
            if payload['interface'] == 'wlan0':
                try:
                    wpa_files = " ".join([_x for _x in ("/etc/wpa_supplicant/wpa_supplicant.conf", "/etc/wpa_supplicant/wpa_supplicant-wlan0.conf") if os.path.exists(_x)])
                    ssid = payload['ssid']
                    subprocess.check_output(f"""sed -i 's/\\bssid=.*/ssid="{ssid}"/' {wpa_files}""", shell=True)

                    if 'bssid' in payload and payload['bssid']:
                        bssid = payload['bssid']
                        subprocess.check_output(f"""sudo sed -i '/bssid/s/# *//g' {wpa_files}""", shell=True)
                        subprocess.check_output(f"""sudo sed -i 's/bssid=.*/bssid={bssid}/' {wpa_files}""", shell=True)
                    else:
                        subprocess.check_output(f"""sudo sed -i 's/\\(bssid=.*\\)/# \\1/g' {wpa_files}""", shell=True)

                    if 'password' in payload:
                        psk = payload['password']
                        subprocess.check_output(f"""sed -i 's/psk=.*/psk="{psk}"/' {wpa_files}""", shell=True)

                    def restart_wireless():
                        import subprocess, time
                        time.sleep(2)
                        subprocess.check_output('systemctl restart wpa_supplicant@wlan0.service', shell=True)

                    Thread(target=restart_wireless).start()
                    return jsonify({'success': True})
                except Exception as e:
                    current_app.logger.error("ERROR in wireless setup: " + str(sys.exc_info()[2]))
                    return jsonify({'error': 'Wireless Setup Failed: ' + str(e)}), 500

            elif payload['interface'] == 'ap0':
                try:
                    hostapd_file = "/etc/hostapd/hostapd.conf"
                    ssid = payload['ssid']
                    subprocess.check_output(f"""sed -i -e 's/ssid=.*/ssid={ssid}/' {hostapd_file}""", shell=True)

                    if 'password' in payload and payload['password']:
                        psk = payload['password']
                        subprocess.check_output(f"""sed -i -e 's/wpa_passphrase=.*/wpa_passphrase={psk}/' {hostapd_file}""", shell=True)

                    def restart_ap0():
                        import subprocess, time
                        time.sleep(2)
                        subprocess.check_output('systemctl restart hostapd.service', shell=True)

                    Thread(target=restart_ap0).start()
                    return jsonify({'success': True})
                except Exception as e:
                    current_app.logger.error("ERROR in ap0 setup: " + str(sys.exc_info()[2]))
                    return jsonify({'error': 'AP Setup Failed: ' + str(e)}), 500

        return jsonify({'error': 'Invalid Payload'}), 400


# -------- Support API --------
@main.route('/api/support', methods=['GET'])
def api_support():
    from .routes_support import picobrew_attribution, community_owner
    from .model import SupportObject, SupportMedia

    all_support = []

    support_pages = [
        {'url': '/support/pico_c', 'name': 'Pico C'},
        {'url': '/support/pico_pro', 'name': 'Pico Pro'},
        {'url': '/support/pico_s', 'name': 'Pico S'},
        {'url': '/support/picoferm', 'name': 'PicoFerm'},
        {'url': '/support/iSpindel', 'name': 'iSpindel'},
        {'url': '/support/tilt', 'name': 'Tilt'},
        {'url': '/support/picostill', 'name': 'PicoStill'},
        {'url': '/support/z_series', 'name': 'Z Series'},
        {'url': '/support/zymatic', 'name': 'Zymatic'},
        {'url': '/support/accessories', 'name': 'Accessories'},
        {'url': '/support/kegsmarts', 'name': 'KegSmarts'},
        {'url': '/support/additional_info', 'name': 'Additional Resources'},
    ]

    for page in support_pages:
        all_support.append({
            'url': page['url'],
            'name': page['name'],
        })

    return jsonify(all_support)


from werkzeug.utils import secure_filename
from .frontend_common import platform
