# Status — PicoBrew Pico Modernization

**Last updated:** 2026-12-02 (Phase 0 complete — CI green)
**Baseline:** `master` @ `36acae3`
**Companion docs:** `REVIEW.md` (findings) · `handoff.md` (orientation + invariants)

---

## Progress at a glance

| Track | % complete | State |
|---|---|---|
| **A** — OS/dependency modernization (Raspbian 10 → Bookworm, Py 3.9 → 3.11) | ~90% | Code done; every CI gate reproduced locally — matrix 3.9–3.11, 4 lint gates clean, deps resolve |
| **B** — React SPA + SQLite | ~70% coded / **partially verified** | App boots; the SPA loads with its assets; correctness bugs fixed and covered by tests |

**Latest:** **Phase 0 (unblock) is complete.** All six items are done and verified: the SPA loads with its assets (0.2), the bundle is built by CI and by the Dockerfile (0.3), the CI matrix installs the pinned deps (0.5), and all four lint gates report zero (0.6). Phase 1 (correctness) remains complete.

**The CI workflows have not been pushed, so "green" here means every gate CI runs was reproduced locally** — lint, `python -m pytest`, `pip download` resolution per Python version, and the SPA build. The macOS job in particular is unproven on GitHub.

---

## Phase 0 — Unblock

- [x] **0.1 — `init_db()` outside app context** — `app/__init__.py`
      Moved the `init_db()` call inside the `with app.app_context():` block. `db.py` resolves `BASE_PATH` through the `current_app` proxy, unbound outside an app context.
      *Verified:* `create_app()` succeeds; `python server.py` starts; 5 of 6 pytest collection errors gone.

- [x] **0.2 — SPA assets 404** — `frontend/vite.config.js`
      Set `base: '/static/react/'` so Vite emits `/static/react/assets/...`, then rebuild.
      *Verified:* `GET /` → 200; `GET /static/react/assets/index-rzGWC8NY.js` → 200; `GET /static/react/assets/index-B9C7cs23.css` → 200; `GET /static/react/manifest.webmanifest`, `registerSW.js`, `sw.js`, `icon-192.png`, `favicon.ico`, `robots.txt` → 200.
      *Also:* `index.html` now points at `/favicon.ico`, and `frontend/public/` gained `robots.txt`, `icon-192.png`, `icon-512.png`, `favicon.ico` — the PWA manifest referenced icons that did not exist.
      *Also:* `routes_frontend.index()` now falls back to the legacy Jinja dashboard when `app/static/react/index.html` is missing, so a source checkout without a build is a degraded server, not a dead one.
      *Local quirk:* the build only works from the real path `F:\Dev\picobrew_pico\frontend` — `C:\dev\picobrew_pico` is a junction, and Vite resolves `root` through the realpath while the HTML entry comes in through the junction, so `path.relative` yields an absolute path and Rollup rejects it.

- [x] **0.3 — build artifact is never produced** — `Dockerfile`, `.github/workflows/python-app.yml`
      *Decided (D4):* build it, don't commit it. `app/static/react/` is gitignored.
      *Dockerfile:* new `node:20-alpine` stage builds the SPA and `COPY --from=frontend-builder` drops the bundle into the image. The frontend is staged at `/build/frontend` so Vite's `../app/static/react` outDir resolves inside the stage — the first attempt staged it at `/build` and the bundle landed at `/app/static/react`, outside the stage.
      *CI:* a new `frontend` job (Node 20) builds the bundle, asserts `index.html` references `/static/react/assets/` — the regression gate for 0.2 — and uploads it as an artifact that every matrix job downloads before `pytest`.
      *Also:* `.dockerignore` now excludes `frontend/node_modules/`, `app/static/react/` and `.github/backup juba files/` (125 MB) from the build context.
      *Note:* the Dockerfile still clones `origin/master` before `COPY .`, but the clone only seeds `.git`; the source that ships is the build context, so in-flight work does ship.

- [x] **0.4 — `import mock` vs removed dependency** — `tests/unit/test_recipe_import.py`
      `requirements.txt` dropped `mock==5.1.0` (stdlib since 3.3) but the test still did `import mock`. Now `from unittest import mock`.
      *Verified:* `tests/unit/test_recipe_import.py` collects and passes.

