from django.urls import path
from . import views

urlpatterns = [
    path("dashboard/", views.dashboard, name="dashboard"),
    path("services/", views.services, name="services"),
    path("services/<str:service_name>/", views.service_detail, name="service-detail"),
]
