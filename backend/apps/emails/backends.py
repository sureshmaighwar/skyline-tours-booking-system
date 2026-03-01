"""
SendGrid email backend. Uses SendGrid API when SENDGRID_API_KEY is set.
"""
import base64
import logging
from django.core.mail.backends.base import BaseEmailBackend
from django.conf import settings

logger = logging.getLogger(__name__)


class SendGridBackend(BaseEmailBackend):
    def __init__(self, api_key=None, fail_silently=False, **kwargs):
        super().__init__(fail_silently=fail_silently, **kwargs)
        self.api_key = api_key or getattr(settings, "SENDGRID_API_KEY", None)

    def send_messages(self, email_messages):
        if not self.api_key:
            if not self.fail_silently:
                raise ValueError("SENDGRID_API_KEY is not set.")
            return 0
        try:
            from sendgrid import SendGridAPIClient
            from sendgrid.helpers.mail import Mail, Email, To, Content, Attachment, FileContent, FileName, FileType
        except ImportError:
            if not self.fail_silently:
                raise ImportError("Install sendgrid: pip install sendgrid")
            return 0
        sent = 0
        sg = SendGridAPIClient(api_key=self.api_key)
        default_from = getattr(settings, "DEFAULT_FROM_EMAIL", "bookings@skylinetours.com")
        for msg in email_messages:
            try:
                to_list = msg.to
                if not to_list:
                    continue
                html_content = None
                for alt in msg.alternatives or []:
                    if alt[1] == "text/html":
                        html_content = alt[0]
                        break
                mail = Mail(
                    from_email=Email(default_from),
                    to_emails=[To(e) for e in to_list],
                    subject=msg.subject,
                    plain_text_content=Content("text/plain", msg.body),
                    html_content=Content("text/html", html_content) if html_content else None,
                )
                if msg.bcc:
                    mail.bcc = [To(e) for e in msg.bcc]
                if msg.reply_to:
                    mail.reply_to = Email(msg.reply_to[0])
                if msg.attachments:
                    for att in msg.attachments:
                        if len(att) >= 3:
                            filename, content, mimetype = att[0], att[1], att[2]
                            if isinstance(content, str):
                                content = content.encode("utf-8")
                            encoded = base64.b64encode(content).decode("utf-8")
                            attachment = Attachment(FileContent(encoded), FileName(filename), FileType(mimetype))
                            mail.add_attachment(attachment)
                resp = sg.send(mail)
                if 200 <= resp.status_code < 300:
                    sent += 1
            except Exception as e:
                logger.exception("SendGrid send failed: %s", e)
                if not self.fail_silently:
                    raise
        return sent