- [x] **0.5 — CI matrix Python 3.7 cannot install deps** — `.github/workflows/python-app.yml`, `requirements.txt`
      The blocker was bigger than 3.7: **`webargs==9.2.0` does not exist on PyPI** — 9.x was never published, the latest is 8.7.1 — so *every* matrix job failed at install, not just the 3.7 one. Pinned `webargs==8.7.1`, the version the code actually runs against locally (it supports the `location='querystring'` kwarg the app uses).
      *The floor is 3.9, not 3.8:* `eventlet==0.40.0` and `MarkupSafe==3.0.1` both require `>=3.9`; `bleak==0.22.0` caps the range at `<3.13`. Matrix is now `['3.9', '3.10', '3.11']`.
      *Verified:* `pip download --python-version {3.9,3.10,3.11}` against the pinned requirements exits 0 for all three; 3.8 and 3.7 fail.
      *macOS:* `macOS-11` was removed from GitHub's runners in 2024 and `macos-13` was retired in Dec 2025. Replaced with `macos-15-intel` — the arm64 images (`macos-latest`, `macos-15`) do not ship x64 builds of Python 3.9/3.10 and `setup-python` cannot install them there.
      *Linux:* `ubuntu-latest` is now Ubuntu **26.04**, and `actions/python-versions` publishes no Python 3.9 x64 build for 26.04 — the 3.9 leg fails with *"The version '3.9' with architecture 'x64' was not found for Ubuntu 26.04"*. The Linux leg is pinned to `ubuntu-24.04` (which carries 3.9/3.10/3.11) and two extra `include:` legs keep `ubuntu-latest` covered for 3.10/3.11. *Found by running the workflow, not by reading it.*
      *Also:* the `actions/*` steps moved to their Node 24 majors — checkout v5, setup-python v6, setup-node v5, upload/download-artifact v5. Node 20 is deprecated on GitHub runners and every job was annotated for it.
      *Also:* `AGENTS.md` now documents Python 3.9–3.11.

- [x] **0.6 — lint failures in new files** — `app/main/db.py`, `app/main/routes_api.py`
      * W291/W293: **33** trailing-whitespace errors → **0** (`db.py` 31, `routes_api.py` 2)
      * E302: **16** missing-blank-line errors → **0** (all in `db.py`)
      * F824: **19** errors — not in the original tracker, but real: the unpinned `flake8` pulled a newer pyflakes that flags redundant `global` declarations. 13 `global` statements were removed across `routes_frontend.py`, `routes_tilt_api.py`, `routes_zymatic_api.py` and `session_parser.py`. Pyflakes itself reports them as "`global X` is unused: name is never assigned in scope" — read-only uses — so the removal is behaviour-preserving.
      *Verified:* all four CI lint gates report **0**.

---

## Phase 1 — Correctness ✅ COMPLETE

Every item below is verified by a test in `tests/functional/`. Run `pytest` to confirm.

- [x] **1.1 — Recipe edits destroy all steps** 🔴 — `app/main/recipe_parser.py`
      `self.steps = []` ran before `recipe.get('steps', self.steps)` was evaluated, so the fallback default was always the empty list — any update without a `steps` key wiped the recipe's steps and still returned `200 OK`.
      *Fix:* only rebuild the steps when the payload carries them (`incoming_steps is not None`); otherwise keep them.
      *Applied to all three recipe classes:* Pico `:344`, Zymatic `:73`, ZSeries `:197`.
      *Verified by:* `test_recipe_update_keeps_steps`, `test_recipe_rename_keeps_steps`, `test_recipe_steps_can_be_replaced`.

- [x] **1.2 — Archive/Sync button is a no-op** 🔴 — `frontend/src/pages/Recipes.jsx`
      `recipe_parser.py` gated the file move on a *name change*, so `PUT {is_archived: true}` moved nothing and never set `self.is_archived`.
      *Fix:* `update_recipe` now derives the archive state from the payload, writes the recipe, and moves it to the canonical path — reusing the existing owner, `sync_recipe()` (the same primitive the legacy `/sync_recipe` endpoint uses). The SPA now sends the toggled value (`is_archived: !recipe.is_archived`) instead of always `true`.
      *Also fixed:* the archive directory is now detected with `Path(file).parent.name == 'archive'` instead of `"/archive/" in str(file)`, which never matched on Windows (path separator).
      *Verified by:* `test_recipe_archive_moves_the_file`, `test_legacy_sync_recipe_still_works`.

- [x] **1.3 — Brew session history returns nothing** 🔴 — `app/main/db.py`, `app/main/model.py`
      `session_type` was declared `INTEGER` but brew sessions stored the ZSeries session kind (an int) while the query filters on the string `'brew'`; ferm/tilt/etc. only worked because `model.py` coerced them to strings.
      *Fix:* `session_type` is now `TEXT` and holds the session family; `model.py` sets `type='brew'` for brew sessions and an explicit `machine_type` for every session type. A one-line fixup migrates legacy integer rows to `'brew'`.
      *Verified by:* `test_brew_session_history_filters_by_type` (row stored with `session_type='brew'`, `machine_type='PicoBrew'`, and returned by `/api/sessions/brew`).

