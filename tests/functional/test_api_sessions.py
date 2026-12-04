import json
import sqlite3
from pathlib import Path

from app import create_app
from app.main.config import MachineType
from app.main.model import PicoBrewSession

flask_app = create_app("tests/functional/config.test.yaml")

BASE_PATH = Path(flask_app.config["BASE_PATH"])
BREW_ACTIVE = BASE_PATH / "app" / "sessions" / "brew" / "active"
DB_PATH = BASE_PATH / "app" / "picobrew.db"

# Device aliases from tests/functional/config.test.yaml
FERM_UID = "ferm1"
ISPINDEL_UID = "ispindel1"
TILT_UID = "blue"


def test_session_type_is_case_insensitive():
    """
    GIVEN a configured device
    WHEN the session type is spelled with different casing
    THEN the request must be accepted
    """
    with flask_app.test_client() as client:
        for session_type in ("ferm", "FERM", "Ferm"):
            response = client.put(
                f"/device/{FERM_UID}/sessions/{session_type}", json={"active": True}
            )
            assert response.status_code == 204, session_type


def test_session_type_accepts_server_spelling():
    """
    GIVEN a configured iSpindel
    WHEN the session type is spelled as the server names it
    THEN the request must be accepted
    """
    with flask_app.test_client() as client:
        for session_type in ("iSpindel", "ispindel"):
            response = client.put(
                f"/device/{ISPINDEL_UID}/sessions/{session_type}", json={"active": True}
            )
            assert response.status_code == 204, session_type


def test_session_start_rejects_unknown_device():
    """
    GIVEN a device id that is not configured
    WHEN a session is started for it
    THEN the server must answer 404 instead of failing
    """
    with flask_app.test_client() as client:
        response = client.put(
            "/device/not-a-real-device/sessions/ferm", json={"active": True}
        )
        assert response.status_code == 404


def test_session_start_rejects_brew():
    """
    GIVEN a brew session type
    WHEN a session is started through the session control endpoint
    THEN it must be rejected - brew sessions are driven by the device
    """
    with flask_app.test_client() as client:
        response = client.put(
            f"/device/{FERM_UID}/sessions/brew", json={"active": True}
        )
        assert response.status_code == 418


def test_session_requires_active_flag():
    """
    GIVEN a request without an active flag
    WHEN it is posted to the session control endpoint
    THEN the server must answer 400 instead of failing
    """
    with flask_app.test_client() as client:
        response = client.put(f"/device/{FERM_UID}/sessions/ferm", json={})
        assert response.status_code == 400


def test_brew_session_history_filters_by_type():
    """
    GIVEN a completed brew session
    WHEN the session history is requested for brew sessions
    THEN the session must be listed and stored with the 'brew' session type
    """
    uid = "phase1-brew-session-uid"
    session_name = "Phase1BrewSession"
    BREW_ACTIVE.mkdir(parents=True, exist_ok=True)
    session_file = (
        BREW_ACTIVE / f"20200615_205946#{uid}#FEEDFACE1234#{session_name}.json"
    )
    session_file.write_text(
        json.dumps(
            [
                {
                    "time": 1592000000000,
                    "timeStr": "2020-06-15T20:59:46.280731",
                    "step": "Mash",
                    "wort": 0,
                    "therm": 152,
                    "timeLeft": 100,
                },
            ]
        )
    )

    session = PicoBrewSession(MachineType.PICOBREW)
    session.filepath = session_file
    session.file = open(session_file, "r")
    with flask_app.app_context():
        try:
            session.cleanup()
        except OSError:
            # Windows can keep a transient lock on the file; the database row
            # has already been written at that point.
            pass

    try:
        connection = sqlite3.connect(str(DB_PATH))
        stored = connection.execute(
            "SELECT session_type, machine_type FROM sessions WHERE name = ?",
            (session_name,),
        ).fetchall()
        connection.close()
        assert stored, "brew session was not written to the database"
        assert stored[0][0] == "brew", stored
        assert stored[0][1] == "PicoBrew", stored

        with flask_app.test_client() as client:
            response = client.get("/api/sessions/brew?limit=100")
            assert response.status_code == 200
            names = [r.get("name") for r in response.get_json()]
            assert session_name in names, names
    finally:
        # a finished log is kept in the brew archive
        archived_file = BASE_PATH / "app" / "sessions" / "brew" / "archive" / session_file.name
        for path in (session_file, archived_file):
            if path.exists():
                path.unlink()
        connection = sqlite3.connect(str(DB_PATH))
        connection.execute("DELETE FROM sessions WHERE name = ?", (session_name,))
        connection.commit()
        connection.close()


def test_session_history_endpoints_resolve():
    """
    GIVEN the session history API
    WHEN each session type is requested
    THEN every type must resolve
    """
    with flask_app.test_client() as client:
        for session_type in ("brew", "ferm", "ispindel", "tilt", "still"):
            response = client.get(f"/api/sessions/{session_type}?limit=5")
            assert response.status_code == 200, session_type
