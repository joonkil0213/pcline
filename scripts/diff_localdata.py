#!/usr/bin/env python3
"""피씨라인 '변동 공지' 데이터 생성 스크립트.

전국 PC방 공공데이터 스냅샷(pcline/data/pcbang_stores.json) 두 개를 비교해
구독자 전용 변동 공지 피드를 만든다.

    신규 인허가(new)   : 새 스냅샷에 새로 들어온 영업/정상 매장
    상호 변경(renamed) : 같은 id 인데 name 이 바뀐 매장 (old_name → new_name)
    폐업(closed)       : 이전 스냅샷에는 있었는데 사라졌거나 영업/정상이 아니게 된 매장

출력 (public/data/):
    pcbang_changes.json          구독자·무료 체험자 열람용 전체 피드 (매장명·주소·좌표 포함)
    pcbang_changes_summary.json  잠금 사용자에게 보여 줄 집계만 (매장명·주소·좌표 없음!)

사용:
    # 1) 매일/매주 갱신: 이전 스냅샷과 새 스냅샷 비교
    python3 pcline/web/scripts/diff_localdata.py --old old_stores.json --new new_stores.json

    # 2) 초기 시드(오늘처럼 스냅샷이 하나뿐일 때): 가장 최근 인허가 매장 N곳을 신규 인허가로 시드
    python3 pcline/web/scripts/diff_localdata.py --new pcline/data/pcbang_stores.json --seed-recent 50
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB_DIR = HERE.parent
DEFAULT_NEW = WEB_DIR.parent / "data" / "pcbang_stores.json"
DEFAULT_OUT_DIR = WEB_DIR / "public" / "data"

SOURCE = "행정안전부 LOCALDATA 문화_인터넷컴퓨터게임시설제공업"
ACTIVE_STATUS = "영업/정상"
CHANGE_TYPES = ("new", "renamed", "closed")


def load_store_list(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, list):
        return [row for row in data if isinstance(row, dict)]
    if isinstance(data, dict):
        for key in ("stores", "rows", "data", "items"):
            value = data.get(key)
            if isinstance(value, list):
                return [row for row in value if isinstance(row, dict)]
    raise ValueError(f"매장 목록 JSON 형식을 알 수 없습니다: {path}")


def norm_name(value) -> str:
    return str(value or "").strip()


def date_only(value) -> str | None:
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None
    return text[:10]


def make_item(
    store: dict,
    change_type: str,
    *,
    old_name: str | None = None,
    new_name: str | None = None,
    changed_date: str | None = None,
) -> dict:
    """변동 공지 한 건. type/old_name/new_name 외에는 모두 스냅샷의 실제 값."""
    if change_type == "renamed":
        name = new_name or norm_name(store.get("name"))
    elif change_type == "closed":
        name = old_name or norm_name(store.get("name"))
    else:
        name = norm_name(store.get("name"))
    return {
        "type": change_type,
        "id": store.get("id"),
        "name": name,
        "old_name": old_name,
        "new_name": new_name,
        "sido": store.get("sido"),
        "sgg_code": store.get("sgg_code"),
        "address_road": store.get("address_road"),
        "license_date": date_only(store.get("licensed_at")),
        "seats": store.get("seat_count"),
        "lat": store.get("lat"),
        "lng": store.get("lng"),
        "changed_date": changed_date,
    }


def build_seed(stores: list[dict], limit: int) -> tuple[list[dict], dict]:
    """스냅샷 하나뿐인 초기 시드: 최근 인허가 매장을 신규 인허가로 채운다."""
    licensed = [
        s
        for s in stores
        if s.get("id") and s.get("licensed_at") and s.get("status", ACTIVE_STATUS) == ACTIVE_STATUS
    ]
    licensed.sort(key=lambda s: (date_only(s.get("licensed_at")) or "", str(s.get("id"))), reverse=True)
    picked = licensed[:limit]
    items = [make_item(s, "new", changed_date=date_only(s.get("licensed_at"))) for s in picked]
    latest = date_only(picked[0].get("licensed_at")) if picked else None
    earliest = date_only(picked[-1].get("licensed_at")) if picked else None
    return items, {
        "latest_license_date": latest,
        "latest_change_date": latest,
        "window": f"{earliest} ~ {latest}" if earliest and latest else None,
    }


def build_diff(old_stores: list[dict], new_stores: list[dict], today: str) -> tuple[list[dict], dict]:
    """이전 스냅샷 vs 새 스냅샷 비교로 신규·상호변경·폐업 변동을 만든다."""
    old_by_id = {s.get("id"): s for s in old_stores if s.get("id")}
    new_by_id = {s.get("id"): s for s in new_stores if s.get("id")}
    items: list[dict] = []

    # 신규 인허가 · 상호 변경
    for sid, new in new_by_id.items():
        if new.get("status", ACTIVE_STATUS) != ACTIVE_STATUS:
            continue
        old = old_by_id.get(sid)
        if old is None:
            items.append(make_item(new, "new", changed_date=today))
            continue
        if old.get("status", ACTIVE_STATUS) != ACTIVE_STATUS:
            # 폐업/정지였던 매장이 영업/정상으로 돌아온 경우 → 신규 오픈으로 안내
            items.append(make_item(new, "new", changed_date=today))
            continue
        old_name = norm_name(old.get("name"))
        new_name = norm_name(new.get("name"))
        if old_name != new_name:
            items.append(make_item(new, "renamed", old_name=old_name, new_name=new_name, changed_date=today))

    # 폐업 (사라졌거나 상태가 영업/정상이 아니게 됨)
    for sid, old in old_by_id.items():
        new = new_by_id.get(sid)
        if new is None or new.get("status", ACTIVE_STATUS) != ACTIVE_STATUS:
            item = make_item(old, "closed", old_name=norm_name(old.get("name")), changed_date=today)
            if new is not None:
                item["status"] = new.get("status")
            items.append(item)

    order = {"new": 0, "renamed": 1, "closed": 2}
    items.sort(
        key=lambda it: (str(it.get("changed_date") or it.get("license_date") or ""), -order[it["type"]]),
        reverse=True,
    )
    latest_license = max(
        (it["license_date"] for it in items if it["type"] == "new" and it.get("license_date")),
        default=None,
    )
    return items, {"latest_license_date": latest_license, "latest_change_date": today, "window": None}


def write_outputs(out_dir: Path, items: list[dict], meta: dict) -> dict:
    counts = {t: sum(1 for it in items if it["type"] == t) for t in CHANGE_TYPES}
    feed_meta = dict(meta)
    feed_meta.update({"counts": counts, "total": len(items)})
    feed = {"meta": feed_meta, "items": items}

    # 잠금 사용자용: 집계·기간만. 매장명/주소/좌표/ID 는 절대 넣지 않는다.
    summary_meta_keys = ("version", "generated_at", "mode", "note", "latest_license_date", "latest_change_date", "window")
    summary = {
        "meta": {k: meta[k] for k in summary_meta_keys if k in meta},
        "counts": counts,
        "total": len(items),
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    feed_path = out_dir / "pcbang_changes.json"
    summary_path = out_dir / "pcbang_changes_summary.json"
    feed_path.write_text(json.dumps(feed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"feed_path": str(feed_path), "summary_path": str(summary_path), "counts": counts, "total": len(items)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="피씨라인 변동 공지(pcbang_changes.json) 생성")
    parser.add_argument("--old", type=Path, default=None, help="이전 pcbang_stores.json (생략 시 시드 모드)")
    parser.add_argument("--new", type=Path, default=DEFAULT_NEW, help="새 pcbang_stores.json")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR, help="출력 폴더 (기본 public/data)")
    parser.add_argument(
        "--seed-recent",
        type=int,
        default=50,
        help="--old 가 없을 때 최근 인허가 매장 몇 곳을 신규로 시드할지 (기본 50)",
    )
    parser.add_argument("--today", type=str, default=None, help="변동일(YYYY-MM-DD), 기본은 오늘 날짜")
    args = parser.parse_args(argv)

    today = args.today or datetime.now().strftime("%Y-%m-%d")
    generated_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    new_stores = load_store_list(args.new)

    if args.old is None:
        items, extra = build_seed(new_stores, max(1, args.seed_recent))
        meta = {
            "version": 1,
            "generated_at": generated_at,
            "mode": "seed",
            "source": SOURCE,
            "note": (
                f"초기 시드: 최근 인허가(영업/정상) PC방 {len(items)}곳을 신규 인허가로 반영. "
                "다음 데이터 갱신부터 이전/새 스냅샷 비교(--old/--new)로 상호변경·폐업 변동이 자동 추가됩니다."
            ),
            **extra,
        }
    else:
        old_stores = load_store_list(args.old)
        items, extra = build_diff(old_stores, new_stores, today)
        meta = {
            "version": 1,
            "generated_at": generated_at,
            "mode": "diff",
            "source": SOURCE,
            "note": "이전 스냅샷과 비교해 신규 인허가·상호변경·폐업 변동을 자동 추출했습니다.",
            "old_file": str(args.old),
            "new_file": str(args.new),
            **extra,
        }

    result = write_outputs(args.out_dir, items, meta)
    print(
        f"변동 공지 생성 완료 ({meta['mode']}): 신규 {result['counts']['new']} · "
        f"상호변경 {result['counts']['renamed']} · 폐업 {result['counts']['closed']} (총 {result['total']}건)"
    )
    print(f"  - {result['feed_path']}")
    print(f"  - {result['summary_path']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