- [x] **1.4 — Session type contract mismatch** 🔴 — `app/main/routes_frontend.py`, `frontend/src/hooks/useSessions.js`
      The server expected `'iSpindel'`; the SPA sent `'ispindel'` → `418`. The SPA also rendered a Start/Stop button for brew sessions, which the server rejects.
      *Fix:* a single vocabulary — `config.py:resolve_session_type()` resolves any casing; `routes_frontend.py` and `routes_api.py` both use it. The SPA maps its own keys onto the server names. Start/Stop is hidden for brew (the device drives those). Unknown device → `404`; missing `active` flag → `400` (both were `500`).
      *Verified by:* `test_session_type_is_case_insensitive`, `test_session_type_accepts_server_spelling`, `test_session_start_rejects_unknown_device`, `test_session_start_rejects_brew`, `test_session_requires_active_flag`.

- [x] **1.5 — Socket.IO live updates never arrive** 🟠 — `frontend/src/hooks/useSocket.js`, `useSessions.js`
      The server emits `'brew_session_update|<uid>'` (one event per session); the SPA subscribed to the bare event name, so no live update ever arrived.
      *Fix:* the SPA subscribes to `'<event>|<uid>'` — the exact names the server emits. `useSocket` now binds and rebinds handlers when the event set changes instead of only on mount.
      *Verified by:* source-level assertion in the verification run (the server's emit sites and the SPA's subscription are checked against each other). *No browser test yet — worth adding when the SPA is reachable (0.2/0.3).*

- [x] **1.6 — Blocking `git fetch` in a GET handler** 🟠 — `app/main/routes_api.py`, `app/main/routes_server.py`
      `/api/system/about` ran `git fetch origin` per request — on an offline Pi that stalls for the full timeout on every About page load.
      *Fix:* the upstream sha is refreshed by a background thread and cached; requests answer from the cache immediately (`/api/system/about` now answers in ~0.2 s).
      *Also fixed:* git now runs as `git -C <repo>` instead of `cd <repo>; git` — the shell form broke on Windows and on paths containing spaces, and made the legacy `/about` page raise `500` (it already did on `master`; now it renders).
      *Verified by:* `test_about_api_answers_without_fetching`, `test_about_page_renders`.

- [x] **1.R — PR #1 review findings (8)** — fixed 2026-12-04
      - Session end no longer crashes for PicoStill, PicoFerm, iSpindel and Tilt: their parsers moved to `session_parser.py`, and all five session kinds end through `archive_completed_session()`.
      - Finished logs are **kept in the archive** and then stored in SQLite (`sessions.source_file`), so `dirty_sessions_since_clean`, `last_session_metadata` and `increment_session_id` keep counting new sessions.
      - `create_app()` runs `migrate_archived_sessions()`: archived logs the database does not hold yet (an upgraded install, or a failed insert) are imported once. `scripts/migrate_db.py` calls the same import.
      - `/api/sessions/active/<type>` sends `time_remaining` as seconds instead of failing on a `timedelta`.
      - Device update and delete skip null alias groups.
      - Pico recipe create answers `409` instead of overwriting an existing file, and `400` for a step location the Pico has no slot for; the recipe form offers only each brewer's locations.
      - The git refresh thread runs with an application context, so the upstream sha resolves.
      - `insert_session()` closes its connection when an insert fails (it held the write lock).
      *Verified by:* `tests/functional/test_session_archive.py`, `tests/functional/test_api_regressions.py`; 41 passed, 4 lint gates clean, SPA builds.

---

## Phase 2 — Feature parity gaps (`UPGRADE_PLAN.md` Part 4)

- [ ] **2.1 — Recipe step locations per machine type** 🔴 — `frontend/src/components/recipe/RecipeFormModal.jsx`
      Hardcoded `Mash/Boil/PassThru/Hop/Cool`. Valid vocabularies live in `app/main/model.py:10-38`:
      - Pico (`PICO_LOCATION`): `Prime, Mash, PassThru, Adjunct1-4`
      - Zymatic / ZSeries: `PassThru, Mash, Adjunct1-4, Pause`
      **3 of the 5 offered Pico values (`Boil`, `Hop`, `Cool`) are invalid** → recipe is created (201) then silently unparseable.
      *Also fix:* the "Download Template" payload (`Recipes.jsx`) ships `location: 'Boil'` → invalid. This is why `app/recipes/pico/recipe_template.json` errors on every boot.
      *Note:* `UPGRADE_PLAN.md` §4.3.2 describes `Heat 1` / `Hop 1-4` / `Wort` / `Water` — that vocabulary does **not** match the code. Plan is stale; code is authoritative.

