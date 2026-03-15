"""
Contact app serializers: contact form submission and FAQ list.
"""
from rest_framework import serializers
from .models import ContactSubmission, FAQ

Subject = ContactSubmission.Subject


# Max attachment size 5MB
MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024


class ContactSubmissionSerializer(serializers.Serializer):
    """Validate and create contact form submission (multipart/form-data or JSON)."""

    name = serializers.CharField(max_length=255, min_length=2, trim_whitespace=True)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    subject = serializers.ChoiceField(choices=Subject.choices, default=Subject.GENERAL)
    message = serializers.CharField(min_length=10, trim_whitespace=True)
    attachment = serializers.FileField(required=False, allow_null=True)

    def validate_attachment(self, value):
        if value is None:
            return value
        if value.size > MAX_ATTACHMENT_SIZE:
            raise serializers.ValidationError("Attachment must be 5MB or less.")
        return value

    def create(self, validated_data):
        attachment = validated_data.pop("attachment", None)
        instance = ContactSubmission.objects.create(**validated_data)
        if attachment:
            instance.attachment = attachment
            instance.save(update_fields=["attachment"])
        return instance


class FAQSerializer(serializers.ModelSerializer):
    """Read-only FAQ for public API."""

    class Meta:
        model = FAQ
        fields = ["id", "question", "answer", "category", "order"]
