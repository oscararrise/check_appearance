from django.test import TestCase
from django.contrib.auth import get_user_model
from django.urls import reverse
from .models import PreparationScan, AppearanceCheck

class AnalyticsTests(TestCase):
    def setUp(self):
        self.user=get_user_model().objects.create_user(username="operator",password="test-password")
    def test_auth(self):
        for name in ("analytics","analytics_summary","analytics_filters","analytics_export"):
            self.assertEqual(self.client.get(reverse("appearance:"+name)).status_code,302)
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(reverse("appearance:analytics")).status_code,200)
    def test_counts(self):
        self.client.force_login(self.user)
        fields=dict(employee_id="123",employee_name="Private name",role="GP",shift="MORNING",recorded_by=self.user)
        PreparationScan.objects.create(**fields)
        for status,late in (("READY",False),("NOT_READY",True),("DECLINED",None)):
            AppearanceCheck.objects.create(**fields,status=status,is_late=late,comment="Private comment")
        response=self.client.get(reverse("appearance:analytics_summary"))
        self.assertEqual(response.status_code,200)
        data=response.json()
        self.assertEqual(data["check"]["total"],3)
        self.assertEqual(data["check"]["unique"],1)
        self.assertEqual(data["check"]["ready_rate"],33.3)
        self.assertEqual(data["check"]["punctuality_rate"],50)
        self.assertEqual(data["check"]["unknown"],1)
        self.assertNotContains(response,"Private name")
        self.assertNotContains(response,"Private comment")
        filtered=self.client.get(reverse("appearance:analytics_summary"),{"status":"READY"}).json()
        self.assertEqual(filtered["preparation"]["total"],1)
        self.assertEqual(filtered["check"]["total"],1)
    def test_invalid_and_empty(self):
        self.client.force_login(self.user)
        url=reverse("appearance:analytics_summary")
        self.assertEqual(self.client.get(url,{"start":"2026-02-02","end":"2026-01-01"}).status_code,400)
        self.assertIsNone(self.client.get(url).json()["check"]["ready_rate"])
        self.assertEqual(self.client.get(reverse("appearance:analytics_export")).status_code,200)