- [ ] **2.2 — Pico recipe image upload → 128×64 mono bitmap** — `RecipeFormModal.jsx`
      No upload UI, no HTML5-canvas threshold/invert conversion to the OLED bitmap format.

- [ ] **2.3 — Zymatic / ZSeries recipe creation returns 501** — `app/main/routes_api.py`

- [ ] **2.4 — ZSeries integer recipe ID** — frontend must coerce `id` to Integer for ZSeries (string UUID for Pico/Zymatic).

- [ ] **2.5 — "All Recipes" tab only fetches Pico** — `frontend/src/pages/Recipes.jsx`

- [ ] **2.6 — `/api/settings` for `update_boot`, `tilt_monitoring`, `tilt_monitoring_interval`, OTA firmware** — `app/main/db.py` already has `get_setting`/`set_setting`; **no caller exists** except `scripts/migrate_all_to_db.py`.

---

## Phase 3 — Verification

- [x] 3.1 App boots (`create_app()` succeeds, `python server.py` starts)
- [x] 3.2 `pytest` collects and runs — **32 passed, 1 skipped** (`python -m pytest`)
      The Windows-only failure of `test_epoch_millis_converter` is now a **skip, not a failure**: converting epoch 0 to local time raises `OSError` inside `dateutil.tz.tzlocal()` because Windows `time.localtime()` cannot represent pre-1970 timestamps (pre-existing; fails identically on `master`). The boundary case is skipped on Windows only, and a representative post-1970 conversion (`1600000000000`) is now asserted on every platform.
- [x] 3.3 CI gates clean — matrix is 3 Python × 3 OS; all 4 lint gates report 0; dependency resolution verified for 3.9/3.10/3.11
      *Also fixed:* `docker-image.yml` **failed on every PR** — the `build` job read `tags: ${{ steps.prep.outputs.tags }}` but only the `build-push` job defines a `prep` step. The tag was removed from the PR build (it is never pushed), `::set-output` was replaced with `$GITHUB_OUTPUT`, and `setup-qemu-action` / `setup-buildx-action` were pinned to `@v3` instead of the moving `@master`.
      *Verified:* `actionlint` (run via Docker) reports **0 issues** across both workflow files.
      *Verified on GitHub:* upstream PR **chiefwigms/picobrew_pico#392**, opened from a fork because the pushing account has no write access to upstream. The upstream repo gates workflow runs from outside contributors, so the identical workflow definitions were run on the fork: **`Python Application` 12/12 jobs green** (the SPA job plus 3.9/3.10/3.11 on ubuntu-24.04, ubuntu-latest, macos-15-intel and windows-latest), and **`Build and (optionally Push) Docker Images` green** for linux/amd64, linux/arm64 and linux/arm/v7. The upstream run needs a maintainer to approve it.
- [ ] 3.4 Create → edit → archive → un-archive a Pico recipe; steps survive all four — **covered by tests now** (`tests/functional/test_api_recipes.py`)
- [ ] 3.5 Create a Zymatic and a ZSeries recipe end-to-end; ZSeries ID is an integer
- [x] 3.6 A completed brew session appears in History — covered by `tests/functional/test_api_sessions.py`
- [x] 3.7 Start/Stop works for ferm, tilt, iSpindel, still — covered by `tests/functional/test_api_sessions.py`
- [ ] 3.8 Live graph updates arrive via WebSocket — *code path fixed; needs a browser once the SPA loads*
- [ ] 3.9 Recipe image upload → 128×64 mono bitmap reaches the Pico OLED
- [x] 3.10 `docker build` → image whose `/` serves a working UI
      *Verified:* `docker build -t picobrew-pico:phase0 .` succeeds (the bundle in the image is the one built by the node stage). The container serves `/` → 200, `/static/react/assets/index-rzGWC8NY.js` → 200 (500 KB), `/static/react/assets/index-B9C7cs23.css` → 200, plus `manifest.webmanifest`, `registerSW.js`, `sw.js`, `workbox-*.js`, `favicon.ico`, `icon-192.png`, `icon-512.png`, `robots.txt` → 200, and `/api/devices`, `/api/recipes/pico`, `/api/sessions/brew` → 200.
