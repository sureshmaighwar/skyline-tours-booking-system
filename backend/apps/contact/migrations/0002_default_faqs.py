# Data migration: insert default FAQs for Stayline

from django.db import migrations


def create_default_faqs(apps, schema_editor):
    FAQ = apps.get_model("contact", "FAQ")
    defaults = [
        {"order": 1, "question": "How do I modify or cancel my booking?", "answer": "Go to Bookings in the app, select your booking, and use Cancel or contact support for changes."},
        {"order": 2, "question": "What is the check-in and check-out time?", "answer": "Check-in is from 3:00 PM and check-out by 11:00 AM. Early or late options may be available on request."},
        {"order": 3, "question": "Which payment methods do you accept?", "answer": "We accept major credit and debit cards, PayPal, and in some properties cash on arrival or bank transfer."},
        {"order": 4, "question": "Is there free WiFi?", "answer": "Yes, high-speed WiFi is included in all our rooms and common areas."},
        {"order": 5, "question": "Can I request an early check-in or late check-out?", "answer": "Subject to availability. Please contact us before your arrival and we will do our best to accommodate."},
    ]
    for d in defaults:
        FAQ.objects.get_or_create(question=d["question"], defaults=d)


def reverse_noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("contact", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(create_default_faqs, reverse_noop),
    ]
