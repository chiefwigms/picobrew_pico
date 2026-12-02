import time

from app import create_app

flask_app = create_app("tests/functional/config.test.yaml")


def test_about_api_answers_without_fetching():
    """
    GIVEN the about API
    WHEN it is requested
    THEN it must answer promptly - the upstream sha is refreshed in the
         background and must never block the request
    """
    with flask_app.test_client() as client:
        started = time.time()
        response = client.get("/api/system/about")
        elapsed = time.time() - started

        assert response.status_code == 200
        assert elapsed < 5, f"took {elapsed:.1f}s"

        payload = response.get_json()
        assert "git_version" in payload
        assert "latest_git_sha" in payload
        assert "local_changes" in payload


def test_about_page_renders():
    """
    GIVEN the legacy about page
    WHEN it is requested
    THEN it must render - git failures must not break the page
    """
    with flask_app.test_client() as client:
        response = client.get("/about")
        assert response.status_code == 200
