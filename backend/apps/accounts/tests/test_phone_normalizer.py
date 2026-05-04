"""Tests for E.164 phone normalization."""
import pytest

from apps.accounts.phone_normalizer import (
    normalize_phone_to_e164,
    normalize_phone_try_regions,
    region_from_nationality,
    validate_phone_number,
)


def test_region_from_nationality_iso2():
    assert region_from_nationality("eg") == "EG"
    assert region_from_nationality("AE") == "AE"


def test_region_from_nationality_iso2_real_countries_not_blocked():
    """Mobile app sends phone-picker ISO2 as ``nationality``; these must map for libphonenumber hints."""
    assert region_from_nationality("DE") == "DE"
    assert region_from_nationality("FR") == "FR"
    assert region_from_nationality("AR") == "AR"
    assert region_from_nationality("UR") == "UR"


def test_region_from_nationality_en_still_unmapped():
    assert region_from_nationality("EN") is None


def test_region_from_nationality_text():
    assert region_from_nationality("Egyptian") == "EG"
    assert region_from_nationality("Saudi Arabia") == "SA"


@pytest.mark.parametrize(
    "raw,region,expected",
    [
        ("+971 501 000 001", None, "+971501000001"),
        ("01004911165", "EG", "+201004911165"),
        ("0555400675", "SA", "+966555400675"),
        ("07817412075", "GB", "+447817412075"),
        ("+1 650 253 0000", None, "+16502530000"),
        # Extra trailing digit (common OTA typos) — trimmed via retry
        ("9665554006750", "SA", "+966555400675"),
    ],
)
def test_normalize_e164(raw, region, expected):
    assert normalize_phone_to_e164(raw, region) == expected


def test_normalize_phone_try_regions_falls_through_regions():
    """When earlier regions cannot parse the string, later ones are tried."""
    assert normalize_phone_try_regions("01004911165", ("US", "GB", "EG")) == "+201004911165"


def test_normalize_phone_try_regions_dedupes_regions():
    assert normalize_phone_try_regions("0555400675", ("SA", "SA", "EG")) == "+966555400675"


def test_normalize_phone_try_regions_intl_without_region_hint():
    assert normalize_phone_try_regions("+966555400675", ("EG",)) == "+966555400675"


def test_validate_empty_allowed():
    ok, norm, err = validate_phone_number("", None)
    assert ok and norm is None and err is None


def test_validate_invalid():
    ok, norm, err = validate_phone_number("123", "EG")
    assert not ok and norm is None
