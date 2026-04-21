import argparse
import csv
import hashlib
import json
import logging
import os
import sys
import time
from dataclasses import dataclass
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any
from urllib.parse import urljoin

import pyodbc
import requests


DEFAULT_DB_PASSWORD = "pradlock"
DEFAULT_ODBC_DRIVER = "Microsoft Access Driver (*.mdb, *.accdb)"
DEFAULT_OUTPUT_MODE = "api"
DEFAULT_TABLES = [
    "GuestInfo",
    "CardInfo",
    "RoomInfo",
    "BuildingInfo",
    "CaoZuoInfo",
    "CKCard",
    "Dai",
    "LogInfo",
    "OperatorInfo",
    "RecordOpen",
    "RegInfo",
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Sync CardLock MDB data to a website API.")
    parser.add_argument(
        "--config",
        default=str(Path(__file__).with_name("config.json")),
        help="Path to the sync config JSON file.",
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Run a single sync pass and exit.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Build events and print them without sending requests.",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )
    return parser.parse_args()


def setup_logging(verbose: bool) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as handle:
        json.dump(payload, handle, indent=2, sort_keys=True)
        handle.write("\n")
        temp_name = handle.name
    os.replace(temp_name, path)


def to_json_value(value: Any) -> Any:
    if isinstance(value, datetime):
        if value.year < 1900:
            return None
        return value.isoformat()
    if isinstance(value, date):
        if value.year < 1900:
            return None
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, bool):
        return value
    return value


def compact_hash(payload: dict[str, Any]) -> str:
    normalized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


@dataclass
class SyncEvent:
    category: str
    key: str
    event_type: str
    row_data: dict[str, Any]
    snapshot: dict[str, Any] | None

    def as_payload(self, hotel_id: str, device_id: str, source_name: str) -> dict[str, Any]:
        return {
            "hotel_id": hotel_id,
            "device_id": device_id,
            "source": source_name,
            "source_table": self.category,
            "source_key": self.key,
            "event_type": self.event_type,
            "event_time": datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "data": self.row_data,
        }


class ConfigError(Exception):
    pass


class CardLockSyncAgent:
    def __init__(self, config_path: Path, dry_run: bool = False) -> None:
        self.config_path = config_path.resolve()
        self.dry_run = dry_run
        self.config = self._load_config()
        self.state_path = self._resolve_path(self.config["state_file"])
        self.csv_output_dir = self._resolve_path(self.config["csv_output_dir"])
        self.state = self._load_state()
        self.session = requests.Session()
        headers = self.config["api"].get("headers", {})
        if headers:
            self.session.headers.update(headers)
        self.session.headers.setdefault("Content-Type", "application/json")

    def _resolve_path(self, value: str | Path) -> Path:
        """Relative paths are anchored to the config file’s folder (not the shell cwd)."""
        p = Path(value).expanduser()
        if not p.is_absolute():
            p = (self.config_path.parent / p).resolve()
        return p

    def _load_config(self) -> dict[str, Any]:
        if not self.config_path.exists():
            raise ConfigError(
                f"Config file not found: {self.config_path}. Create it from config.example.json first."
            )

        config = load_json(self.config_path)
        config.setdefault("source_name", "cardlock")
        config.setdefault("poll_interval_seconds", 10)
        config.setdefault("request_timeout_seconds", 15)
        config.setdefault("verify_tls", True)
        config.setdefault("db_password", DEFAULT_DB_PASSWORD)
        config.setdefault("db_driver", DEFAULT_ODBC_DRIVER)
        config.setdefault("output_mode", DEFAULT_OUTPUT_MODE)
        config.setdefault("csv_output_dir", str(self.config_path.with_name("csv_out")))

        required = [
            "hotel_id",
            "device_id",
            "database_path",
            "state_file",
        ]
        missing = [name for name in required if not config.get(name)]
        if missing:
            raise ConfigError(f"Missing required config values: {', '.join(missing)}")

        api = config.get("api") or {}
        config["api"] = api
        if not isinstance(api, dict):
            raise ConfigError("api must be a JSON object.")

        endpoints = api.get("endpoints", {})
        output_mode = str(config["output_mode"]).lower()
        if output_mode not in {"api", "csv"}:
            raise ConfigError("output_mode must be either 'api' or 'csv'.")

        if output_mode == "api" and not self.dry_run and not api.get("events_endpoint") and not endpoints:
            raise ConfigError("Configure api.events_endpoint or api.endpoints before running.")

        return config

    def _load_state(self) -> dict[str, Any]:
        if self.state_path.exists():
            return load_json(self.state_path)
        return {
            "snapshots": {
                table: {} for table in DEFAULT_TABLES
            }
        }

    def _save_state(self) -> None:
        write_json_atomic(self.state_path, self.state)

    def _connect(self) -> pyodbc.Connection:
        db_path = Path(self.config["database_path"]).resolve()
        conn_str = (
            f"DRIVER={{{self.config['db_driver']}}};"
            f"DBQ={db_path};"
            f"PWD={self.config['db_password']};"
        )
        logging.debug("Opening MDB connection to %s", db_path)
        return pyodbc.connect(conn_str, timeout=5)

    def _fetch_rows(self, cursor: pyodbc.Cursor, query: str) -> list[dict[str, Any]]:
        rows = cursor.execute(query).fetchall()
        columns = [column[0] for column in cursor.description]
        result: list[dict[str, Any]] = []
        for row in rows:
            item = {name: to_json_value(value) for name, value in zip(columns, row)}
            result.append(item)
        return result

    def _guest_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        previous = self.state["snapshots"].setdefault("GuestInfo", {})
        events: list[SyncEvent] = []
        current_keys: set[str] = set()

        for row in rows:
            key = str(row["ID"])
            current_keys.add(key)
            snapshot = {
                "hash": compact_hash(row),
                "flag": row.get("Flag"),
                "go_time": row.get("GoTime"),
                "row": row,
            }
            old = previous.get(key)
            if old == snapshot:
                continue

            flag = str(row.get("Flag") or "")
            if old is None:
                event_type = "guest_checked_out" if flag == "CheckOut" else "guest_checked_in"
            elif flag == "CheckOut" and old.get("flag") != "CheckOut":
                event_type = "guest_checked_out"
            else:
                event_type = "guest_updated"

            events.append(
                SyncEvent(
                    category="GuestInfo",
                    key=key,
                    event_type=event_type,
                    row_data=row,
                    snapshot=snapshot,
                )
            )
        events.extend(self._deleted_events("GuestInfo", previous, current_keys, "guest_deleted"))
        return events

    def _generic_events(
        self,
        rows: list[dict[str, Any]],
        category: str,
        key_builder: Any,
        create_event: str,
        update_event: str,
        delete_event: str,
        tracked_fields: list[str] | None = None,
    ) -> list[SyncEvent]:
        previous = self.state["snapshots"].setdefault(category, {})
        events: list[SyncEvent] = []
        current_keys: set[str] = set()

        for row in rows:
            key = str(key_builder(row))
            current_keys.add(key)
            snapshot = {
                "hash": compact_hash(row),
                "row": row,
            }
            for field in tracked_fields or []:
                snapshot[field] = row.get(field)
            old = previous.get(key)
            if old == snapshot:
                continue

            event_type = create_event if old is None else update_event
            events.append(
                SyncEvent(
                    category=category,
                    key=key,
                    event_type=event_type,
                    row_data=row,
                    snapshot=snapshot,
                )
            )

        events.extend(self._deleted_events(category, previous, current_keys, delete_event))
        return events

    def _card_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        previous = self.state["snapshots"].setdefault("CardInfo", {})
        events: list[SyncEvent] = []
        current_keys: set[str] = set()

        for row in rows:
            key = str(row["ID"])
            current_keys.add(key)
            snapshot = {
                "hash": compact_hash(row),
                "status": row.get("Status"),
                "room": row.get("BldRoomNo"),
                "row": row,
            }
            old = previous.get(key)
            if old == snapshot:
                continue

            if old is None:
                event_type = "card_issued"
            elif old.get("status") != row.get("Status"):
                event_type = "card_status_changed"
            else:
                event_type = "card_updated"

            events.append(
                SyncEvent(
                    category="CardInfo",
                    key=key,
                    event_type=event_type,
                    row_data=row,
                    snapshot=snapshot,
                )
            )
        events.extend(self._deleted_events("CardInfo", previous, current_keys, "card_deleted"))
        return events

    def _room_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        previous = self.state["snapshots"].setdefault("RoomInfo", {})
        events: list[SyncEvent] = []
        current_keys: set[str] = set()

        for row in rows:
            key = f"{row.get('BldNo')}-{row.get('FlrNo')}-{row.get('RomID')}"
            current_keys.add(key)
            snapshot = {
                "hash": compact_hash(row),
                "status": row.get("Status"),
                "room_no": row.get("RoomNo"),
                "row": row,
            }
            old = previous.get(key)
            if old == snapshot:
                continue

            if old is None:
                event_type = "room_snapshot"
            elif old.get("status") != row.get("Status"):
                event_type = "room_status_changed"
            else:
                event_type = "room_updated"

            events.append(
                SyncEvent(
                    category="RoomInfo",
                    key=key,
                    event_type=event_type,
                    row_data=row,
                    snapshot=snapshot,
                )
            )
        events.extend(self._deleted_events("RoomInfo", previous, current_keys, "room_deleted"))
        return events

    def _building_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "BuildingInfo",
            key_builder=lambda row: row["BldNo"],
            create_event="building_snapshot",
            update_event="building_updated",
            delete_event="building_deleted",
            tracked_fields=["BldName"],
        )

    def _caozuo_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "CaoZuoInfo",
            key_builder=lambda row: compact_hash(row),
            create_event="operation_snapshot",
            update_event="operation_updated",
            delete_event="operation_deleted",
            tracked_fields=["OperatorName", "WorkTime", "Work"],
        )

    def _ckcard_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "CKCard",
            key_builder=lambda row: f"{row.get('CardData')}|{row.get('CardUID')}|{row.get('SIDREADER4')}",
            create_event="ckcard_snapshot",
            update_event="ckcard_updated",
            delete_event="ckcard_deleted",
            tracked_fields=["CardData", "CardUID", "SIDREADER4"],
        )

    def _dai_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "Dai",
            key_builder=lambda row: row["CardType"],
            create_event="dai_snapshot",
            update_event="dai_updated",
            delete_event="dai_deleted",
            tracked_fields=["CardType", "Dai"],
        )

    def _log_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "LogInfo",
            key_builder=lambda row: row["ID"],
            create_event="log_snapshot",
            update_event="log_updated",
            delete_event="log_deleted",
            tracked_fields=["OperatorName", "LogTime", "ExitTime"],
        )

    def _operator_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "OperatorInfo",
            key_builder=lambda row: row["GongHao"],
            create_event="operator_snapshot",
            update_event="operator_updated",
            delete_event="operator_deleted",
            tracked_fields=["Name", "QuanXian"],
        )

    def _record_open_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "RecordOpen",
            key_builder=lambda row: f"{row.get('OrderFlag')}|{row.get('OpenTime')}|{row.get('RecData')}",
            create_event="record_open_snapshot",
            update_event="record_open_updated",
            delete_event="record_open_deleted",
            tracked_fields=["OrderFlag", "OpenTime"],
        )

    def _reginfo_events(self, rows: list[dict[str, Any]]) -> list[SyncEvent]:
        return self._generic_events(
            rows,
            "RegInfo",
            key_builder=lambda row: f"{row.get('RegDate')}|{row.get('Registor')}",
            create_event="reg_snapshot",
            update_event="reg_updated",
            delete_event="reg_deleted",
            tracked_fields=["RegDate", "Registor"],
        )

    def _deleted_events(
        self,
        category: str,
        previous: dict[str, Any],
        current_keys: set[str],
        event_type: str,
    ) -> list[SyncEvent]:
        events: list[SyncEvent] = []
        deleted_keys = sorted(set(previous.keys()) - current_keys)

        for key in deleted_keys:
            old = previous[key]
            row = dict(old.get("row") or {})
            row["_deleted"] = True
            events.append(
                SyncEvent(
                    category=category,
                    key=key,
                    event_type=event_type,
                    row_data=row,
                    snapshot=None,
                )
            )

        return events

    def _build_events(self, cursor: pyodbc.Cursor) -> list[SyncEvent]:
        guest_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              ID,
              BldRoomNo,
              Name,
              Sex,
              CType,
              CNo,
              ComeTime,
              GoTime,
              CardID,
              Flag,
              BeiZhu,
              Price,
              YaJin
            FROM [GuestInfo]
            ORDER BY ID
            """,
        )
        card_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              ID,
              CardData,
              Holder,
              GongHao,
              BeiZhu,
              Status,
              OffLine,
              [Operator] AS OperatorName,
              BldRoomNo,
              FKTime,
              GoTime
            FROM [CardInfo]
            ORDER BY ID
            """,
        )
        room_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              BldNo,
              FlrNo,
              RomID,
              RoomNo,
              sType,
              Status,
              Price,
              Dai,
              CardCount,
              MaxCards,
              BeiZhu,
              ReservCkIn,
              FirstCkOut,
              HourRateStartup,
              HourRatePrice,
              OffLine
            FROM [RoomInfo]
            ORDER BY BldNo, FlrNo, RomID
            """,
        )
        building_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              BldNo,
              BldName
            FROM [BuildingInfo]
            ORDER BY BldNo
            """,
        )
        caozuo_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              [Operator] AS OperatorName,
              [Time] AS WorkTime,
              Work
            FROM [CaoZuoInfo]
            ORDER BY [Time], [Operator]
            """,
        )
        ckcard_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              CardData,
              CardUID,
              SIDREADER4
            FROM [CKCard]
            ORDER BY CardData, CardUID, SIDREADER4
            """,
        )
        dai_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              CardType,
              Dai
            FROM [Dai]
            ORDER BY CardType
            """,
        )
        log_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              ID,
              [Operator] AS OperatorName,
              LogTime,
              ExitTime
            FROM [LogInfo]
            ORDER BY ID
            """,
        )
        operator_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              GongHao,
              Name,
              MiMa,
              QuanXian,
              BeiZhu
            FROM [OperatorInfo]
            ORDER BY GongHao
            """,
        )
        record_open_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              OrderFlag,
              RecData,
              OpenTime
            FROM [RecordOpen]
            ORDER BY OpenTime, OrderFlag
            """,
        )
        reginfo_rows = self._fetch_rows(
            cursor,
            """
            SELECT
              RegDate,
              Registor
            FROM [RegInfo]
            ORDER BY RegDate, Registor
            """,
        )

        events: list[SyncEvent] = []
        events.extend(self._guest_events(guest_rows))
        events.extend(self._card_events(card_rows))
        events.extend(self._room_events(room_rows))
        events.extend(self._building_events(building_rows))
        events.extend(self._caozuo_events(caozuo_rows))
        events.extend(self._ckcard_events(ckcard_rows))
        events.extend(self._dai_events(dai_rows))
        events.extend(self._log_events(log_rows))
        events.extend(self._operator_events(operator_rows))
        events.extend(self._record_open_events(record_open_rows))
        events.extend(self._reginfo_events(reginfo_rows))
        return events

    def _endpoint_for(self, event: SyncEvent) -> str:
        api_config = self.config["api"]
        endpoint = api_config.get("events_endpoint")
        if not endpoint:
            endpoint = api_config.get("endpoints", {}).get(event.category)
        if not endpoint:
            raise ConfigError(f"No endpoint configured for {event.category}")

        base_url = api_config.get("base_url", "")
        if endpoint.startswith("http://") or endpoint.startswith("https://"):
            return endpoint
        if not base_url:
            raise ConfigError(f"base_url is required when endpoint is relative: {endpoint}")
        return urljoin(base_url.rstrip("/") + "/", endpoint.lstrip("/"))

    def _send_event(self, event: SyncEvent) -> None:
        payload = event.as_payload(
            hotel_id=self.config["hotel_id"],
            device_id=self.config["device_id"],
            source_name=self.config["source_name"],
        )

        if self.dry_run:
            logging.info("DRY RUN %s %s", event.category, event.event_type)
            logging.info("%s", json.dumps(payload, ensure_ascii=False))
            return

        output_mode = str(self.config["output_mode"]).lower()
        if output_mode == "csv":
            self._write_event_to_csv(event, payload)
            return

        url = self._endpoint_for(event)
        response = self.session.post(
            url,
            json=payload,
            timeout=self.config["request_timeout_seconds"],
            verify=self.config["verify_tls"],
        )
        response.raise_for_status()
        logging.info(
            "Synced %s key=%s event=%s status=%s",
            event.category,
            event.key,
            event.event_type,
            response.status_code,
        )

    def _write_event_to_csv(self, event: SyncEvent, payload: dict[str, Any]) -> None:
        output_dir = self.csv_output_dir
        output_dir.mkdir(parents=True, exist_ok=True)

        file_path = output_dir / f"{event.category}.csv"
        fieldnames = [
            "hotel_id",
            "device_id",
            "source",
            "source_table",
            "source_key",
            "event_type",
            "event_time",
            "data_json",
        ]
        row = {
            "hotel_id": payload["hotel_id"],
            "device_id": payload["device_id"],
            "source": payload["source"],
            "source_table": payload["source_table"],
            "source_key": payload["source_key"],
            "event_type": payload["event_type"],
            "event_time": payload["event_time"],
            "data_json": json.dumps(payload["data"], ensure_ascii=False, sort_keys=True),
        }

        write_header = not file_path.exists() or file_path.stat().st_size == 0
        with file_path.open("a", encoding="utf-8-sig", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            if write_header:
                writer.writeheader()
            writer.writerow(row)

        logging.info(
            "Saved %s key=%s event=%s to %s",
            event.category,
            event.key,
            event.event_type,
            file_path,
        )

    def _ensure_csv_files_exist(self) -> None:
        if str(self.config["output_mode"]).lower() != "csv":
            return

        output_dir = self.csv_output_dir
        try:
            output_dir.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise ConfigError(
                f"Cannot create csv_output_dir {output_dir}: {exc}. "
                f"Use a path on an existing drive (e.g. {self.config_path.parent / 'csv_out'}) "
                "or set output_mode to api."
            ) from exc
        fieldnames = [
            "hotel_id",
            "device_id",
            "source",
            "source_table",
            "source_key",
            "event_type",
            "event_time",
            "data_json",
        ]

        for table in DEFAULT_TABLES:
            file_path = output_dir / f"{table}.csv"
            if file_path.exists():
                continue
            with file_path.open("w", encoding="utf-8-sig", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=fieldnames)
                writer.writeheader()

    def _apply_snapshot(self, event: SyncEvent) -> None:
        bucket = self.state["snapshots"].setdefault(event.category, {})
        if event.snapshot is None:
            bucket.pop(event.key, None)
            return
        bucket[event.key] = event.snapshot

    def run_once(self) -> int:
        self._ensure_csv_files_exist()

        with self._connect() as connection:
            cursor = connection.cursor()
            events = self._build_events(cursor)

        if not events:
            logging.info("No new changes found.")
            return 0

        logging.info("Built %s event(s) to process.", len(events))

        for event in events:
            self._send_event(event)
            if not self.dry_run:
                self._apply_snapshot(event)
                self._save_state()

        return len(events)

    def run_forever(self) -> None:
        interval = self.config["poll_interval_seconds"]
        while True:
            try:
                self.run_once()
            except KeyboardInterrupt:
                raise
            except Exception:
                logging.exception("Sync cycle failed.")
            time.sleep(interval)


def main() -> int:
    args = parse_args()
    setup_logging(args.verbose)

    try:
        agent = CardLockSyncAgent(Path(args.config), dry_run=args.dry_run)
    except ConfigError as exc:
        logging.error("%s", exc)
        return 1

    try:
        if args.once:
            agent.run_once()
        else:
            agent.run_forever()
    except KeyboardInterrupt:
        logging.info("Stopped by user.")
        return 0
    except Exception:
        logging.exception("Fatal sync error.")
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
