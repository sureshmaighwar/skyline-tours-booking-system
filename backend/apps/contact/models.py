"""
Contact app models: ContactSubmission (form submissions), FAQ (frequently asked questions).
"""
from django.db import models


class ContactSubmission(models.Model):
    """Contact form submission from the website/app."""

    class Subject(models.TextChoices):
        GENERAL = "general", "General Inquiry"
        BOOKING = "booking", "Booking Question"
        PAYMENT = "payment", "Payment Issue"
        MAINTENANCE = "maintenance", "Maintenance Request"
        COMPLAINT = "complaint", "Complaint"
        OTHER = "other", "Other"

    name = models.CharField(max_length=255)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True)
    subject = models.CharField(max_length=30, choices=Subject.choices, default=Subject.GENERAL)
    message = models.TextField()
    attachment = models.FileField(upload_to="contact_attachments/%Y/%m/", blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = "contact_submission"
        ordering = ["-created_at"]
        verbose_name = "Contact submission"
        verbose_name_plural = "Contact submissions"

    def __str__(self):
        return f"{self.email} – {self.get_subject_display()} ({self.created_at.date()})"


class FAQ(models.Model):
    """Frequently asked question for the contact/help section."""

    question = models.CharField(max_length=500)
    answer = models.TextField()
    category = models.CharField(max_length=100, blank=True)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "contact_faq"
        ordering = ["order", "id"]
        verbose_name = "FAQ"
        verbose_name_plural = "FAQs"

    def __str__(self):
        return self.question[:80]
