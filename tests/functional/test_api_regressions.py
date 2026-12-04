import json
from pathlib import Path
from threading import Thread

from app import create_app
from app.main import routes_server
from app.main.config import base_path

flask_app = create_app("tests/functional/config.test.yaml")

BASE_PATH = Path(flask_app.config["BASE_PATH"])
RECIPES = BASE_PATH / "app" / "recipes" / "pico"
CONFIG = BASE_PATH / "config.yaml"


def test_creating_a_recipe_never_overwrites_an_existing_one():
    """
    GIVEN a Pico recipe
    WHEN another recipe is created with the same name
    THEN the second request must be refused and the first recipe kept
    """
    name = "RegressionDuplicateRecipe"
    path = RECIPES / f"{name}.json"
    body = {"name": name, "notes": "", "abv": 5.0, "ibu": 30, "image": "",
            "steps": [{"name": "Mash", "location": "Mash", "temperature": 152,
                       "step_time": 60, "drain_time": 0}]}
    try:
        with flask_app.test_client() as client:
            first = client.post("/api/recipes/pico", json=body)
            assert first.status_code == 201
            original_id = json.loads(path.read_text())["id"]

            second = client.post("/api/recipes/pico", json={**body, "notes": "replacement"})
            assert second.status_code == 409
            assert json.loads(path.read_text())["id"] == original_id
    finally:
        if path.exists():
            path.unlink()


def test_device_delete_skips_machine_types_without_devices():
    """
    GIVEN a configuration where a machine type has no devices (a null alias group)
    WHEN a device of another machine type is deleted
    THEN the request must succeed
    """
    original = CONFIG.read_text() if CONFIG.exists() else None
    original_server_config = flask_app.config["SERVER_CONFIG"]
    CONFIG.write_text("aliases:\n  Zymatic:\n  PicoBrew:\n    regressionpico: RegressionPico\n")
    try:
        with flask_app.test_client() as client:
            response = client.delete("/api/devices/regressionpico", json={"machine_type": "PicoBrew"})
            assert response.status_code == 204, response.get_data(as_text=True)
    finally:
        if original is None:
            CONFIG.unlink()
        else:
            CONFIG.write_text(original)
        flask_app.config.update(SERVER_CONFIG=original_server_config)


def test_git_refresh_runs_with_an_application_context(monkeypatch):
    """
    GIVEN the background refresh of the upstream sha
    WHEN it runs on its own thread
    THEN git must be able to resolve the repository through the application
    """
    def fake_git(*args, timeout=30):
        base_path()  # raises outside an application context
        return "abc1234"

    monkeypatch.setattr(routes_server, "git", fake_git)
    worker = Thread(target=routes_server._refresh_git_upstream, args=(flask_app,))
    worker.start()
    worker.join(timeout=10)
    assert routes_server._git_upstream["sha"] == "abc1234"


def test_creating_a_pico_recipe_rejects_unsupported_step_locations():
    """
    GIVEN a Pico recipe with a step location the Pico has no slot for
    WHEN it is created
    THEN the request must be refused and nothing written
    """
    name = "RegressionBoilRecipe"
    path = RECIPES / f"{name}.json"
    body = {"name": name, "steps": [{"name": "Boil", "location": "Boil", "temperature": 207,
                                     "step_time": 60, "drain_time": 0}]}
    try:
        with flask_app.test_client() as client:
            response = client.post("/api/recipes/pico", json=body)
            assert response.status_code == 400
            assert not path.exists()
    finally:
        if path.exists():
            path.unlink()
