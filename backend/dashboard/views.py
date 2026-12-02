from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .services import filter_records, load_records, summarize


@api_view(["GET"])
def dashboard(request):
    records = filter_records(load_records(), request.query_params.get("service"), request.query_params.get("start"), request.query_params.get("end"))
    return Response(summarize(records))


@api_view(["GET"])
def services(request):
    records = filter_records(load_records(), start=request.query_params.get("start"), end=request.query_params.get("end"))
    return Response(summarize(records)["services"])


@api_view(["GET"])
def service_detail(request, service_name):
    records = filter_records(load_records(), service_name, request.query_params.get("start"), request.query_params.get("end"))
    if not records:
        return Response({"detail": "Service not found for the selected range."}, status=status.HTTP_404_NOT_FOUND)
    result = summarize(records)
    return Response({**result["services"][0], "daily_trends": result["daily_trends"], "metrics": result["metrics"]})
