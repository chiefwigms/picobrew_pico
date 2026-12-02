from flask import current_app
import requests
import shutil
import json

from .still_polling import new_still_session, FlaskThread
from .config import (MachineType, brew_archive_sessions_path, ferm_archive_sessions_path,
                     still_archive_sessions_path, iSpindel_archive_sessions_path, tilt_archive_sessions_path)

ZYMATIC_LOCATION = {
    'PassThru': '0',
    'Mash': '1',
    'Adjunct1': '2',
    'Adjunct2': '3',
    'Adjunct3': '4',
    'Adjunct4': '5',
    'Pause': '6',
}

ZSERIES_LOCATION = {
    'PassThru': '0',
    'Mash': '1',
    'Adjunct1': '2',
    'Adjunct2': '3',
    'Adjunct3': '4',
    'Adjunct4': '5',
    'Pause': '6',
}

PICO_LOCATION = {
    'Prime': '0',
    'Mash': '1',
    'PassThru': '2',
    'Adjunct1': '3',
    'Adjunct2': '4',
    'Adjunct3': '6',
    'Adjunct4': '5',
}

PICO_SESSION = {
    0: 'Brewing',
    1: 'Deep Clean',
    2: 'Sous Vide',
    4: 'Cold Brew',
    5: 'Manual Brew',
}


class PicoBrewSession:
    def __init__(self, machineType=None):
        self.file = None
        self.filepath = None
        self.alias = ''
        self.machine_type = machineType
        self.created_at = None
        self.name = 'Waiting To Brew'
        self.type = 0
        self.step = ''
        self.session = ''   # session guid
        self.id = -1        # session id (integer)
        self.recovery = ''
        self.remaining_time = None
        self.is_pico = True if machineType in [MachineType.PICOBREW, MachineType.PICOBREW_C, MachineType.PICOBREW_C_ALT] else False
        self.has_alt_firmware = True if machineType in [MachineType.PICOBREW_C_ALT] else False
        self.needs_firmware = False
        self.boiler_type = None   # Z machines have 2 different configurations: 1 (big) or 2 (small)
        self.data = []

    def __del__(self):
        if getattr(self, 'file', None):
            try:
                self.file.close()
            except Exception:
                pass

    def cleanup(self):
        if self.file and self.filepath:
            self.file.close()
            from flask import current_app
            from .session_parser import parse_brew_session, brew_archive_sessions_path
            from .db import insert_session
            from .config import SessionType
            import os
            try:
                session_dict = parse_brew_session(self.filepath)
                if session_dict:
                    # The history filters on the session family; the individual
                    # brew kind (beer, clean, ...) is encoded in the file name.
                    session_dict['type'] = SessionType.BREW.value
                    session_dict['machine_type'] = str(self.machine_type) if self.machine_type else None
                    insert_session(session_dict)
                os.remove(self.filepath)
            except Exception as e:
                current_app.logger.error(f"Failed to insert session into DB: {e}")
                shutil.move(str(self.filepath), str(brew_archive_sessions_path()))
        self.file = None
        self.filepath = None
        self.created_at = None
        self.name = 'Waiting To Brew'
        self.type = 0
        self.step = ''
        self.session = ''
        self.id = -1
        self.recovery = ''
        self.remaining_time = None
        self.data = []


class PicoStillSession:
    def __init__(self, uid=None):
        self.file = None
        self.filepath = None
        self.alias = ''
        self.ip_address = None
        self.device_id = uid
        self.uninit = True
        self.created_at = None
        self.name = 'Waiting To Distill'
        self.active = False
        self.session = ''   # session guid
        self.polling_thread = None
        self.data = []

    def __del__(self):
        if getattr(self, 'file', None):
            try:
                self.file.close()
            except Exception:
                pass

    def cleanup(self):
        if self.file and self.filepath:
            self.file.close()
            from flask import current_app
            from .session_parser import parse_still_session, still_archive_sessions_path
            from .db import insert_session
            from .config import SessionType
            import os
            try:
                session_dict = parse_still_session(self.filepath)
                if session_dict:
                    session_dict['type'] = SessionType.PICOSTILL.value
                    session_dict['machine_type'] = 'PicoStill'
                    insert_session(session_dict)
                os.remove(self.filepath)
            except Exception as e:
                current_app.logger.error(f"Failed to insert session into DB: {e}")
                shutil.move(str(self.filepath), str(still_archive_sessions_path()))
        self.file = None
        self.filepath = None
        self.uninit = True
        self.created_at = None
        self.name = 'Waiting To Distill'
        self.active = False
        self.polling_thread = None
        self.session = ''
        self.data = []

    def start_still_polling(self):
        connect_failure = False
        failure_message = None
        still_data_uri = 'http://{}/data'.format(self.ip_address)
        try:
            current_app.logger.debug('DEBUG: Retrieve PicoStill Data - {}'.format(still_data_uri))
            r = requests.get(still_data_uri, timeout=5)
            datastring = r.text.strip()
        except Exception as e:
            current_app.logger.error(f'exception occured communicating to picostill {still_data_uri} : {e}')
            failure_message = f'unable to estaablish successful connection to {still_data_uri}'
            datastring = None
            connect_failure = True

        if not datastring or datastring[0] != '#':
            connect_failure = True
            failure_message = f'received unexpected response string from {still_data_uri}'
            current_app.logger.error(f'{failure_message} : {datastring}')

        if connect_failure:
            raise Exception(f'Failed to Start PicoStill Monitoring: {failure_message}')

        thread = FlaskThread(target=new_still_session,
                             args=(self.ip_address, self.device_id),
                             daemon=True)
        thread.start()
        self.polling_thread = thread