- [ ] 3.11 SD-card swap to Bookworm + `brewpi.service` autostart (physical; `MIGRATION_RUNBOOK.md`)
- [ ] 3.12 Smoke test on the Pi: Tilt scan, iSpindel scan, reboot survival, no ERROR-level journal entries
- [ ] **3.13 — SPA client routes 404 on a hard reload** 🟠 — *found while verifying 0.2*
      Flask serves the SPA only at `/`. The SPA's own client routes (`/recipes`, `/history`, `/settings`, `/support`) therefore return **404** on a direct load or a refresh, and `/devices` + `/about` are shadowed by the legacy Jinja pages of the same name. The SPA's `Sidebar.jsx` / `BottomNav.jsx` link to all of them.
      *Constraint:* device-facing URLs live **outside** `/API/` — `/Vendors/input.cshtml` (GET/POST/PUT) and `/firmware/{picoferm,picostill,zseries}/<file>` (GET). A catch-all must not swallow them; unknown device URLs must keep returning 404 (frozen contract).
      *Related to D2.*

### New test files

| File | Covers |
|---|---|
| `tests/functional/test_api_recipes.py` | 1.1, 1.2 — steps preservation, archive/un-archive, legacy `/sync_recipe` |
| `tests/functional/test_api_sessions.py` | 1.3, 1.4 — brew history filter, session-type casing, error codes |
| `tests/functional/test_api_system.py` | 1.6 — `/api/system/about` non-blocking, `/about` renders |

All three create and clean up their own fixtures; none depend on locally installed recipes.

---

## Phase 4 — Open decisions (need a human)

- [ ] **D1 — Source of truth for recipes/devices: JSON files or SQLite?**
      Currently three stores: JSON files (read/written by the API), `config.yaml` (device aliases), and DB `recipes`/`devices` tables (written only by `scripts/migrate_all_to_db.py`, **never read by the app**).
      *If SQLite wins:* rewrite `routes_api.py` against `db.py`; JSON paths become import/export only.
      *If JSON wins:* drop the unused tables from `db.py` and keep the DB sessions-only.
- [ ] **D2 — Which UI is canonical?** Legacy Jinja routes are still fully live (`/pico_recipes`, `/zseries_recipes`, `/brew_history`, `/setup`, …). Retiring them is a product decision, not a technical one.
- [ ] **D3 — Auth for `/api/*`?** `POST /api/system/{shutdown,restart,setup}` are open and `CORS_ORIGINS` defaults to `'*'` (`app/__init__.py`). Not a regression (legacy `/setup` had the same exposure), but the new API is scriptable and reachable cross-origin from any page the user visits.
- [x] **D4 — Commit `app/static/react/` or build in CI?** → **Build in CI and in the Dockerfile.** The bundle is a build artifact; committing it would put a stale ~500 KB blob in git history. `app/static/react/` is gitignored and produced by the CI `frontend` job and the Dockerfile's node stage.

---

## Phase 5 — Repo hygiene

- [ ] **5.1 — Delete `.github/backup juba files/`** (125 MB, 429 files) — full repo duplicate incl. 12 MB PDFs, untracked. One `git add .` commits 125 MB. Use a branch/tag instead.
- [ ] **5.2 — `id_ed25519.pub`** at repo root — move or document.
- [ ] **5.3 — Rewrite `ARCHITECTURE.md`** — still describes `master` ("Frontend: Vanilla JS", "Data: JSON files"). Must cover the React SPA + SQLite.
- [ ] **5.4 — Repair `UPGRADE_PLAN.md:269-274`** — a paragraph is spliced mid-sentence between "The networking" and "configuration forms are completely missing."
- [x] **5.5 — Update `AGENTS.md`** — "tested 3.7–3.11" is no longer true. Now documents Python 3.9–3.11 (the real floor), the four lint gates, `python -m pytest`, the SPA build, the CI matrix and the Windows-only test skip.
- [ ] **5.6 — Decide the fate of `db.py`'s dead tables** — depends on D1.
- [x] **5.7 — `app/picobrew.db` gitignored** — the app creates it on every run.

---

## Definition of done

Track A + Track B are complete when:

1. `python server.py` boots on Raspberry Pi OS 64-bit Bookworm / Python 3.11 with autostart via `brewpi.service`.
2. `pytest` is green and CI is green on every matrix entry.
3. The React SPA loads and every page works against the live API.
4. Recipe create / edit / archive / un-archive round-trips for Pico, Zymatic, and ZSeries without losing steps.
5. Brew, fermentation, still, Tilt, and iSpindel sessions all appear in History with live graphs.
6. The legacy Jinja UI is either retired or explicitly documented as a supported parallel surface.
