"""
Load Stayline sample data (FinalDB schema) via Django ORM.

UserType.type values MUST match apps.accounts.models.UserRole slugs (super_admin, manager, …),
not display names — required for role-based access.

Usage:
  python manage.py seed_data
  python manage.py seed_data --print-password-hashes   # SQL-friendly pbkdf2 lines only
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand
from django.db import connection, transaction
from django.utils import timezone

from apps.accounts.models import User, UserRole, UserType
from apps.bookings.models import CancelationReason, Platform, Reservation, RoomPlatform
from apps.door_locks.models import AccessLog, DoorLock, LockStatus
from apps.payments.models import TransactionLog, TransactionSource, TransactionType
from apps.maintenance.models import MaintenanceSchedule
from apps.rooms.models import Amenity, Room, RoomAmenity, RoomStatus, RoomType


def _table_exists(table: str) -> bool:
    return table in connection.introspection.table_names()


# --- Passwords (plain) per role group (prompt_01) ---
PW_SUPER = "Stayline@2026!"
PW_MANAGER = "Manager@2026!"
PW_RECEPTION = "Reception@2026!"
PW_CUSTOMER = "Customer@2026!"
PW_STAFF = "Staff@2026!"
PW_HOUSEKEEPING = "Housekeeping@2026!"
PW_MAINTENANCE = "Maintenance@2026!"

# Matches database/new_schema.sql sample Users (emails / mobiles). Use after raw SQL
# load to set Django password_hash and staff is_verified; also aligns overlapping
# USER_SPECS rows (same emails) to username=email for API login consistency.
SQL_DEMO_USER_SPECS: list[dict] = [
    {
        "username": "admin@stayline.com",
        "email": "admin@stayline.com",
        "password": PW_SUPER,
        "role": UserRole.SUPER_ADMIN,
        "first_name": "Ahmed",
        "last_name": "Admin",
        "phone": "+201004911165",
        "is_verified": True,
    },
    {
        "username": "manager@stayline.com",
        "email": "manager@stayline.com",
        "password": PW_MANAGER,
        "role": UserRole.MANAGER,
        "first_name": "Sarah",
        "last_name": "Khan",
        "phone": "+201004911166",
        "is_verified": True,
    },
    {
        "username": "reception@stayline.com",
        "email": "reception@stayline.com",
        "password": PW_RECEPTION,
        "role": UserRole.RECEPTIONIST,
        "first_name": "John",
        "last_name": "Reception",
        "phone": "+201004911167",
        "is_verified": True,
    },
    {
        "username": "customer1@email.com",
        "email": "customer1@email.com",
        "password": PW_CUSTOMER,
        "role": UserRole.CUSTOMER,
        "first_name": "Mostafa",
        "last_name": "Customer",
        "phone": "+201004911168",
        "is_verified": False,
    },
    {
        "username": "customer2@email.com",
        "email": "customer2@email.com",
        "password": PW_CUSTOMER,
        "role": UserRole.CUSTOMER,
        "first_name": "Fatima",
        "last_name": "Customer",
        "phone": "+201004911169",
        "is_verified": False,
    },
    {
        "username": "staff@stayline.com",
        "email": "staff@stayline.com",
        "password": PW_STAFF,
        "role": UserRole.STAFF,
        "first_name": "Ali",
        "last_name": "Staff",
        "phone": "+201004911170",
        "is_verified": True,
    },
    {
        "username": "housekeeping@stayline.com",
        "email": "housekeeping@stayline.com",
        "password": PW_HOUSEKEEPING,
        "role": UserRole.HOUSEKEEPING,
        "first_name": "Maryam",
        "last_name": "Housekeeping",
        "phone": "+201004911171",
        "is_verified": True,
    },
    {
        "username": "maintenance@stayline.com",
        "email": "maintenance@stayline.com",
        "password": PW_MAINTENANCE,
        "role": UserRole.MAINTENANCE,
        "first_name": "Hassan",
        "last_name": "Maintenance",
        "phone": "+201004911172",
        "is_verified": True,
    },
]

USER_SPECS: list[dict] = [
    # super_admin
    {"username": "superadmin", "email": "superadmin@stayline.com", "password": PW_SUPER, "role": UserRole.SUPER_ADMIN, "first_name": "Ahmed", "last_name": "Admin", "phone": "+971501000001"},
    # managers
    {"username": "manager1", "email": "manager1@stayline.com", "password": PW_MANAGER, "role": UserRole.MANAGER, "first_name": "Sarah", "last_name": "Khan", "phone": "+971501000011"},
    {"username": "manager2", "email": "manager2@stayline.com", "password": PW_MANAGER, "role": UserRole.MANAGER, "first_name": "Ali", "last_name": "Hassan", "phone": "+971501000012"},
    # receptionists
    {"username": "reception1", "email": "reception1@stayline.com", "password": PW_RECEPTION, "role": UserRole.RECEPTIONIST, "first_name": "John", "last_name": "Doe", "phone": "+971501000021"},
    {"username": "reception2", "email": "reception2@stayline.com", "password": PW_RECEPTION, "role": UserRole.RECEPTIONIST, "first_name": "Fatima", "last_name": "Ali", "phone": "+971501000022"},
    {"username": "reception3", "email": "reception3@stayline.com", "password": PW_RECEPTION, "role": UserRole.RECEPTIONIST, "first_name": "Omar", "last_name": "Farooq", "phone": "+971501000023"},
    # customers
    {"username": "customer1", "email": "customer1@email.com", "password": PW_CUSTOMER, "role": UserRole.CUSTOMER, "first_name": "Mostafa", "last_name": "Ahmed", "phone": "+971502000001"},
    {"username": "customer2", "email": "customer2@email.com", "password": PW_CUSTOMER, "role": UserRole.CUSTOMER, "first_name": "Fatima", "last_name": "Khan", "phone": "+971502000002"},
    {"username": "customer3", "email": "customer3@email.com", "password": PW_CUSTOMER, "role": UserRole.CUSTOMER, "first_name": "Hassan", "last_name": "Ali", "phone": "+971502000003"},
    {"username": "customer4", "email": "customer4@email.com", "password": PW_CUSTOMER, "role": UserRole.CUSTOMER, "first_name": "Aisha", "last_name": "Mohammad", "phone": "+971502000004"},
    {"username": "customer5", "email": "customer5@email.com", "password": PW_CUSTOMER, "role": UserRole.CUSTOMER, "first_name": "Yusuf", "last_name": "Ibrahim", "phone": "+971502000005"},
    # staff
    {"username": "staff1", "email": "staff1@stayline.com", "password": PW_STAFF, "role": UserRole.STAFF, "first_name": "Ali", "last_name": "Raza", "phone": "+971503000001"},
    {"username": "staff2", "email": "staff2@stayline.com", "password": PW_STAFF, "role": UserRole.STAFF, "first_name": "Zainab", "last_name": "Hussain", "phone": "+971503000002"},
    # housekeeping
    {"username": "housekeeping1", "email": "housekeeping1@stayline.com", "password": PW_HOUSEKEEPING, "role": UserRole.HOUSEKEEPING, "first_name": "Maryam", "last_name": "Ahmed", "phone": "+971504000001"},
    {"username": "housekeeping2", "email": "housekeeping2@stayline.com", "password": PW_HOUSEKEEPING, "role": UserRole.HOUSEKEEPING, "first_name": "Khadija", "last_name": "Ali", "phone": "+971504000002"},
    {"username": "housekeeping3", "email": "housekeeping3@stayline.com", "password": PW_HOUSEKEEPING, "role": UserRole.HOUSEKEEPING, "first_name": "Bilal", "last_name": "Mohammad", "phone": "+971504000003"},
    # maintenance
    {"username": "maintenance1", "email": "maintenance1@stayline.com", "password": PW_MAINTENANCE, "role": UserRole.MAINTENANCE, "first_name": "Hassan", "last_name": "Khan", "phone": "+971505000001"},
    {"username": "maintenance2", "email": "maintenance2@stayline.com", "password": PW_MAINTENANCE, "role": UserRole.MAINTENANCE, "first_name": "Usman", "last_name": "Ghani", "phone": "+971505000002"},
]


def _ensure_user_types() -> dict[str, UserType]:
    """Map UserRole slug (value) -> UserType instance.

    public.user_types.type stores display labels from new_schema.sql ("Manager",
    "Super Admin", …), not slugs ("manager", "super_admin"). Using the slug in
    get_or_create misses existing rows; Django then INSERTs and Postgres can
    reuse the next sequence id (e.g. 2) that already exists → user_types_pkey.
    """
    mapping: dict[str, UserType] = {}
    for role in UserRole:
        display = role.label
        ut, _ = UserType.objects.get_or_create(type=display)
        mapping[role.value] = ut
    return mapping


def _upsert_user(spec: dict, types: dict[str, UserType]) -> User:
    role_val = spec["role"].value if isinstance(spec["role"], UserRole) else spec["role"]
    ut = types[role_val]
    verified = spec.get("is_verified", True)
    user, _ = User.objects.update_or_create(
        username=spec["username"],
        defaults={
            "email": spec["email"],
            "first_name": spec["first_name"],
            "last_name": spec["last_name"],
            "phone": spec["phone"],
            "is_active": True,
            "is_verified": verified,
            "user_type": ut,
        },
    )
    user.set_password(spec["password"])
    user.save(update_fields=["password_hash"])
    return user


def _upsert_user_by_email(spec: dict, types: dict[str, UserType]) -> User:
    """Align rows loaded from new_schema.sql (email as natural key) with Django auth."""
    role_val = spec["role"].value if isinstance(spec["role"], UserRole) else spec["role"]
    ut = types[role_val]
    verified = spec.get("is_verified", True)
    existing = User.objects.filter(email=spec["email"]).first()
    base_defaults = {
        "first_name": spec["first_name"],
        "last_name": spec["last_name"],
        "phone": spec["phone"],
        "is_active": True,
        "is_verified": verified,
        "user_type": ut,
    }
    if existing is None:
        user, _ = User.objects.update_or_create(
            email=spec["email"],
            defaults={**base_defaults, "username": spec["username"]},
        )
        user.set_password(spec["password"])
        user.save(update_fields=["password_hash"])
    else:
        for key, val in base_defaults.items():
            setattr(existing, key, val)
        existing.set_password(spec["password"])
        existing.save(
            update_fields=[
                "first_name",
                "last_name",
                "phone",
                "is_active",
                "is_verified",
                "user_type_id",
                "password_hash",
            ]
        )
        user = existing
    return user


def _seed_room_types() -> dict[int, RoomType]:
    """room_type is lookup-only (type); no description in new_schema."""
    specs = [
        (1, "Single"),
        (2, "Double"),
        (3, "Twin"),
        (4, "Suite"),
        (5, "Apartment"),
        (6, "Deluxe"),
        (7, "Premium"),
    ]
    out: dict[int, RoomType] = {}
    for pk, t in specs:
        obj, _ = RoomType.objects.update_or_create(id=pk, defaults={"type": t})
        out[pk] = obj
    return out


def _seed_room_status_rows() -> dict[int, RoomStatus]:
    """Align with new_schema room_status seed (ids 1–5)."""
    specs = [
        (1, "available"),
        (2, "booked"),
        (3, "maintenance"),
        (4, "out_of_order"),
        (5, "inactive"),
    ]
    out: dict[int, RoomStatus] = {}
    for pk, st in specs:
        obj, _ = RoomStatus.objects.update_or_create(id=pk, defaults={"status": st})
        out[pk] = obj
    return out


def _seed_amenities() -> dict[int, Amenity]:
    data = [
        (1, "WiFi", "Free high-speed WiFi"),
        (2, "Air Conditioning", "Central air conditioning"),
        (3, "Smart TV", "55-inch Smart TV with streaming"),
        (4, "Mini Bar", "Stocked mini bar"),
        (5, "Safe", "In-room electronic safe"),
        (6, "Balcony", "Private balcony with view"),
        (7, "Hair Dryer", "Professional hair dryer"),
        (8, "Kitchen", "Full kitchen with appliances"),
        (9, "Parking", "Free parking space"),
        (10, "Gym Access", "24/7 gym access"),
        (11, "Pool Access", "Swimming pool access"),
        (12, "Room Service", "24/7 room service"),
        (13, "Laundry", "Laundry service"),
        (14, "Bathtub", "Luxury bathtub"),
        (15, "Coffee Maker", "Nespresso coffee maker"),
    ]
    out: dict[int, Amenity] = {}
    for pk, name, desc in data:
        obj, _ = Amenity.objects.update_or_create(id=pk, defaults={"name": name, "description": desc})
        out[pk] = obj
    return out


def _seed_rooms(
    rtypes: dict[int, RoomType],
    rstatus: dict[int, RoomStatus],
) -> dict[int, Room]:
    available = rstatus[1]
    specs = [
        (1, "415", "Luxury Apartment 415", 5, 4, 4, 2, Decimal("85.5"), 2, Decimal("250.00")),
        (2, "504", "Deluxe Apartment 504", 5, 5, 4, 2, Decimal("90.0"), 2, Decimal("280.00")),
        (3, "101", "Standard Single Room", 1, 1, 1, 1, Decimal("25.0"), 1, Decimal("80.00")),
        (4, "102", "Standard Double Room", 2, 1, 2, 1, Decimal("35.0"), 1, Decimal("120.00")),
        (5, "201", "Twin Room", 3, 2, 2, 2, Decimal("40.0"), 1, Decimal("140.00")),
        (6, "301", "Executive Suite", 4, 3, 4, 2, Decimal("65.0"), 2, Decimal("200.00")),
        (7, "401", "Deluxe Room", 6, 4, 2, 1, Decimal("45.0"), 1, Decimal("160.00")),
        (8, "501", "Premium Room", 7, 5, 2, 1, Decimal("50.0"), 1, Decimal("180.00")),
    ]
    out: dict[int, Room] = {}
    for pk, num, name, rtid, floor, cap, beds, area, baths, price in specs:
        obj, _ = Room.objects.update_or_create(
            id=pk,
            defaults={
                "room_number": num,
                "room_name": name,
                "room_type": rtypes[rtid],
                "building": None,
                "floor_number": floor,
                "capacity": cap,
                "max_beds": beds,
                "area_m2": area,
                "bathrooms": baths,
                "websites_price_per_night": price,
                "is_available": True,
                "room_status": available,
            },
        )
        out[pk] = obj
    return out


def _seed_room_amenities(rooms: dict[int, Room], amenities: dict[int, Amenity]) -> int:
    links = []
    for aid in range(1, 16):
        links.append((1, aid))
    for aid in range(1, 16):
        links.append((2, aid))
    for a in (1, 2, 3, 7):
        links.append((3, a))
    for a in (1, 2, 3, 7, 9):
        links.append((4, a))
    for a in (1, 2, 3, 7, 9):
        links.append((5, a))
    for a in (1, 2, 3, 4, 5, 6, 7, 12, 13, 14):
        links.append((6, a))
    for a in (1, 2, 3, 4, 5, 7, 9, 12):
        links.append((7, a))
    for a in (1, 2, 3, 4, 5, 6, 7, 9, 12, 15):
        links.append((8, a))
    n = 0
    for rid, aid in links:
        RoomAmenity.objects.get_or_create(room=rooms[rid], amenity=amenities[aid])
        n += 1
    return n


def _seed_platforms() -> dict[int, Platform]:
    specs = [
        (1, "Official Website", Decimal("0.0000")),
        (2, "Booking.com", Decimal("0.1500")),
        (3, "Airbnb", Decimal("0.1200")),
        (4, "Expedia", Decimal("0.1800")),
        (5, "Agoda", Decimal("0.1600")),
        (6, "Walk-in", Decimal("0.0000")),
        (7, "Phone", Decimal("0.0000")),
    ]
    out: dict[int, Platform] = {}
    for pk, name, comm in specs:
        obj, _ = Platform.objects.update_or_create(id=pk, defaults={"name": name, "commission_rate": comm})
        out[pk] = obj
    return out


def _seed_room_platforms(rooms: dict[int, Room], platforms: dict[int, Platform]) -> int:
    rows = [
        (1, 1, Decimal("250.00")),
        (1, 2, Decimal("287.50")),
        (1, 3, Decimal("280.00")),
        (1, 6, Decimal("250.00")),
        (2, 1, Decimal("280.00")),
        (2, 2, Decimal("322.00")),
        (2, 3, Decimal("313.60")),
        (2, 6, Decimal("280.00")),
        (3, 1, Decimal("80.00")),
        (3, 6, Decimal("80.00")),
        (4, 1, Decimal("120.00")),
        (4, 6, Decimal("120.00")),
        (5, 1, Decimal("140.00")),
        (5, 6, Decimal("140.00")),
        (6, 1, Decimal("200.00")),
        (6, 6, Decimal("200.00")),
        (7, 1, Decimal("160.00")),
        (7, 6, Decimal("160.00")),
        (8, 1, Decimal("180.00")),
        (8, 6, Decimal("180.00")),
    ]
    n = 0
    for rid, pid, price in rows:
        RoomPlatform.objects.update_or_create(
            room=rooms[rid],
            platform=platforms[pid],
            defaults={"platform_price_usd": price},
        )
        n += 1
    return n


def _seed_cancel_reasons() -> None:
    reasons = [
        (1, "Personal Reasons"),
        (2, "Travel Plans Changed"),
        (3, "Medical Emergency"),
        (4, "Flight Cancelled"),
        (5, "Hotel Overbooking"),
        (6, "Room Maintenance Issue"),
        (7, "Weather/Natural Disaster"),
        (8, "No Show"),
    ]
    for pk, r in reasons:
        CancelationReason.objects.update_or_create(id=pk, defaults={"reason": r})


def _seed_txn_meta() -> tuple[dict[int, TransactionType], dict[int, TransactionSource]]:
    tt_specs = [
        (1, "Payment"),
        (2, "Refund"),
        (3, "Adjustment"),
        (4, "Deposit"),
        (5, "Cancellation Fee"),
        (6, "Service Fee"),
    ]
    ts_specs = [
        (1, "Website"),
        (2, "Mobile App"),
        (3, "Cash"),
        (4, "Credit Card"),
        (5, "Bank Transfer"),
        (6, "PayPal"),
        (7, "Stripe"),
    ]
    tt_map: dict[int, TransactionType] = {}
    for pk, t in tt_specs:
        obj, _ = TransactionType.objects.update_or_create(id=pk, defaults={"type": t})
        tt_map[pk] = obj
    ts_map: dict[int, TransactionSource] = {}
    for pk, s in ts_specs:
        obj, _ = TransactionSource.objects.update_or_create(id=pk, defaults={"source": s})
        ts_map[pk] = obj
    return tt_map, ts_map


def _parse_dt(s: str) -> datetime:
    dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    if timezone.is_naive(dt):
        return timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def _cancelation_reason_fk(reason_text: str | None):
    if not reason_text:
        return None
    return CancelationReason.objects.filter(reason=reason_text).first()


def _seed_reservations(users: dict[str, User], rooms: dict[int, Room], platforms: dict[int, Platform]) -> int:
    """Upsert 10 reservations by primary key (matches SampleData scenarios)."""
    u = lambda name: users[name]  # noqa: E731

    rows = [
        # id, user, room, platform, check_in, check_out, total, paid, confirmed, conf_date, conf_by, canceled, ...
        (
            1,
            u("customer1"),
            1,
            1,
            "2026-04-05",
            "2026-04-07",
            Decimal("500"),
            Decimal("500"),
            True,
            "2026-04-01 10:00:00",
            "superadmin",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        (
            2,
            u("customer2"),
            2,
            2,
            "2026-04-10",
            "2026-04-12",
            Decimal("560"),
            Decimal("200"),
            True,
            "2026-04-02 14:00:00",
            "manager1",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        (
            3,
            u("customer1"),
            3,
            1,
            "2026-04-15",
            "2026-04-17",
            Decimal("160"),
            Decimal("160"),
            True,
            "2026-04-03 09:00:00",
            "superadmin",
            True,
            "2026-04-10 11:00:00",
            "customer1",
            "Travel Plans Changed",
            Decimal("0.70"),
            False,
            None,
            None,
        ),
        (
            4,
            u("customer2"),
            4,
            6,
            "2026-04-20",
            "2026-04-22",
            Decimal("240"),
            Decimal("0"),
            False,
            None,
            None,
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            True,
            "2026-04-01 16:00:00",
            "reception1",
        ),
        (
            5,
            u("customer1"),
            5,
            1,
            "2026-03-25",
            "2026-03-27",
            Decimal("280"),
            Decimal("280"),
            True,
            "2026-03-20 10:00:00",
            "superadmin",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        # New: 6–10
        (
            6,
            u("customer1"),
            3,
            1,
            "2026-05-01",
            "2026-05-03",
            Decimal("160"),
            Decimal("160"),
            True,
            "2026-03-28 12:00:00",
            "manager1",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        (
            7,
            u("customer2"),
            4,
            1,
            "2026-05-10",
            "2026-05-12",
            Decimal("240"),
            Decimal("240"),
            True,
            "2026-03-29 09:00:00",
            "reception2",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        # checked_in: in-stay (relative to seed doc date ~ Mar 2026)
        (
            8,
            u("customer3"),
            6,
            1,
            "2026-03-28",
            "2026-04-05",
            Decimal("1200"),
            Decimal("600"),
            True,
            "2026-03-27 08:00:00",
            "reception1",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        # checked_out
        (
            9,
            u("customer4"),
            7,
            1,
            "2026-03-10",
            "2026-03-20",
            Decimal("1600"),
            Decimal("1600"),
            True,
            "2026-03-08 11:00:00",
            "superadmin",
            False,
            None,
            None,
            None,
            Decimal("1.00"),
            False,
            None,
            None,
        ),
        # cancelled
        (
            10,
            u("customer5"),
            8,
            2,
            "2026-06-01",
            "2026-06-04",
            Decimal("540"),
            Decimal("0"),
            False,
            None,
            None,
            True,
            "2026-03-29 15:00:00",
            "customer5",
            "Personal Reasons",
            Decimal("1.00"),
            False,
            None,
            None,
        ),
    ]

    n = 0
    for row in rows:
        (
            pk,
            user,
            rid,
            pid,
            ci,
            co,
            total,
            paid,
            conf,
            cdate,
            cby,
            canc,
            candate,
            canby,
            canreason,
            cpr,
            hold,
            hdate,
            hby,
        ) = row
        defaults = {
            "user": user,
            "room": rooms[rid],
            "platform": platforms[pid],
            "check_in": ci,
            "check_out": co,
            "total_payment": total,
            "actually_paid": paid,
            "confirmed": conf,
            "confirmation_date": _parse_dt(cdate) if cdate else None,
            "confirmed_by": cby or "",
            "canceled": canc,
            "cancelation_date": _parse_dt(candate) if candate else None,
            "canceled_by": canby or "",
            "cancelation_reason": _cancelation_reason_fk(canreason),
            "cancelation_policy_rate": cpr,
            "hold": hold,
            "holding_date": _parse_dt(hdate) if hdate else None,
            "held_by": hby or "",
        }
        Reservation.objects.update_or_create(id=pk, defaults=defaults)
        n += 1
    return n


def _seed_transactions(
    tt: dict[int, TransactionType],
    ts: dict[int, TransactionSource],
) -> int:
    """creation_date has auto_now_add; set historical timestamps via queryset.update after upsert."""
    rows = [
        (1, 1, 1, 4, Decimal("200"), "2026-04-01 10:05:00", "customer1"),
        (2, 1, 1, 4, Decimal("300"), "2026-04-05 14:00:00", "customer1"),
        (3, 2, 1, 4, Decimal("200"), "2026-04-02 14:05:00", "customer2"),
        (4, 3, 1, 4, Decimal("160"), "2026-04-03 09:05:00", "customer1"),
        (5, 3, 2, 4, Decimal("-112"), "2026-04-10 11:30:00", "superadmin"),
        (6, 5, 1, 4, Decimal("280"), "2026-03-20 10:05:00", "customer1"),
        (7, 6, 1, 4, Decimal("160"), "2026-03-28 12:10:00", "customer1"),
        (8, 7, 1, 4, Decimal("240"), "2026-03-29 09:05:00", "customer2"),
        (9, 8, 1, 4, Decimal("600"), "2026-03-27 08:15:00", "customer3"),
        (10, 9, 1, 4, Decimal("1600"), "2026-03-18 14:00:00", "customer4"),
    ]
    n = 0
    for pk, res_id, tt_id, ts_id, amount, cdate, cby in rows:
        TransactionLog.objects.update_or_create(
            id=pk,
            defaults={
                "reservation_id": res_id,
                "transaction_type": tt[tt_id],
                "transaction_source": ts[ts_id],
                "amount": amount,
                "created_by": cby,
            },
        )
        TransactionLog.objects.filter(pk=pk).update(creation_date=_parse_dt(cdate))
        n += 1
    return n


def _seed_locks(rooms: dict[int, Room]) -> int:
    """status uses LockStatus (active/inactive/error); 'online' maps to active, 'offline' to inactive."""
    specs = [
        (1, 1, "LOCK-415-001", "card_415", "code_415", "2026-04-01 10:30:00", LockStatus.ACTIVE, 85),
        (2, 2, "LOCK-504-001", "card_504", "code_504", "2026-04-01 09:15:00", LockStatus.ACTIVE, 92),
        (3, 3, "LOCK-101-001", "card_101", "code_101", "2026-03-30 18:45:00", LockStatus.ACTIVE, 78),
        (4, 4, "LOCK-102-001", "card_102", "code_102", "2026-03-31 14:20:00", LockStatus.ACTIVE, 65),
        (5, 5, "LOCK-201-001", "card_201", "code_201", "2026-04-01 08:00:00", LockStatus.INACTIVE, 88),
        (6, 6, "LOCK-301-001", "card_301", "code_301", "2026-03-29 16:30:00", LockStatus.ACTIVE, 95),
        (7, 7, "LOCK-401-001", "card_401", "code_401", "2026-03-28 11:00:00", LockStatus.ERROR, 15),
        (8, 8, "LOCK-501-001", "card_501", "code_501", "2026-04-01 07:30:00", LockStatus.ACTIVE, 90),
    ]
    n = 0
    for pk, rid, serial, cid, code, lasta, st, batt in specs:
        DoorLock.objects.update_or_create(
            id=pk,
            defaults={
                "room": rooms[rid],
                "lock_serial_number": serial,
                "card_id": cid,
                "access_code": code,
                "last_accessed": _parse_dt(lasta),
                "status": st,
                "battery_level": batt,
                "firmware_version": "2.1.0" if batt > 50 else "2.0.5",
            },
        )
        n += 1
    return n


def _seed_access_logs(users: dict[str, User]) -> int:
    u = users
    rows = [
        (1, 1, u["customer1"], "2026-04-01 10:30:00", "card", True, None),
        (2, 1, u["customer1"], "2026-04-01 18:45:00", "card", True, None),
        (3, 1, u["customer1"], "2026-04-01 22:15:00", "code", True, None),
        (4, 2, u["customer2"], "2026-04-01 09:15:00", "card", True, None),
        (5, 2, u["customer2"], "2026-04-01 14:30:00", "card", True, None),
        (6, 3, None, "2026-03-30 19:00:00", "card", False, "Invalid card"),
        (7, 3, None, "2026-03-30 19:01:00", "code", False, "Invalid code"),
        (8, 4, u["housekeeping1"], "2026-03-31 10:00:00", "card", True, None),
        (9, 5, u["maintenance1"], "2026-04-01 08:00:00", "card", True, None),
        (10, 6, u["customer3"], "2026-03-29 11:00:00", "code", True, None),
        (11, 7, u["staff1"], "2026-03-28 09:00:00", "card", True, None),
        (12, 8, None, "2026-04-01 20:00:00", "code", False, "Invalid code"),
        (13, 1, u["reception1"], "2026-04-02 07:00:00", "card", True, None),
        (14, 2, u["housekeeping2"], "2026-04-02 12:00:00", "card", True, None),
        (15, 3, u["maintenance2"], "2026-04-03 14:30:00", "card", True, None),
        (16, 4, u["customer4"], "2026-03-15 10:00:00", "card", True, None),
        (17, 5, u["customer5"], "2026-03-16 08:30:00", "code", True, None),
        (18, 6, None, "2026-03-30 21:00:00", "card", False, "Invalid card"),
        (19, 7, u["manager1"], "2026-03-27 16:00:00", "card", True, None),
    ]
    n = 0
    for pk, lid, user, ats, method, ok, err in rows:
        lock = DoorLock.objects.get(pk=lid)
        AccessLog.objects.update_or_create(
            id=pk,
            defaults={
                "lock": lock,
                "user": user,
                "access_method": method,
                "success": ok,
                "error_message": err or "",
            },
        )
        AccessLog.objects.filter(pk=pk).update(access_time=_parse_dt(ats))
        n += 1
    return n


def _seed_maintenance(users: dict[str, User], rooms: dict[int, Room]) -> int:
    u = users
    rows = [
        (1, 7, u["manager1"], "2026-04-05 09:00:00", "2026-04-05 17:00:00", "repair", "scheduled", "Battery replacement needed"),
        (2, 3, u["manager2"], "2026-04-06 10:00:00", "2026-04-06 14:00:00", "cleaning", "scheduled", "Deep cleaning requested"),
        (3, 1, u["staff1"], "2026-04-03 08:00:00", "2026-04-03 12:00:00", "inspection", "completed", "Monthly safety inspection"),
        (4, 2, u["staff2"], "2026-04-04 08:00:00", "2026-04-04 12:00:00", "inspection", "scheduled", "Monthly safety inspection"),
        (5, 6, u["maintenance1"], "2026-04-08 10:00:00", "2026-04-08 14:00:00", "hvac", "in_progress", "Filter replacement"),
        (6, 4, u["reception3"], "2026-04-09 09:00:00", "2026-04-09 11:00:00", "plumbing", "scheduled", "Leak check"),
        (7, 5, u["manager1"], "2026-03-20 08:00:00", "2026-03-20 12:00:00", "deep_clean", "completed", "Post-event cleaning"),
        (8, 8, u["maintenance2"], "2026-04-12 15:00:00", "2026-04-12 18:00:00", "electrical", "scheduled", "Socket inspection"),
    ]
    n = 0
    for pk, rid, sched, start, end, mtype, stat, notes in rows:
        MaintenanceSchedule.objects.update_or_create(
            id=pk,
            defaults={
                "room": rooms[rid],
                "scheduled_by": sched,
                "start_datetime": _parse_dt(start),
                "end_datetime": _parse_dt(end),
                "maintenance_type": mtype,
                "status": stat,
                "notes": notes,
            },
        )
        n += 1
    return n


class Command(BaseCommand):
    help = "Seed Stayline reference data, users, rooms, reservations, locks, and maintenance (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--print-password-hashes",
            action="store_true",
            help="Print Django make_password() hashes for SQL scripts, then exit.",
        )

    def handle(self, *args, **options):
        if options["print_password_hashes"]:
            self.stdout.write("-- Hashes for SQL (password -> pbkdf2) --")
            mapping = [
                ("Stayline@2026! (superadmin)", PW_SUPER),
                ("Manager@2026!", PW_MANAGER),
                ("Reception@2026!", PW_RECEPTION),
                ("Customer@2026!", PW_CUSTOMER),
                ("Staff@2026!", PW_STAFF),
                ("Housekeeping@2026!", PW_HOUSEKEEPING),
                ("Maintenance@2026!", PW_MAINTENANCE),
            ]
            for label, pwd in mapping:
                self.stdout.write(f"{label}\n{make_password(pwd)}\n")
            return

        summary: dict[str, int] = {}

        with transaction.atomic():
            types = _ensure_user_types()
            summary["user_types"] = len(types)

            for spec in USER_SPECS:
                _upsert_user(spec, types)
            for spec in SQL_DEMO_USER_SPECS:
                _upsert_user_by_email(spec, types)
            summary["users"] = User.objects.count()

            demo_usernames = [s["username"] for s in USER_SPECS] + [s["username"] for s in SQL_DEMO_USER_SPECS]
            users_by_username = {u.username: u for u in User.objects.filter(username__in=demo_usernames)}

            rtypes = _seed_room_types()
            summary["room_types"] = len(rtypes)

            rstatus = _seed_room_status_rows()
            summary["room_statuses"] = len(rstatus)

            if _table_exists("amenity"):
                amenities = _seed_amenities()
                summary["amenities"] = len(amenities)
            else:
                amenities = {}
                summary["amenities"] = 0

            rooms = _seed_rooms(rtypes, rstatus)
            summary["rooms"] = len(rooms)

            if amenities and _table_exists("room_amenity"):
                summary["room_amenity_links"] = _seed_room_amenities(rooms, amenities)
            else:
                summary["room_amenity_links"] = 0

            platforms = _seed_platforms()
            summary["platforms"] = len(platforms)

            summary["room_platform_links"] = _seed_room_platforms(rooms, platforms)

            _seed_cancel_reasons()
            summary["cancelation_reasons"] = CancelationReason.objects.count()

            tt, ts = _seed_txn_meta()
            summary["transaction_types"] = len(tt)
            summary["transaction_sources"] = len(ts)

            summary["reservations"] = _seed_reservations(users_by_username, rooms, platforms)

            summary["transaction_logs"] = _seed_transactions(tt, ts)

            if _table_exists("door_lock"):
                summary["door_locks"] = _seed_locks(rooms)
            else:
                summary["door_locks"] = 0

            if _table_exists("access_log") and summary["door_locks"]:
                summary["access_logs"] = _seed_access_logs(users_by_username)
            else:
                summary["access_logs"] = 0

            if _table_exists("maintenance_schedule"):
                summary["maintenance_schedules"] = _seed_maintenance(users_by_username, rooms)
            else:
                summary["maintenance_schedules"] = 0

        self.stdout.write(self.style.SUCCESS("seed_data completed."))
        for k, v in summary.items():
            self.stdout.write(f"  {k}: {v}")
