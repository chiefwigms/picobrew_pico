import os
import sys

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
from app.main.session_parser import migrate_archived_sessions  # noqa: E402


def migrate():
    """Import archived JSON session logs into the history database.

    The server runs the same import on every start, so this script is only
    needed to import without starting the server. Sessions already stored are
    skipped, so it is safe to run more than once.
    """
    print("Starting database migration...")
    app = create_app()
    with app.app_context():
        imported = migrate_archived_sessions()
    print(f"Migration complete: {imported} new session(s) imported.")


if __name__ == "__main__":
    migrate()
