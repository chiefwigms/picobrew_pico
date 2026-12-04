import sqlite3
import json
from pathlib import Path
from flask import current_app
from .config import base_path


def get_db_path():
    return base_path() / 'app' / 'picobrew.db'


def get_db():
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    db_path = get_db_path()
    # Create directory if it doesn't exist
    db_path.parent.mkdir(parents=True, exist_ok=True)

    conn = get_db()
    c = conn.cursor()

    # Existing sessions table
    c.execute('''
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uid TEXT NOT NULL,
            machine_type TEXT,
            session_type TEXT,
            name TEXT,
            alias TEXT,
            date TEXT,
            end_date TEXT,
            data TEXT,
            graph TEXT,
            recovery TEXT,
            time_left INTEGER
        )
    ''')

    # Sessions written before session_type held the session family stored the
    # ZSeries session kind (an integer) instead. Those rows are brew sessions.
    c.execute("UPDATE sessions SET session_type='brew' WHERE typeof(session_type)='integer'")

    # source_file names the archived JSON log a row was built from, so the
    # archive import on startup can skip sessions that are already stored.
    columns = [row['name'] for row in c.execute('PRAGMA table_info(sessions)').fetchall()]
    if 'source_file' not in columns:
        c.execute('ALTER TABLE sessions ADD COLUMN source_file TEXT')
    c.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_source_file '
              'ON sessions(session_type, source_file) WHERE source_file IS NOT NULL')

    # Devices table
    c.execute('''
        CREATE TABLE IF NOT EXISTS devices (
            uid TEXT PRIMARY KEY,
            machine_type TEXT NOT NULL,
            alias TEXT,
            ip_address TEXT,
            alt_firmware INTEGER DEFAULT 0
        )
    ''')

    # Recipes table
    c.execute('''
        CREATE TABLE IF NOT EXISTS recipes (
            id TEXT PRIMARY KEY,
            machine_type TEXT NOT NULL,
            name TEXT NOT NULL,
            notes TEXT,
            abv REAL,
            ibu INTEGER,
            image TEXT,
            steps TEXT,
            is_archived INTEGER DEFAULT 0
        )
    ''')

    # Settings table
    c.execute('''
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        )
    ''')

    # Indexes for fast querying
    c.execute('CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_sessions_machine_type ON sessions(machine_type)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date DESC)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_recipes_machine_type ON recipes(machine_type)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_recipes_is_archived ON recipes(is_archived)')

    conn.commit()
    conn.close()


def insert_session(session_dict):
    conn = get_db()
    c = conn.cursor()

    date_str = session_dict['date'].isoformat() if session_dict.get('date') else None
    end_date_str = session_dict['end_date'].isoformat() if session_dict.get('end_date') else None

    data_str = json.dumps(session_dict.get('data', []))
    graph_str = json.dumps(session_dict.get('graph', {}))

    try:
        _insert_session_row(c, session_dict, date_str, end_date_str, data_str, graph_str)
        conn.commit()
    finally:
        # a failed insert must not leave the connection holding the write lock
        conn.close()


