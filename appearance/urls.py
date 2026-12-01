from django.urls import path

from . import views, analytics_views

app_name = "appearance"

urlpatterns = [
    path("analytics/", analytics_views.dashboard, name="analytics"),
    path("api/analytics/summary/", analytics_views.analytics_summary, name="analytics_summary"),
    path("api/analytics/filters/", analytics_views.analytics_filters, name="analytics_filters"),
    path("analytics/export/", analytics_views.analytics_export, name="analytics_export"),
    path("", views.process_selection, name="process_selection"),
    path("settings/schedule/", views.schedule_settings, name="schedule_settings"),
    path("workspace/<str:process>/", views.workspace, name="workspace"),
    path("api/employee/lookup/", views.lookup_employee, name="lookup_employee"),
    path("api/cards/register/", views.register_unknown_card, name="register_unknown_card"),
    path("api/preparation/record/", views.record_preparation, name="record_preparation"),
    path("api/check/record/", views.record_check, name="record_check"),
    path("api/schedule/<str:process>/", views.update_schedule, name="update_schedule"),
    path("reports/export/", views.export_report, name="export_report"),
]
