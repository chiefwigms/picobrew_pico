import sys
import os
from pathlib import Path

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from app.main.config import MachineType, SessionType
from app.main.db import insert_session
from app.main.session_parser import (
    list_session_files,
    brew_archive_sessions_path,
    ferm_archive_sessions_path,
    still_archive_sessions_path,
    iSpindel_archive_sessions_path,
    tilt_archive_sessions_path,
    parse_brew_session,
    parse_ferm_session,
    parse_still_session,
    parse_iSpindel_session,
    parse_tilt_session
)

def migrate():
    print("Starting database migration...")
    app = create_app()
    with app.app_context():
        # Migrate Brew Sessions
        print("Migrating brew sessions...")
        files = list_session_files(brew_archive_sessions_path())
        for f in files:
            try:
                session = parse_brew_session(f)
                if session:
                    insert_session(session)
            except Exception as e:
                print(f"Error parsing {f}: {e}")
                
        # Migrate Ferm Sessions
        print("Migrating ferm sessions...")
        files = list_session_files(ferm_archive_sessions_path())
        for f in files:
            try:
                session = parse_ferm_session(f)
                if session:
                    session['type'] = SessionType.PICOFERM.value
                    insert_session(session)
            except Exception as e:
                print(f"Error parsing {f}: {e}")
                
        # Migrate Still Sessions
        print("Migrating still sessions...")
        files = list_session_files(still_archive_sessions_path())
        for f in files:
            try:
                session = parse_still_session(f)
                if session:
                    session['type'] = SessionType.PICOSTILL.value
                    insert_session(session)
            except Exception as e:
                print(f"Error parsing {f}: {e}")
                
        # Migrate iSpindel Sessions
        print("Migrating iSpindel sessions...")
        files = list_session_files(iSpindel_archive_sessions_path())
        for f in files:
            try:
                session = parse_iSpindel_session(f)
                if session:
                    session['type'] = SessionType.ISPINDEL.value
                    insert_session(session)
            except Exception as e:
                print(f"Error parsing {f}: {e}")
                
        # Migrate Tilt Sessions
        print("Migrating Tilt sessions...")
        files = list_session_files(tilt_archive_sessions_path())
        for f in files:
            try:
                session = parse_tilt_session(f)
                if session:
                    session['type'] = SessionType.TILT.value
                    insert_session(session)
            except Exception as e:
                print(f"Error parsing {f}: {e}")

    print("Migration complete!")

if __name__ == "__main__":
    migrate()