class PicoFermSession:
    def __init__(self):
        self.file = None
        self.filepath = None
        self.alias = ''
        self.active = False
        self.uninit = True
        self.voltage = '-'
        self.start_time = None
        self.data = []

    def __del__(self):
        if getattr(self, 'file', None):
            try:
                self.file.close()
            except Exception:
                pass

    def cleanup(self):
        if self.file and self.filepath:
            self.file.close()
            from flask import current_app
            from .session_parser import parse_ferm_session, ferm_archive_sessions_path
            from .db import insert_session
            from .config import SessionType
            import os
            try:
                session_dict = parse_ferm_session(self.filepath)
                if session_dict:
                    session_dict['type'] = SessionType.PICOFERM.value
                    session_dict['machine_type'] = 'PicoFerm'
                    insert_session(session_dict)
                os.remove(self.filepath)
            except Exception as e:
                current_app.logger.error(f"Failed to insert session into DB: {e}")
                shutil.move(str(self.filepath), str(ferm_archive_sessions_path()))
        self.file = None
        self.filepath = None
        self.uninit = True
        self.voltage = '-'
        self.start_time = None
        self.data = []


class iSpindelSession:
    def __init__(self):
        self.file = None
        self.filepath = None
        self.alias = ''
        self.active = False
        self.uninit = True
        self.voltage = '-'
        self.start_time = None
        self.data = []

    def __del__(self):
        if getattr(self, 'file', None):
            try:
                self.file.close()
            except Exception:
                pass

    def cleanup(self):
        if self.file and self.filepath:
            self.file.close()
            from flask import current_app
            from .session_parser import parse_iSpindel_session, iSpindel_archive_sessions_path
            from .db import insert_session
            from .config import SessionType
            import os
            try:
                session_dict = parse_iSpindel_session(self.filepath)
                if session_dict:
                    session_dict['type'] = SessionType.ISPINDEL.value
                    session_dict['machine_type'] = 'iSpindel'
                    insert_session(session_dict)
                os.remove(self.filepath)
            except Exception as e:
                current_app.logger.error(f"Failed to insert session into DB: {e}")
                shutil.move(str(self.filepath), str(iSpindel_archive_sessions_path()))
        self.file = None
        self.filepath = None
        self.uninit = True
        self.voltage = '-'
        self.start_time = None
        self.data = []


class TiltSession:
    def __init__(self):
        self.file = None
        self.filepath = None
        self.alias = ''
        self.color = None
        self.active = False
        self.uninit = True
        self.rssi = None
        self.start_time = None
        self.data = []

    def __del__(self):
        if getattr(self, 'file', None):
            try:
                self.file.close()
            except Exception:
                pass

    def cleanup(self):
        if self.file and self.filepath:
            self.file.close()
            from flask import current_app
            from .session_parser import parse_tilt_session, tilt_archive_sessions_path
            from .db import insert_session
            from .config import SessionType
            import os
            try:
                session_dict = parse_tilt_session(self.filepath)
                if session_dict:
                    session_dict['type'] = SessionType.TILT.value
                    session_dict['machine_type'] = 'Tilt'
                    insert_session(session_dict)
                os.remove(self.filepath)
            except Exception as e:
                current_app.logger.error(f"Failed to insert session into DB: {e}")
                shutil.move(str(self.filepath), str(tilt_archive_sessions_path()))
        self.file = None
        self.filepath = None
        self.uninit = True
        self.rssi = None
        self.start_time = None
        self.data = []


class SupportObject:
    def __init__(self):
        self.name = None
        self.logo = None
        self.manual = None
        self.faq = None
        self.instructional_videos = None
        self.misc_media = None

    def toJSON(self):
        return json.dumps(self, default=lambda o: o.__dict__, indent=4)


class SupportMedia:
    def __init__(self, path, owner="Picobrew"):
        self.path = path
        self.owner = owner
