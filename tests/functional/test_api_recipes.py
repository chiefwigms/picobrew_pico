import json
from pathlib import Path

from app import create_app

flask_app = create_app("tests/functional/config.test.yaml")

RECIPES = Path(flask_app.config["BASE_PATH"]) / "app" / "recipes" / "pico"
ARCHIVE = RECIPES / "archive"

# Unique names so the test never touches a real recipe.
RECIPE_NAME = "Phase1TestRecipe"
RENAMED_RECIPE_NAME = "Phase1TestRecipeRenamed"

STEPS = [
    {
        "name": "Mash In",
        "location": "Mash",
        "temperature": 152,
        "step_time": 60,
        "drain_time": 0,
    },
    {
        "name": "Mash Out",
        "location": "Mash",
        "temperature": 168,
        "step_time": 30,
        "drain_time": 0,
    },
]


def cleanup():
    for name in (RECIPE_NAME, RENAMED_RECIPE_NAME):
        for path in (RECIPES / f"{name}.json", ARCHIVE / f"{name}.json"):
            if path.exists():
                path.unlink()


def create_recipe(client):
    cleanup()
    response = client.post(
        "/api/recipes/pico",
        json={
            "name": RECIPE_NAME,
            "notes": "test recipe",
            "abv": 5.0,
            "ibu": 30,
            "image": "",
            "steps": STEPS,
        },
    )
    assert response.status_code == 201
    return response.get_json()["id"]


def steps_on_disk():
    """The steps as stored on disk, wherever the recipe currently lives."""
    for name in (RECIPE_NAME, RENAMED_RECIPE_NAME):
        for path in (RECIPES / f"{name}.json", ARCHIVE / f"{name}.json"):
            if path.exists():
                return json.loads(path.read_text())["steps"]
    return None


def listed_recipes(client):
    recipes = client.get("/api/recipes/pico").get_json()
    return {r.get("name"): r for r in recipes if r}


def test_recipe_update_keeps_steps():
    """
    GIVEN a recipe with steps
    WHEN it is updated with a payload that does not carry steps
    THEN the steps must survive the update
    """
    with flask_app.test_client() as client:
        recipe_id = create_recipe(client)
        try:
            assert len(steps_on_disk()) == len(STEPS)

            response = client.put(
                f"/api/recipes/pico/{recipe_id}", json={"is_archived": True}
            )
            assert response.status_code == 200
            assert len(steps_on_disk()) == len(STEPS)
        finally:
            cleanup()


def test_recipe_rename_keeps_steps():
    """
    GIVEN a recipe with steps
    WHEN it is renamed
    THEN the steps must survive the rename
    """
    with flask_app.test_client() as client:
        recipe_id = create_recipe(client)
        try:
            response = client.put(
                f"/api/recipes/pico/{recipe_id}", json={"name": RENAMED_RECIPE_NAME}
            )
            assert response.status_code == 200
            assert len(steps_on_disk()) == len(STEPS)
            assert (RECIPES / f"{RENAMED_RECIPE_NAME}.json").exists()
        finally:
            cleanup()


def test_recipe_archive_moves_the_file():
    """
    GIVEN a recipe in the synced directory
    WHEN it is archived and then un-archived
    THEN the file must move to the archive directory and back
    """
    with flask_app.test_client() as client:
        recipe_id = create_recipe(client)
        try:
            assert (RECIPES / f"{RECIPE_NAME}.json").exists()

            response = client.put(
                f"/api/recipes/pico/{recipe_id}", json={"is_archived": True}
            )
            assert response.status_code == 200
            assert (ARCHIVE / f"{RECIPE_NAME}.json").exists()
            assert not (RECIPES / f"{RECIPE_NAME}.json").exists()
            assert listed_recipes(client)[RECIPE_NAME]["is_archived"] is True
            assert len(steps_on_disk()) == len(STEPS)

            response = client.put(
                f"/api/recipes/pico/{recipe_id}", json={"is_archived": False}
            )
            assert response.status_code == 200
            assert (RECIPES / f"{RECIPE_NAME}.json").exists()
            assert not (ARCHIVE / f"{RECIPE_NAME}.json").exists()
            assert listed_recipes(client)[RECIPE_NAME]["is_archived"] is False
        finally:
            cleanup()


def test_recipe_steps_can_be_replaced():
    """
    GIVEN a recipe with steps
    WHEN it is updated with an explicit list of steps
    THEN the stored steps must be the ones from the payload
    """
    with flask_app.test_client() as client:
        recipe_id = create_recipe(client)
        try:
            response = client.put(
                f"/api/recipes/pico/{recipe_id}", json={"steps": STEPS[:1]}
            )
            assert response.status_code == 200
            assert len(steps_on_disk()) == 1
        finally:
            cleanup()


def test_legacy_sync_recipe_still_works():
    """
    GIVEN a recipe
    WHEN the legacy /sync_recipe endpoint is used to toggle the archive state
    THEN the file must move between the synced and archive directories
    """
    with flask_app.test_client() as client:
        recipe_id = create_recipe(client)
        try:
            response = client.post(
                f"/sync_recipe?recipe_type=pico&recipe_id={recipe_id}"
            )
            assert response.status_code == 204
            assert (ARCHIVE / f"{RECIPE_NAME}.json").exists()
            assert not (RECIPES / f"{RECIPE_NAME}.json").exists()
        finally:
            cleanup()
