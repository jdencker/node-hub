# Node Hub

[![CI](https://github.com/jdencker/node-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/jdencker/node-hub/actions/workflows/ci.yml)

Central hub for a fleet of Raspberry Pi sensor nodes ([`atlas-scientific-sensor-pi-api`](https://github.com/jdencker/atlas-scientific-sensor-pi-api)).
Each node exposes its Atlas Scientific EZO probes (pH, RTD temperature) over a small
HTTP API; the hub polls the fleet, owns all naming and role mapping, records
time-series measurements in Postgres, and serves a React dashboard for live
monitoring and hardware control (LED flash, device recovery, node reboot).

[![Node Hub interactive demo dashboard](docs/node-hub-demo.png)](docs/node-hub-demo.png)

## Architecture

```
                                   ┌─────────────────────── docker compose (node-hub) ──┐
Browser ──:3003 dev / :80 prod ──► │  frontend   nginx: static React SPA                │
                                   │     │       └── /api/* ──► proxy (strips /api)     │
                                   │     ▼                                              │
                                   │  backend    FastAPI hub  ──────► db  postgres:18   │
                                   │     │       APScheduler polls the fleet            │
                                   └─────┼──────────────────────────────────────────────┘
                                         │  LAN (bridge-NAT)
                            ┌────────────┴─────────────┐
                        A-Node :8000               B-Node :8000        ...
                     (Pi + EZO probes)          (Pi + EZO probes)
```

Design decisions worth knowing:

- **Nodes are stateless and serial-keyed.** A node reports whatever is physically
  on its USB bus, addressed by FTDI serial. The hub's database owns the
  serial → role (`PH`, `RTD1-3`) mapping and all friendly names.
- **OFFLINE is the hub's inference.** An unplugged device is simply *absent* from
  a node's report; the node never fabricates an OFFLINE record. A device that is
  present but unresponsive comes back as `status: "ERROR"` with a null reading
  (error-as-data, HTTP 200). 404 means exactly "serial not on the bus".
- **Same-origin UI, no CORS layer.** nginx serves the SPA and reverse-proxies
  `/api` to the backend (the vite dev server mirrors this), so every browser
  path is same-origin by construction — the hub runs no CORS middleware at all,
  and no API host is baked into the bundle. The stack runs unchanged on any
  Docker host.
- **Trusted-LAN boundary.** Node Hub is designed for a private LAN or VPN, not
  direct exposure to an untrusted network. `X-App-Client` is a soft browser
  mutation gate, not user authentication; the optional node API key
  authenticates hub-to-node control requests.
- **Stable error boundaries.** Node failures arrive as
  `{"status": "fail", "code": ..., "message": ...}`. The hub validates that
  contract, translates node codes into its own HTTP statuses, and returns a
  consistent `{"code": ..., "detail": ...}` envelope to the UI. Unreachable
  nodes become 503 responses.

## Quick start

Prereqs: Docker with Compose ≥ 2.24 (for the prod overlay's `!override`) —
nothing else; Python/Node are only needed for [development](#development).

```bash
# 1. Configure — one file holds all runtime settings
cp .env.example .env               # then set NODE_HUB_DATABASE_PASSWORD

# 2. Run (builds all images)
make up                            # dev: UI on http://localhost:3003
make up-prod                       # prod: UI on :80, restart policies

# 3. Stop
make down                          # keep data
make wipe                          # drop the Postgres volume — full reset + reseed
```

On first boot against a fresh volume, Alembic applies every schema migration
before the API starts. The application then seeds one row per node in
`NODE_HUB_BOOTSTRAP_NODE_NAMES` with empty sensor slots.

### Interactive demo (no hardware required)

The frontend includes a fixture-backed demo transport for portfolio review. It
uses the production UI with a simulated fleet: one online node, one unreachable
node, and one unconfigured node. Configuration, autoconfiguration, device
controls, history, and backup workflows are interactive; demo state resets when
the page reloads. A persistent banner makes it clear that no hardware commands
are being sent.

```bash
npm ci --prefix frontend
npm run dev:demo --prefix frontend       # http://localhost:3003
npm run build:demo --prefix frontend     # static output: frontend/demo-build
```

Demo mode is a build-time API-transport substitution. The normal production
bundle contains the real HTTP client and no fixture data; UI changes are shared
by both builds.

### First-boot fleet setup

Point the seeded nodes at real devices. Easiest in the UI: **Settings →
Fleet**, save each node's address, then **Autoconfigure** (maps every
connected device to a free role slot). Unconfigured nodes on the dashboard
also offer a "Configure node address" shortcut. Or via curl — mutating hub
routes require the `X-App-Client` header:

```bash
# 1. Where does each node live? (IPv4:port)
curl -X PATCH http://localhost:8000/config/nodes/A-Node \
     -H "Content-Type: application/json" -H "X-App-Client: sensor-hub" \
     -d '{"network_address":"10.0.0.50:8000"}'

# 2. Map whatever is plugged in to role slots (PH / RTD1-3), hub-side
curl -X POST http://localhost:8000/control/nodes/A-Node/autoconfigure \
     -H "X-App-Client: sensor-hub"

# 3. Optional: recording cadence (minutes; persists in the DB thereafter)
curl -X PUT http://localhost:8000/scheduling/interval/recording/1 \
     -H "X-App-Client: sensor-hub"
```

## Configuration

Everything lives in one root `.env` (see [`.env.example`](.env.example) for
the full annotated list, all under the `NODE_HUB_` namespace):

| Setting group | Examples | Notes |
|---|---|---|
| Database | `NODE_HUB_DATABASE_PASSWORD` (required) | Compose reads the same values to initialize Postgres *and* feed the backend, so they can't drift. |
| Fleet manifest | `NODE_HUB_BOOTSTRAP_NODE_NAMES` | First-boot names only; addresses and sensor mappings are set in the UI. |
| First-boot defaults | recording cadences, flash seconds, temperature unit | Dashboard changes persist in Postgres afterwards; env values seed the first boot only. |
| Node auth | `NODE_HUB_NODE_SERVER_API_KEY` | Sent to nodes as `X-API-Key` on mutating routes. It must exactly match `SENSOR_API_API_KEY` on every production node. |

The frontend needs **no configuration**: `/api` and the `sensor-hub` client
header are code defaults baked at build time (`frontend/.env.example`
documents the optional overrides).

Ports: UI `3003` (dev) / `80` (prod); API `127.0.0.1:8000` (loopback debug —
interactive docs at <http://localhost:8000/docs> or through the UI proxy at
<http://localhost:3003/api/docs>); Postgres `127.0.0.1:5432`.

## Development

Running the stack needs only Docker; the tooling below is for working on the
code: [uv](https://docs.astral.sh/uv/) 0.11.32, Python 3.11, and Node 22+.

```bash
make setup           # backend: uv sync (locked, dev extras) · frontend: npm ci
make test            # pytest
make lint            # ruff check
make format          # ruff format
make check           # local quality gate: lint, format, tests, and both UI builds
```

CI runs that quality gate and a separate migration job against disposable
Postgres 18. The migration job proves a fresh upgrade, checks model/schema
drift, downgrades to an empty database, and upgrades again.

**Frontend dev server** — mirrors the nginx `/api` proxy, so it needs the
backend stack running but behaves exactly like the built image:

```bash
make up                                  # backend + db (containerized UI is fine to leave up)
cd frontend && npm run dev               # http://localhost:3003, proxies /api -> :8000
```

Rebuild after code changes: `make up` (compose `--build` is baked in).

### Database migrations

Alembic is the only schema authority; application startup never calls
`create_all()`. Containers run `alembic upgrade head` before starting Uvicorn.
For a locally running Postgres instance:

```bash
make migrate                    # apply pending migrations
make migration-current          # show the database revision
make migration-check            # detect ORM changes without a migration

# After changing the ORM schema:
.venv/bin/alembic -c backend/alembic.ini revision --autogenerate \
  -m "describe the schema change"
make migrate migration-check
```

Always inspect an autogenerated revision before applying it. Never edit an
already-published revision; create a new one.

If a local volume predates the initial Alembic revision but was created from
this release's exact SQLAlchemy schema, mark that existing schema once without
recreating its tables:

```bash
docker compose run --rm --entrypoint alembic backend \
  -c alembic.ini stamp 20260724_0001
```

## Operations

```bash
docker compose logs -f backend          # hub logs (scheduler, node polling)
tail -f logs/hub-app.log                # application log from the bind mount
tail -f logs/access.log                 # HTTP access log from the bind mount
docker compose ps                       # stack health
psql -h 127.0.0.1 -U hub sensorhubdb    # inspect the data directly
```

- **Logs are not exposed over HTTP.** They can contain operational details, so
  the Hub keeps them at the container/filesystem boundary instead of placing
  them behind its trusted-LAN API's soft client-header gate.
- **Recording cadences** persist in the `app_settings` table once set from the
  dashboard; env values are first-boot defaults only.
- **CSV backups:** just after local midnight the hub exports the finished day's
  raw readings (from the DB) to `backup_data/YYYY-MM-DD_readings.csv` —
  bind-mounted to `./backup_data` on the host, so files survive rebuilds. The
  Backup Data page lists them with single or bulk (zip) download, delete, and
  an on-demand "Export Today's Readings". There is one file per date; exporting
  the same date again replaces that day's file with a fresh complete export.
- **Raw readings** keep the *node's* clock (tz-aware, sensor grain); **node
  reports** are hub-side aggregates stamped with hub UTC time.
- **Probe swap:** a new serial shows up unmapped (logged, ignored) until it's
  assigned a role — Settings page, `autoconfigure` (fills only *empty* slots), or
  `PATCH /config/nodes/{node}/sensors/{role}`.

## Future work

- Split `MonitoringService` along its existing seam between live fleet views
  and persisted history/recording reads. The current service remains cohesive
  enough for this release; the split is deferred until either side needs to
  evolve independently.

## License

Copyright © 2026 Jonathan Dencker. All rights reserved.

The source is published for portfolio review and evaluation. No permission is
granted to copy, modify, distribute, or use it in another product.
