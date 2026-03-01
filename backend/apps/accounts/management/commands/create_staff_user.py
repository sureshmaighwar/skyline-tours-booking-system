"""
Create Super Admin or Staff user from command line.
Usage:
  python manage.py create_staff_user --superadmin
  python manage.py create_staff_user --staff --role manager --email staff@example.com --username staffuser
"""
from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.db import IntegrityError

from apps.accounts.models import UserRole


User = get_user_model()


class Command(BaseCommand):
    help = "Create a Super Admin or Staff user (manager, receptionist, maintenance)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--superadmin",
            action="store_true",
            help="Create a Super Admin (is_superuser + is_staff + role=super_admin).",
        )
        parser.add_argument(
            "--staff",
            action="store_true",
            help="Create a Staff user (is_staff=True, not superuser). Requires --role.",
        )
        parser.add_argument(
            "--role",
            type=str,
            choices=[r.value for r in UserRole if r != UserRole.CUSTOMER],
            help="Role for staff user: manager, receptionist, maintenance, super_admin.",
        )
        parser.add_argument("--username", type=str, help="Username (required).")
        parser.add_argument("--email", type=str, help="Email (required).")
        parser.add_argument("--password", type=str, help="Password (will prompt if not given).")

    def handle(self, *args, **options):
        if options["superadmin"]:
            self._create_superadmin(options)
        elif options["staff"]:
            self._create_staff(options)
        else:
            self.stderr.write("Use --superadmin or --staff. See --help.")
            return

    def _get_username_email_password(self, options, role_label="user"):
        username = options.get("username") or input(f"Username for {role_label}: ").strip()
        email = options.get("email") or input(f"Email for {role_label}: ").strip()
        password = options.get("password")
        if not password:
            from getpass import getpass
            password = getpass("Password: ")
            if not password:
                raise ValueError("Password cannot be empty.")
        return username, email, password

    def _create_superadmin(self, options):
        try:
            username, email, password = self._get_username_email_password(options, "super admin")
        except (ValueError, EOFError) as e:
            self.stderr.write(str(e))
            return
        try:
            user = User.objects.create_superuser(
                username=username,
                email=email,
                password=password,
            )
            user.role = UserRole.SUPER_ADMIN
            user.save(update_fields=["role"])
            self.stdout.write(self.style.SUCCESS(f"Super Admin created: {user.email} (username={user.username})"))
        except IntegrityError as e:
            self.stderr.write(self.style.ERROR(f"User already exists or invalid: {e}"))

    def _create_staff(self, options):
        role_value = options.get("role")
        if not role_value:
            self.stderr.write("Staff user requires --role (manager, receptionist, maintenance, super_admin).")
            return
        try:
            username, email, password = self._get_username_email_password(options, "staff")
        except (ValueError, EOFError) as e:
            self.stderr.write(str(e))
            return
        try:
            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
                is_staff=True,
                is_superuser=(role_value == UserRole.SUPER_ADMIN.value),
                role=role_value,
            )
            self.stdout.write(
                self.style.SUCCESS(
                    f"Staff user created: {user.email} (username={user.username}, role={user.role})"
                )
            )
        except IntegrityError as e:
            self.stderr.write(self.style.ERROR(f"User already exists or invalid: {e}"))
