"""
E.164 phone normalization using Google's libphonenumber (``phonenumbers``).

Stored format: ``+[country code][subscriber]`` (e.g. ``+201004911165``), max 16 chars
including ``+`` for DB ``varchar(20)``.
"""
from __future__ import annotations

import re
from typing import Optional, Tuple

import phonenumbers
from phonenumbers import NumberParseException, PhoneNumberFormat, is_valid_number

# Nationality / free-text country hints → ISO 3166-1 alpha-2
_NATIONALITY_REGION_MAP: tuple[tuple[str, str], ...] = (
    ("UNITED ARAB EMIRATES", "AE"),
    ("UAE", "AE"),
    ("EGYPT", "EG"),
    ("EGYPTIAN", "EG"),
    ("SAUDI ARABIA", "SA"),
    ("SAUDI", "SA"),
    ("KUWAIT", "KW"),
    ("QATAR", "QA"),
    ("BAHRAIN", "BH"),
    ("OMAN", "OM"),
    ("JORDAN", "JO"),
    ("LEBANON", "LB"),
    ("IRAQ", "IQ"),
    ("YEMEN", "YE"),
    ("SYRIA", "SY"),
    ("MOROCCO", "MA"),
    ("ALGERIA", "DZ"),
    ("TUNISIA", "TN"),
    ("LIBYA", "LY"),
    ("SUDAN", "SD"),
    ("NIGERIA", "NG"),
    ("SOUTH AFRICA", "ZA"),
    ("KENYA", "KE"),
    ("GHANA", "GH"),
    ("UNITED STATES", "US"),
    ("USA", "US"),
    ("CANADA", "CA"),
    ("UNITED KINGDOM", "GB"),
    ("BRITAIN", "GB"),
    ("FRANCE", "FR"),
    ("GERMANY", "DE"),
    ("SPAIN", "ES"),
    ("ITALY", "IT"),
    ("CHINA", "CN"),
    ("JAPAN", "JP"),
    ("INDIA", "IN"),
    ("PAKISTAN", "PK"),
    ("RUSSIA", "RU"),
    ("UKRAINE", "UA"),
    ("TURKEY", "TR"),
    ("BRAZIL", "BR"),
    ("MEXICO", "MX"),
    ("AUSTRALIA", "AU"),
    ("NEW ZEALAND", "NZ"),
    ("INDONESIA", "ID"),
    ("MALAYSIA", "MY"),
    ("SINGAPORE", "SG"),
    ("THAILAND", "TH"),
    ("VIETNAM", "VN"),
    ("PHILIPPINES", "PH"),
    ("SOUTH KOREA", "KR"),
    ("KOREA", "KR"),
    ("POLAND", "PL"),
    ("NETHERLANDS", "NL"),
    ("BELGIUM", "BE"),
    ("SWITZERLAND", "CH"),
    ("AUSTRIA", "AT"),
    ("SWEDEN", "SE"),
    ("NORWAY", "NO"),
    ("DENMARK", "DK"),
    ("FINLAND", "FI"),
    ("GREECE", "GR"),
    ("PORTUGAL", "PT"),
    ("IRELAND", "IE"),
    ("CZECH", "CZ"),
    ("HUNGARY", "HU"),
    ("ROMANIA", "RO"),
    ("BULGARIA", "BG"),
    ("CROATIA", "HR"),
    ("SERBIA", "RS"),
    ("ISRAEL", "IL"),
    ("IRAN", "IR"),
    ("ARGENTINA", "AR"),
    ("CHILE", "CL"),
    ("COLOMBIA", "CO"),
    ("PERU", "PE"),
    ("ECUADOR", "EC"),
    ("TAIWAN", "TW"),
    ("HONG KONG", "HK"),
    ("MACAU", "MO"),
    ("COSTA RICA", "CR"),
)


_ISO2_ALIASES = {"UK": "GB"}

# Values that look like ISO2 but are not countries (avoid using as libphonenumber default_region).
# Do **not** list real ISO 3166-1 alpha-2 countries here: the mobile app sends the phone picker's
# country code as ``nationality`` (e.g. DE, FR, AR, UR), and blocking those broke E.164 validation
# for Germany, France, Argentina, Uruguay, etc.
_LANGUAGE_CODES_NOT_COUNTRY = frozenset({"EN"})


def _e164_digit_count_ok(e164: str) -> bool:
    """PostgreSQL ``users_mobile_check``: optional + then 10–15 digits (ITU-T E.164 max 15 digits)."""
    d = re.sub(r"\D", "", e164)
    return 10 <= len(d) <= 15


def region_from_nationality(nationality: str | None) -> str | None:
    """Map ``User.nationality`` (e.g. ``QA``, ``Egyptian``) to ISO region (e.g. ``EG``)."""
    if not nationality:
        return None
    n = str(nationality).strip().upper()
    if len(n) == 2 and n.isalpha():
        if n in _LANGUAGE_CODES_NOT_COUNTRY:
            return None
        return _ISO2_ALIASES.get(n, n)
    for needle, code in _NATIONALITY_REGION_MAP:
        if needle in n:
            return code
    return None


