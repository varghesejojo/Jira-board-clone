from celery import shared_task
from django.core.mail import send_mail
from django.conf import settings


@shared_task(bind=True, ignore_result=True, name='notifications.send_email_notification')
def send_email_notification(self, subject: str, message: str, recipient_list: list[str]):
    """
    Background email send used for optional notification digests.
    Uses EMAIL_BACKEND (console in development).
    """
    send_mail(
        subject=subject,
        message=message,
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@jira-clone.local'),
        recipient_list=recipient_list,
        fail_silently=True,
    )
    return {'sent_to': len(recipient_list)}
