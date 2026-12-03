# Service Usage Monitoring Dashboard

A full stack operations dashboard for exploring service traffic, reliability, latency, and spend across the supplied 30 day dataset.

## Stack and architecture

- **Backend:** Python, Django, Django REST Framework. Data cleaning and aggregation live in `backend/dashboard/services.py`; views only handle HTTP input/output.
- **Frontend:** React, TypeScript, Vite, Recharts, Lucide React, and responsive CSS.
- **Data source:** `backend/data/service-usage.json`. The API loads this file directly; no database is used.
- During local development Vite proxies `/api` requests to Django on port 8000.
- The local Django signing key is generated for each run. Set `DJANGO_SECRET_KEY` from a secure environment variable when deploying; no signing key is committed.

## Features

- Request volume, weighted error rate, cost, and available p95 latency summary cards.
- Daily request trend and service comparison charts.
- Searchable service performance table with status indicators.
- Service and inclusive date range filters update all API backed metrics and charts.
- Insights are derived from observed metrics and relative usage changes.
- Loading, API error, empty search, null metric, and responsive mobile states.

## API

All endpoints are read-only and accept optional `start` and `end` dates (`YYYY-MM-DD`). Bounds are inclusive. The dashboard endpoint also accepts `service`.

| Endpoint | Response |
| --- | --- |
| `GET /api/dashboard/?start=2026-10-01&end=2026-10-30&service=search` | Metrics, daily trends, service performance, and insights |
| `GET /api/services/?start=2026-10-01&end=2026-10-30` | Service performance summaries |
| `GET /api/services/<service_name>/?start=2026-10-01&end=2026-10-30` | One service summary and daily trends |

Invalid date query values are ignored; dates in the dataset itself must be valid ISO dates.

## Data cleaning decisions

The supplied file contains 241 records spanning October 1–30, 2026, for eight services. `Payments-API` is normalized to `payments-api` (service names are trimmed and lowercased). Repeated identical records with the same `(date, normalized service, region)` key are counted once. If a repeated key has conflicting values, all rows for that key are excluded because the source has no identifier or timestamp that can disambiguate them. Rows without a valid date, service, region, positive numeric request count, or non-negative numeric error count are skipped. Null, non-numeric, non-finite, or negative latency is represented as missing and omitted from latency averages. Missing or invalid cost is omitted from cost totals; negative cost is treated as invalid rather than netting down spend. A record with missing cost still contributes requests/errors and other valid metrics. Error rate is calculated as total errors divided by total requests, so it is weighted by traffic. Latency is the mean of available p95 observations; missing latency is not treated as zero. The API includes record counts so missing observations remain visible.

The provided data has two null p95 values and one negative cost. It has two duplicate date/service/region keys: one exact duplicate (collapsed) and one conflict after normalizing the service name (both conflicting rows excluded). The conflicting pair differs substantially in metrics, so neither row is assumed correct. No rows are discarded merely for missing cost or latency.

## Run locally

Requirements: Python 3.10+ and Node.js 20.19+ (or 22.12+).

```bash
./run.sh
```

Open the Vite URL printed in the terminal (normally `http://127.0.0.1:5173`). The script creates a Python virtual environment when needed, installs backend requirements and frontend packages when `node_modules` is absent, then starts both servers. Stop both with `Ctrl+C`.

## Tests and build

```bash
cd backend && ./venv/bin/python manage.py test
cd ../frontend && npm run build
```

Backend tests cover cleaning, missing and invalid values, aggregation, duplicate handling, date/service filters, and the service detail endpoint.

## Limitations

- This MVP reads a bundled JSON file on each request. It is intended for a small, static dataset rather than high request volume or streaming telemetry.
- Duplicate detection uses date, normalized service, and region as the natural record key. Exact duplicates collapse to one row; if rows with the same key disagree, all rows for that key are excluded because the source has no record identifier to show which value is correct.
- Insight thresholds are simple fixed operational heuristics and should be tuned to each service's SLOs.
- Date controls accept arbitrary dates; ranges without data yield empty charts and summary values.

## What I Would Improve

I would add per-service SLO targets and compare rolling windows, making alert thresholds configurable and trends easier to act on.
