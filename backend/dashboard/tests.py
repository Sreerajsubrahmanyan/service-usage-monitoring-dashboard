import json
import tempfile
from pathlib import Path

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from .services import load_records, summarize


class DataCleaningTests(SimpleTestCase):
    def test_normalizes_deduplicates_and_safely_handles_invalid_values(self):
        rows = [
            {"date": "2026-10-01", "service": " Payments-API ", "region": "ap-south-1", "requests": 100, "errors": 2, "p95_ms": None, "cost_usd": -4},
            {"date": "2026-10-01", "service": "payments-api", "region": "ap-south-1", "requests": 100, "errors": 2, "p95_ms": None, "cost_usd": -4},
            {"date": "invalid", "service": "bad", "region": "eu", "requests": 2, "errors": 0},
            {"date": "2026-10-02", "service": None, "region": "eu", "requests": 2, "errors": 0},
            {"date": "2026-10-03", "service": "broken", "region": "eu", "requests": "NaN", "errors": 0},
        ]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "data.json"
            path.write_text(json.dumps(rows), encoding="utf-8")
            cleaned = load_records(path)
        self.assertEqual(len(cleaned), 1)
        self.assertEqual(cleaned[0]["service"], "payments-api")
        self.assertIsNone(cleaned[0]["p95_ms"])
        self.assertIsNone(cleaned[0]["cost_usd"])

    def test_conflicting_duplicate_keys_are_excluded_as_ambiguous(self):
        base = {"date": "2026-10-01", "service": "api", "region": "eu", "requests": 100, "errors": 1, "p95_ms": 90, "cost_usd": 2}
        rows = [base, dict(base), {**base, "requests": 200}]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "data.json"
            path.write_text(json.dumps(rows), encoding="utf-8")
            cleaned = load_records(path)
        self.assertEqual(cleaned, [])

    def test_aggregations_skip_missing_latency_and_cost(self):
        result = summarize([
            {"date": "2026-10-01", "service": "api", "requests": 100, "errors": 5, "p95_ms": None, "cost_usd": None},
            {"date": "2026-10-02", "service": "api", "requests": 300, "errors": 3, "p95_ms": 200.0, "cost_usd": 12.5},
        ])
        self.assertEqual(result["metrics"]["total_requests"], 400)
        self.assertEqual(result["metrics"]["average_error_rate"], 2)
        self.assertEqual(result["metrics"]["average_p95_ms"], 200)
        self.assertEqual(result["metrics"]["total_cost_usd"], 12.5)
        self.assertEqual(result["services"][0]["data_points"], 2)

    def test_api_filtering_and_service_detail(self):
        client = APIClient()
        dashboard = client.get("/api/dashboard/?service=search&start=2026-10-01&end=2026-10-03")
        self.assertEqual(dashboard.status_code, 200)
        self.assertEqual(len(dashboard.data["daily_trends"]), 3)
        detail = client.get("/api/services/search/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["service"], "search")
