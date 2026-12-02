"""Load, clean, filter, and aggregate the bundled usage dataset."""
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation
import json
from pathlib import Path


DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "service-usage.json"
NUMERIC_FIELDS = ("requests", "errors", "p95_ms", "cost_usd")


def _number(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        number = Decimal(str(value))
        return number if number.is_finite() else None
    except (InvalidOperation, ValueError, TypeError):
        return None


def load_records(path=DATA_PATH):
    """Return normalized, usable records; malformed rows are skipped."""
    try:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if not isinstance(raw, list):
        return []

    records, indexed, conflicts = [], {}, set()
    for row in raw:
        if not isinstance(row, dict):
            continue
        service = row.get("service")
        region = row.get("region")
        try:
            day = date.fromisoformat(str(row.get("date", ""))).isoformat()
        except (ValueError, TypeError):
            continue
        if not isinstance(service, str) or not service.strip():
            continue
        if not isinstance(region, str) or not region.strip():
            continue
        nums = {field: _number(row.get(field)) for field in NUMERIC_FIELDS}
        # Requests and errors are required to compute a meaningful error rate.
        if nums["requests"] is None or nums["requests"] <= 0 or nums["errors"] is None or nums["errors"] < 0:
            continue
        if nums["cost_usd"] is not None and nums["cost_usd"] < 0:
            nums["cost_usd"] = None
        if nums["p95_ms"] is not None and nums["p95_ms"] < 0:
            nums["p95_ms"] = None
        key = (day, service.strip().casefold(), region.strip().casefold())
        record = {
            "date": day,
            "service": service.strip().lower(),
            "region": region.strip(),
            **{field: float(value) if value is not None else None for field, value in nums.items()},
        }
        if key in conflicts:
            continue
        if key in indexed:
            if indexed[key] != record:
                # Conflicting rows cannot safely be summed or arbitrarily selected.
                conflicts.add(key)
                indexed.pop(key, None)
            continue
        indexed[key] = record
    return list(indexed.values())


def filter_records(records, service=None, start=None, end=None):
    start, end = _valid_date(start), _valid_date(end)
    name = service.strip().casefold() if service else None
    return [r for r in records if (not name or r["service"].casefold() == name)
            and (not start or r["date"] >= start) and (not end or r["date"] <= end)]


def _valid_date(value):
    if not value:
        return None
    try:
        return date.fromisoformat(value).isoformat()
    except (ValueError, TypeError):
        return None


def _average(values):
    clean = [value for value in values if value is not None]
    return round(sum(clean) / len(clean), 2) if clean else None


def summarize(records):
    requests = sum(r["requests"] for r in records)
    errors = sum(r["errors"] for r in records)
    by_service, by_day = defaultdict(list), defaultdict(list)
    for row in records:
        by_service[row["service"]].append(row)
        by_day[row["date"]].append(row)
    services = []
    for name, rows in sorted(by_service.items()):
        total_requests = sum(r["requests"] for r in rows)
        total_errors = sum(r["errors"] for r in rows)
        services.append({
            "service": name,
            "total_requests": int(total_requests),
            "error_rate": round(total_errors / total_requests * 100, 3) if total_requests else None,
            "avg_p95_ms": _average([r["p95_ms"] for r in rows]),
            "total_cost_usd": round(sum(r["cost_usd"] or 0 for r in rows), 2),
            "data_points": len(rows),
            "status": _status(total_errors / total_requests * 100 if total_requests else None,
                              _average([r["p95_ms"] for r in rows])),
        })
    trends = [{"date": day, "requests": int(sum(r["requests"] for r in rows)),
               "errors": int(sum(r["errors"] for r in rows))}
              for day, rows in sorted(by_day.items())]
    costs = [r["cost_usd"] for r in records if r["cost_usd"] is not None]
    return {
        "metrics": {
            "total_requests": int(requests),
            "average_error_rate": round(errors / requests * 100, 3) if requests else None,
            "total_cost_usd": round(sum(costs), 2),
            "average_p95_ms": _average([r["p95_ms"] for r in records]),
            "records": len(records),
            "cost_records": len(costs),
            "latency_records": sum(r["p95_ms"] is not None for r in records),
        },
        "daily_trends": trends,
        "services": services,
        "insights": build_insights(services, trends),
    }


def _status(error_rate, latency):
    if error_rate is None or latency is None:
        return "incomplete"
    if error_rate >= 2 or latency >= 800:
        return "critical"
    if error_rate >= 1 or latency >= 400:
        return "watch"
    return "healthy"


def build_insights(services, trends):
    insights = []
    if len(trends) >= 6:
        recent = sum(row["requests"] for row in trends[-3:]) / 3
        previous = sum(row["requests"] for row in trends[-6:-3]) / 3
        if previous and recent >= previous * 1.2:
            insights.append({"type": "usage", "service": None,
                             "message": f"Request volume is up {round((recent / previous - 1) * 100)}% over the last three days."})
    for item in services:
        if item["status"] == "critical":
            reason = "error rate" if item["error_rate"] >= 2 else "p95 latency"
            value = f"{item['error_rate']:.2f}%" if reason == "error rate" else f"{item['avg_p95_ms']:.0f} ms"
            insights.append({"type": "critical", "service": item["service"],
                             "message": f"{item['service']} has a high {reason} ({value})."})
        elif item["status"] == "watch":
            reason = "error rate" if item["error_rate"] >= 1 else "p95 latency"
            value = f"{item['error_rate']:.2f}%" if reason == "error rate" else f"{item['avg_p95_ms']:.0f} ms"
            insights.append({"type": "watch", "service": item["service"],
                             "message": f"{item['service']} is approaching its {reason} threshold ({value})."})
    if not insights:
        insights.append({"type": "positive", "service": None, "message": "No service crossed the current performance thresholds."})
    return insights
