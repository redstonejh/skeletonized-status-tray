# Status Monitor Skeleton

Generic status monitor skeleton for a source system that will eventually publish health information from raw data logs and reports. The current implementation preserves the existing REST API, MQTT publisher, Electron tray client, settings flow, and green/yellow/red status model while removing company-specific defaults.

The app is intentionally source-neutral. It does not parse the future raw logs or reports yet; it only keeps a configurable filesystem/database checker in place as a starting point.

## Repository Layout

```text
status-monitor-api/       Node.js service (checker + MQTT publisher + REST API)
status-monitor-client/    Electron + React system-tray app
Raw Data Logs/            Future source input examples, not wired by default
Reports/                  Future report examples, not wired by default
```

## Architecture

```text
Source machine
  status-monitor-api
    - runs generic health checks
    - stores local check history
    - publishes retained MQTT status messages
    - serves REST status endpoints

MQTT broker
  - port 1883 for API publishing
  - port 9001 websocket listener for clients

Client machines
  status-monitor-client
    - subscribes with a share code
    - shows tray status and details panel
```

MQTT topics use opaque UUID segments. The topic does not expose the monitored system name or source details.

## 1. Install Mosquitto

Install Mosquitto on the machine that will run the API service, then configure listeners:

```conf
listener 1883 localhost

listener 9001
protocol websockets

allow_anonymous true
```

Open inbound TCP port `9001` for client machines if needed. Keep `1883` local unless your deployment requires otherwise.

## 2. Configure And Start The API

```bash
cd status-monitor-api
npm install

copy ..\.env.example ..\.env
notepad ..\.env

npm start
```

Important settings:

| Variable | Description |
|---|---|
| `DB_PATH` | Optional SQLite database path. Leave blank for a clean skeleton. |
| `DB_TABLE` | Table checked for the most recent source record. |
| `DB_DATE_COLUMN` | Date column used by the checker. |
| `BASE_PATH` | Optional root for source folders. |
| `RAW_DATA_PATH` | Folder containing raw source data or logs. |
| `ARCHIVED_DATA_PATH` | Folder containing archived raw source data. |
| `REPORT_WORK_PATH` | Folder containing intermediate report output. |
| `REPORT_SUMMARY_PATH` | Folder containing summary report output. |
| `REPORT_FINAL_PATH` | Folder containing final report output. |
| `SOURCE_LOG_PATH` | Folder containing source job logs. |
| `RAW_DATA_EXTENSIONS` | File extensions treated as raw source input. |
| `REPORT_EXTENSIONS` | File extensions treated as report output. |
| `MQTT_BROKER_HOST` | MQTT broker host. |
| `GREEN_THRESHOLD_HOURS` | Hours before the source is considered stale. |
| `CHECK_CRON` | Check schedule in cron syntax. |
| `API_PORT` | REST API port. |

On first run, the API prints a share code. Paste that code into the tray client's Settings screen.

### Run As A Windows Service

```text
nssm install StatusMonitorAPI "C:\Program Files\nodejs\node.exe" "C:\path\to\status-monitor-api\src\index.js"
nssm set StatusMonitorAPI AppDirectory "C:\path\to\status-monitor-api"
nssm set StatusMonitorAPI AppEnvironmentExtra "NODE_ENV=production"
nssm start StatusMonitorAPI
```

## 3. Configure And Start The Client

```bash
cd status-monitor-client
npm install
npm start
```

The tray icon starts grey until settings are configured. Open the tray panel, go to Settings, and paste the API share code. The client then subscribes to the configured MQTT topic and shows green, yellow, red, grey, or black states.

### Build A Distributable

```bash
npm run make
```

Electron Forge writes distributables under `out/`.

## REST API Endpoints

All endpoints are served from `http://<api-host>:<API_PORT>`.

| Endpoint | Description |
|---|---|
| `GET /ping` | Health check. |
| `GET /api/status` | Current check result and MQTT connection state. |
| `GET /api/history?limit=20` | Recent check history. |
| `GET /api/info` | Server info and client share code. |

## Status Logic

| Status | Meaning | What the checker found |
|---|---|---|
| Green | Source is current | Latest configured date record is within `GREEN_THRESHOLD_HOURS`. |
| Yellow / load | Load step needs attention | Report output exists recently but the database was not updated. |
| Yellow / process | Processing needs attention | Raw source data exists recently but report output was not produced. |
| Red | Source is stale or missing | No current database record, raw data, report output, or log activity was detected. |

## Future Source Adapter

The future source should read raw data logs and reports, convert them into a neutral status payload, and publish through the existing API/MQTT path. Keep source-specific parsing isolated behind the checker boundary so the tray client and REST API remain reusable.

## Development Notes

- The API keeps local history in SQLite through `better-sqlite3`.
- MQTT retained messages let a client receive the latest status immediately after subscribing.
- The Electron tray icon generator uses Node.js built-ins only.
- No git commits or pushes are required for local development changes.