def _strip_formatting(phone: str) -> str:
    return re.sub(r"[\s\-().]", "", phone.strip())


def compact_phone(phone: str) -> str:
    """Strip spaces/dashes/parens; use to compare DB value to E.164 output."""
    return _strip_formatting(phone)


def normalize_phone_to_e164(
    phone: str | None,
    default_region: str | None = None,
) -> str | None:
    """
    Return **E.164** (``+`` + digits) or ``None`` if the number cannot be parsed as valid.

    ``default_region`` is ISO 3166-1 alpha-2 (``EG``, ``SA``, …) or a nationality string
    mappable via :func:`region_from_nationality`.
    """
    if phone is None:
        return None
    raw = _strip_formatting(str(phone))
    if not raw:
        return None

    region: str | None = None
    if default_region:
        dr = str(default_region).strip().upper()
        if len(dr) == 2 and dr.isalpha():
            region = dr
        else:
            region = region_from_nationality(dr)

    # Order matters: try international ``+digits`` before ``(raw, region)`` so a stored
    # language code (e.g. ``de`` → DE) does not mis-parse Chinese digit strings as German.
    candidates: list[tuple[str, str | None]] = []
    if raw.startswith("+"):
        candidates.append((raw, None))
    if raw.isdigit() and not raw.startswith("0"):
        candidates.append(("+" + raw, None))
    if region:
        candidates.append((raw, region))

    seen: set[tuple[str, str | None]] = set()
    ordered: list[tuple[str, str | None]] = []
    for item in candidates:
        if item not in seen:
            seen.add(item)
            ordered.append(item)

    for number, reg in ordered:
        try:
            parsed = phonenumbers.parse(number, reg)
        except NumberParseException:
            continue
        if is_valid_number(parsed):
            e164 = phonenumbers.format_number(parsed, PhoneNumberFormat.E164)
            if _e164_digit_count_ok(e164):
                return e164
    # Trailing digit typo (e.g. 9665554006750 → 966555400675) or +86… with extra digit
    if raw.isdigit() and not raw.startswith("0") and len(raw) >= 12:
        for drop in (1, 2, 3):
            shorter = raw[:-drop]
            if len(shorter) < 10:
                break
            retry = normalize_phone_to_e164(shorter, default_region)
            if retry:
                return retry
    return None


def validate_phone_number(
    phone: str | None,
    default_region: str | None = None,
) -> tuple[bool, Optional[str], Optional[str]]:
    """
    Validate and normalize. Empty input → ``(True, None, None)`` for optional API fields.
    """
    if phone is None or not str(phone).strip():
        return True, None, None
    normalized = normalize_phone_to_e164(phone, default_region)
    if not normalized:
        return False, None, "Invalid phone number format"
    try:
        parsed = phonenumbers.parse(normalized, None)
        if not is_valid_number(parsed):
            return False, None, "Phone number is not valid"
        e164 = phonenumbers.format_number(parsed, PhoneNumberFormat.E164)
        if not _e164_digit_count_ok(e164):
            return False, None, "Phone number length is invalid for E.164"
        return True, e164, None
    except NumberParseException as exc:
        return False, None, str(exc)


# Alias for call sites that use the spec name ``normalize_phone_number``
normalize_phone_number = normalize_phone_to_e164


def normalize_phone_try_regions(
    phone: str | None,
    regions: list[str | None] | tuple[str | None, ...],
) -> str | None:
    """
    Try international parse first (no default region), then each ISO region in order.
    Avoids mis-classifying e.g. Chinese numbers when nationality was stored as a language code.
    """
    n = normalize_phone_to_e164(phone, None)
    if n:
        return n
    seen: set[str] = set()
    for reg in regions:
        if not reg:
            continue
        r = str(reg).strip().upper()
        if len(r) != 2 or not r.isalpha():
            continue
        if r in seen:
            continue
        seen.add(r)
        n = normalize_phone_to_e164(phone, r)
        if n:
            return n
    return None


def normalize_phone_for_storage(
    phone: str | None,
    nationality: str | None = None,
) -> str | None:
    """
    Best-effort E.164 for DB storage. Blank input → ``None``.

    Uses ``User.nationality``-style hints via :func:`region_from_nationality`, then
    ``settings.PHONE_NORMALIZE_GUESS_REGIONS`` so national formats (e.g. ``033…``)
    can be resolved without the client sending ``+``.
    """
    if phone is None or not str(phone).strip():
        return None
    reg = region_from_nationality(nationality)
    n = normalize_phone_to_e164(phone, reg)
    if n:
        return n
    from django.conf import settings

    regions = getattr(settings, "PHONE_NORMALIZE_GUESS_REGIONS", ())
    return normalize_phone_try_regions(phone, regions)
