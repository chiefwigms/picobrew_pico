import json
import sqlite3
from datetime import timedelta
from pathlib import Path

from app import create_app
from app.main.config import MachineType
from app.main.model import PicoBrewSession, PicoFermSession
from app.main.session_parser import (active_brew_sessions, increment_session_id,
                                     migrate_archived_sessions)

flask_app = create_app("tests/functional/config.test.yaml")

BASE_PATH = Path(flask_app.config["BASE_PATH"])
SESSIONS = BASE_PATH / "app" / "sessions"
DB_PATH = BASE_PATH / "app" / "picobrew.db"


def _rows(name):
    connection = sqlite3.connect(str(DB_PATH))
    rows = connection.execute(
        "SELECT session_type, machine_type, source_file FROM sessions WHERE name = ?", (name,)
    ).fetchall()
    connection.close()
    return rows


def _delete_rows(name):
    connection = sqlite3.connect(str(DB_PATH))
    connection.execute("DELETE FROM sessions WHERE name = ?", (name,))
    connection.commit()
    connection.close()


def _brew_log(name, uid):
    return f"20200101_101010#{uid}#ARCHIVETEST0001#{name}.json"


def _write_brew_log(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps([
        {"time": 1592000000000, "timeStr": "2020-06-15T20:59:46.280731",
         "step": "Mash", "wort": 0, "therm": 152, "timeLeft": 100},
    ]))


def test_ferm_session_end_stores_and_archives_the_log():
    """
    GIVEN a PicoFerm session that recorded data
    WHEN the session ends
    THEN the log must be stored in the history database and kept in the archive
    """
    uid = "archivetestferm"
    log = SESSIONS / "ferm" / "active" / f"20200101_101010#{uid}.json"
    archived = SESSIONS / "ferm" / "archive" / log.name
    log.parent.mkdir(parents=True, exist_ok=True)
    log.write_text(json.dumps([{"time": 1592000000000, "temp": 68.0, "pres": 1.0}]))

    session = PicoFermSession()
    session.filepath = log
    session.file = open(log, "r")
    try:
        with flask_app.app_context():
            session.cleanup()
        rows = _rows(uid)
        assert rows == [("ferm", "PicoFerm", log.name)], rows
        assert archived.exists()
        assert not log.exists()
    finally:
        for path in (log, archived):
            if path.exists():
                path.unlink()
        _delete_rows(uid)


def test_brew_session_end_keeps_the_archive_for_device_counters():
    """
    GIVEN a completed brew session
    WHEN the session ends
    THEN its log must stay in the archive the firmware counters read
    """
    uid = "archivetestbrewuid"
    name = "ArchiveTestBrew"
    log = SESSIONS / "brew" / "active" / _brew_log(name, uid)
    archived = SESSIONS / "brew" / "archive" / log.name
    _write_brew_log(log)

    session = PicoBrewSession(MachineType.PICOBREW)
    session.filepath = log
    session.file = open(log, "r")
    try:
        with flask_app.app_context():
            active_brew_sessions[uid] = PicoBrewSession(MachineType.PICOBREW)
            before = increment_session_id(uid)
            session.cleanup()
            assert increment_session_id(uid) == before + 1
        assert archived.exists()
        assert _rows(name) == [("brew", "PicoBrew", log.name)]
    finally:
        active_brew_sessions.pop(uid, None)
        for path in (log, archived):
            if path.exists():
                path.unlink()
        _delete_rows(name)


def test_startup_import_brings_archived_history_into_the_database_once():
    """
    GIVEN an archived session log from before the history moved to SQLite
    WHEN the archive import runs twice
    THEN the session must be listed once in the session history
    """
    uid = "archivetestimportuid"
    name = "ArchiveTestImport"
    archived = SESSIONS / "brew" / "archive" / _brew_log(name, uid)
    _write_brew_log(archived)
    try:
        with flask_app.app_context():
            assert migrate_archived_sessions() >= 1
            assert migrate_archived_sessions() == 0
        assert len(_rows(name)) == 1

        with flask_app.test_client() as client:
            response = client.get("/api/sessions/brew?limit=1000")
            assert response.status_code == 200
            assert name in [r.get("name") for r in response.get_json()]
    finally:
        if archived.exists():
            archived.unlink()
        _delete_rows(name)


def test_active_brew_sessions_serialize_time_remaining():
    """
    GIVEN a brewing device whose latest log entry reports time left
    WHEN the active brew sessions are requested
    THEN the response must succeed and report the time left in seconds
    """
    uid = "archivetestactiveuid"
    session = PicoBrewSession(MachineType.PICOBREW)
    session.name = "Brewing"
    session.data = [{"time": 1592000000000, "timeLeft": 90, "wort": 150, "therm": 152}]
    active_brew_sessions[uid] = session
    try:
        with flask_app.test_client() as client:
            response = client.get("/api/sessions/active/brew")
            assert response.status_code == 200, response.get_data(as_text=True)
            brewing = [s for s in response.get_json() if s["uid"] == uid]
            assert brewing and brewing[0]["time_remaining"] == int(timedelta(seconds=90).total_seconds())
    finally:
        active_brew_sessions.pop(uid, None)