def _insert_session_row(c, session_dict, date_str, end_date_str, data_str, graph_str):
    c.execute('''
        INSERT INTO sessions (
            uid, machine_type, session_type, name, alias,
            date, end_date, data, graph, recovery, time_left, source_file
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        session_dict.get('uid'),
        session_dict.get('machine_type') or session_dict.get('type'),
        session_dict.get('type'),
        session_dict.get('name'),
        session_dict.get('alias', ''),
        date_str,
        end_date_str,
        data_str,
        graph_str,
        session_dict.get('recovery'),
        session_dict.get('timeLeft'),
        session_dict.get('source_file')
    ))


def get_session_source_files(session_type):
    """Names of the archived session logs already stored for a session type."""
    conn = get_db()
    rows = conn.execute('SELECT source_file FROM sessions WHERE session_type = ? AND source_file IS NOT NULL',
                        (session_type,)).fetchall()
    conn.close()
    return {row['source_file'] for row in rows}


def get_paginated_sessions(session_type=None, uid=None, offset=0, limit=10):
    conn = get_db()
    c = conn.cursor()

    query = "SELECT id, uid, machine_type, session_type as type, name, alias, date, end_date, graph FROM sessions WHERE 1=1"
    params = []

    if session_type is not None:
        query += " AND session_type = ?"
        params.append(session_type)

    if uid:
        query += " AND uid = ?"
        params.append(uid)

    query += " ORDER BY date DESC"

    if limit is not None:
        query += " LIMIT ? OFFSET ?"
        params.extend([limit, offset])

    c.execute(query, params)
    rows = c.fetchall()

    sessions = []
    import dateutil.parser
    for row in rows:
        session = dict(row)
        # Parse dates back to datetime objects
        if session['date']:
            session['date'] = dateutil.parser.isoparse(session['date'])
        if session['end_date']:
            session['end_date'] = dateutil.parser.isoparse(session['end_date'])

        # Parse graph JSON
        if session['graph']:
            try:
                session['graph'] = json.loads(session['graph'])
            except:
                pass

        sessions.append(session)

    conn.close()
    return sessions


def get_session_by_id(session_id):
    conn = get_db()
    c = conn.cursor()
    c.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
    row = c.fetchone()
    conn.close()

    if not row:
        return None

    session = dict(row)
    import dateutil.parser
    if session['date']:
        session['date'] = dateutil.parser.isoparse(session['date'])
    if session['end_date']:
        session['end_date'] = dateutil.parser.isoparse(session['end_date'])
    if session['data']:
        try:
            session['data'] = json.loads(session['data'])
        except:
            pass
    if session['graph']:
        try:
            session['graph'] = json.loads(session['graph'])
        except:
            pass

    return session


# --- Recipes ---
def get_all_recipes():
    conn = get_db()
    c = conn.cursor()
    c.execute("SELECT * FROM recipes")
    rows = c.fetchall()
    conn.close()

    recipes = []
    for row in rows:
        recipe = dict(row)
        if recipe['steps']:
            try:
                recipe['steps'] = json.loads(recipe['steps'])
            except:
                pass
        recipe['is_archived'] = bool(recipe['is_archived'])
        recipes.append(recipe)
    return recipes


def get_recipes_by_type(machine_type, archived=None):
    conn = get_db()
    c = conn.cursor()
    query = "SELECT * FROM recipes WHERE machine_type = ?"
    params = [machine_type]
    if archived is not None:
        query += " AND is_archived = ?"
        params.append(1 if archived else 0)
    c.execute(query, params)
    rows = c.fetchall()
    conn.close()

    recipes = []
    for row in rows:
        recipe = dict(row)
        if recipe['steps']:
            try:
                recipe['steps'] = json.loads(recipe['steps'])
            except:
                pass
        recipe['is_archived'] = bool(recipe['is_archived'])
        recipes.append(recipe)
    return recipes


def get_recipe_by_id(recipe_id):
    conn = get_db()
    c = conn.cursor()
    c.execute("SELECT * FROM recipes WHERE id = ?", (recipe_id,))
    row = c.fetchone()
    conn.close()
    if not row:
        return None
    recipe = dict(row)
    if recipe['steps']:
        try:
            recipe['steps'] = json.loads(recipe['steps'])
        except:
            pass
    recipe['is_archived'] = bool(recipe['is_archived'])
    return recipe


def upsert_recipe(recipe_dict):
    conn = get_db()
    c = conn.cursor()

    steps_str = json.dumps(recipe_dict.get('steps', [])) if isinstance(recipe_dict.get('steps'), (list, dict)) else recipe_dict.get('steps', '[]')
    is_archived = 1 if recipe_dict.get('is_archived') else 0

    c.execute('''
        INSERT INTO recipes (id, machine_type, name, notes, abv, ibu, image, steps, is_archived)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            machine_type=excluded.machine_type,
            name=excluded.name,
            notes=excluded.notes,
            abv=excluded.abv,
            ibu=excluded.ibu,
            image=excluded.image,
            steps=excluded.steps,
            is_archived=excluded.is_archived
    ''', (
        recipe_dict.get('id'),
        recipe_dict.get('machine_type'),
        recipe_dict.get('name'),
        recipe_dict.get('notes'),
        recipe_dict.get('abv'),
        recipe_dict.get('ibu'),
        recipe_dict.get('image'),
        steps_str,
        is_archived
    ))
    conn.commit()
    conn.close()


def delete_recipe(recipe_id):
    conn = get_db()
    c = conn.cursor()
    c.execute("DELETE FROM recipes WHERE id = ?", (recipe_id,))
    conn.commit()
    conn.close()


# --- Devices ---
def get_all_devices():
    conn = get_db()
    c = conn.cursor()
    c.execute("SELECT * FROM devices")
    rows = c.fetchall()
    conn.close()

    devices = []
    for row in rows:
        device = dict(row)
        device['alt_firmware'] = bool(device['alt_firmware'])
        devices.append(device)
    return devices


def get_device_by_uid(uid):
    conn = get_db()
    c = conn.cursor()
    c.execute("SELECT * FROM devices WHERE uid = ?", (uid,))
    row = c.fetchone()
    conn.close()
    if not row:
        return None
    device = dict(row)
    device['alt_firmware'] = bool(device['alt_firmware'])
    return device


def upsert_device(device_dict):
    conn = get_db()
    c = conn.cursor()
    alt_firmware = 1 if device_dict.get('alt_firmware') else 0

    c.execute('''
        INSERT INTO devices (uid, machine_type, alias, ip_address, alt_firmware)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(uid) DO UPDATE SET
            machine_type=excluded.machine_type,
            alias=excluded.alias,
            ip_address=excluded.ip_address,
            alt_firmware=excluded.alt_firmware
    ''', (
        device_dict.get('uid'),
        device_dict.get('machine_type'),
        device_dict.get('alias'),
        device_dict.get('ip_address'),
        alt_firmware
    ))
    conn.commit()
    conn.close()


def delete_device(uid):
    conn = get_db()
    c = conn.cursor()
    c.execute("DELETE FROM devices WHERE uid = ?", (uid,))
    conn.commit()
    conn.close()


# --- Settings ---
def get_setting(key, default=None):
    conn = get_db()
    c = conn.cursor()
    c.execute("SELECT value FROM settings WHERE key = ?", (key,))
    row = c.fetchone()
    conn.close()
    if not row:
        return default
    try:
        return json.loads(row['value'])
    except:
        return row['value']


def set_setting(key, value):
    conn = get_db()
    c = conn.cursor()
    value_str = json.dumps(value)
    c.execute('''
        INSERT INTO settings (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value
    ''', (key, value_str))
    conn.commit()
    conn.close()
