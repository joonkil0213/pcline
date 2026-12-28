#!/usr/bin/env python3
"""피씨라인 웹앱용 컴팩트 데이터 생성 스크립트.

원본: pcline/data/pcbang_stores.json  (전국 영업/정상 PC방 18,647곳)
출력: pcline/web/public/data/pcbang_stores_compact.json
      pcline/web/public/data/pcbang_regions.json

원본 파일은 읽기만 하며 절대 수정하지 않는다.

사용:
    python3 pcline/web/scripts/build_data.py
    python3 pcline/web/scripts/build_data.py --input other.json --out-dir /tmp/out
"""
from __future__ import annotations

import argparse
import collections
import gzip
import json
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB_DIR = HERE.parent
DEFAULT_INPUT = WEB_DIR.parent / "data" / "pcbang_stores.json"
DEFAULT_OUT_DIR = WEB_DIR / "public" / "data"

# 압축 JSON의 열 순서 (rows 배열의 원소 순서와 1:1)
COLUMNS = [
    "id",
    "name",
    "sido",
    "sgg_code",
    "address_road",
    "address_jibun",
    "tel",
    "seats",
    "area_m2",
    "license_date",
    "category",
    "lat",
    "lng",
]

SIDO_SHORT = {
    "서울특별시": "서울",
    "부산광역시": "부산",
    "대구광역시": "대구",
    "인천광역시": "인천",
    "대전광역시": "대전",
    "울산광역시": "울산",
    "세종특별자치시": "세종",
    "경기도": "경기",
    "강원특별자치도": "강원",
    "충청북도": "충북",
    "충청남도": "충남",
    "전북특별자치도": "전북",
    "전라남도": "전남",
    "경상북도": "경북",
    "경상남도": "경남",
    "제주특별자치도": "제주",
    "전남광주통합특별시": "전남·광주",
}

CATEGORIES = ("general", "small", "adult_suspect")


def short_sido(name: str) -> str:
    if name in SIDO_SHORT:
        return SIDO_SHORT[name]
    # 예상치 못한 시·도 이름이 새로 생기면 앞 2글자로 줄인다.
    return name[:2]


def round_opt(value, digits: int):
    if value is None:
        return None
    return round(float(value), digits)


def to_int_opt(value):
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def region_stats(rows: list[dict]) -> dict:
    coords = [(r["lat"], r["lng"]) for r in rows if r.get("lat") is not None and r.get("lng") is not None]
    cats = collections.Counter(r.get("category") or "general" for r in rows)
    stats = {
        "count": len(rows),
        "with_coords": len(coords),
        "categories": {c: cats.get(c, 0) for c in CATEGORIES},
    }
    if coords:
        lat = sum(p[0] for p in coords) / len(coords)
        lng = sum(p[1] for p in coords) / len(coords)
        stats["lat"] = round(lat, 6)
        stats["lng"] = round(lng, 6)
        # [minLat, minLng, maxLat, maxLng]
        stats["bounds"] = [
            round(min(p[0] for p in coords), 6),
            round(min(p[1] for p in coords), 6),
            round(max(p[0] for p in coords), 6),
            round(max(p[1] for p in coords), 6),
        ]
    else:
        stats["lat"] = None
        stats["lng"] = None
        stats["bounds"] = None
    return stats


def derive_sgg_names(rows: list[dict]) -> dict[str, str]:
    """행안부 데이터에는 시군구 이름이 따로 없어 도로명/지번 주소의 앞 토큰에서 뽑는다.

    예: '경기도 수원시 장안구 정조로...' -> '수원시 장안구'
        '서울특별시 종로구 창경궁로...' -> '종로구'
        세종특별자치시 -> '세종특별자치시'
    """
    grouped: dict[str, list[dict]] = collections.defaultdict(list)
    for r in rows:
        grouped[r.get("sgg_code") or "unknown"].append(r)

    names: dict[str, str] = {}
    for code, group in grouped.items():
        sido = group[0].get("sido") or ""
        if sido == "세종특별자치시":
            names[code] = "세종특별자치시"
            continue
        votes: collections.Counter[str] = collections.Counter()
        for r in group:
            addr = r.get("address_road") or r.get("address_jibun") or ""
            tokens = addr.split()
            rest = tokens[1:]  # 시·도 토큰 제거
            if not rest:
                continue
            name = rest[0]
            if len(rest) > 1 and rest[0].endswith("시") and rest[1].endswith("구"):
                name = f"{rest[0]} {rest[1]}"
            votes[name] += 1
        names[code] = votes.most_common(1)[0][0] if votes else str(code)
    return names


def main() -> int:
    parser = argparse.ArgumentParser(description="피씨라인 웹앱 컴팩트 데이터 생성")
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    args = parser.parse_args()

    src_path: Path = args.input
    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    with src_path.open("r", encoding="utf-8") as f:
        raw = json.load(f)
    if not isinstance(raw, list):
        print("원본 JSON은 배열이어야 합니다.", file=sys.stderr)
        return 1

    summary_path = src_path.with_name(src_path.stem + "_summary.json")
    summary = {}
    if summary_path.exists():
        with summary_path.open("r", encoding="utf-8") as f:
            summary = json.load(f)

    generated_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # ---------- 1. 컴팩트 매장 데이터 ----------
    rows_out: list[list] = []
    for r in raw:
        lat = round_opt(r.get("lat"), 6)
        lng = round_opt(r.get("lng"), 6)
        rows_out.append(
            [
                r.get("id"),
                r.get("name"),
                r.get("sido"),
                r.get("sgg_code"),
                r.get("address_road") or None,
                r.get("address_jibun") or None,
                r.get("tel") or None,
                to_int_opt(r.get("seat_count")),
                round_opt(r.get("area_sqm"), 2),
                r.get("licensed_at"),
                r.get("category") or "general",
                lat,
                lng,
            ]
        )

    total = len(rows_out)
    with_coords = sum(1 for r in rows_out if r[11] is not None and r[12] is not None)

    compact = {
        "meta": {
            "version": 1,
            "source": "행정안전부 LOCALDATA 문화_인터넷컴퓨터게임시설제공업 (영업/정상)",
            "data_updated_at": summary.get("latest_data_updated_at"),
            "generated_at": generated_at,
            "total": total,
            "with_coords": with_coords,
            "missing_coords": total - with_coords,
            "columns": COLUMNS,
        },
        "rows": rows_out,
    }

    compact_path = out_dir / "pcbang_stores_compact.json"
    compact_bytes = json.dumps(compact, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    compact_path.write_bytes(compact_bytes)

    # ---------- 2. 지역 요약 데이터 ----------
    sgg_names = derive_sgg_names(raw)
    sgg_groups: dict[str, list[dict]] = collections.defaultdict(list)
    for r in raw:
        sgg_groups[r.get("sgg_code") or "unknown"].append(r)

    sido_groups: dict[str, list[dict]] = collections.defaultdict(list)
    for r in raw:
        sido_groups[r.get("sido") or "기타"].append(r)

    sgg_parent: dict[str, str] = {}
    for code, group in sgg_groups.items():
        sido_counts = collections.Counter(g.get("sido") or "기타" for g in group)
        sgg_parent[code] = sido_counts.most_common(1)[0][0]

    sidos_out = []
    for sido_name, group in sorted(sido_groups.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        stats = region_stats(group)
        sgg_codes = sorted(
            {r.get("sgg_code") for r in group},
            key=lambda c: (-len(sgg_groups[c]), sgg_names.get(c, "")),
        )
        sggs = []
        for code in sgg_codes:
            sgg_stats = region_stats(sgg_groups[code])
            sggs.append(
                {
                    "code": code,
                    "name": sgg_names.get(code, code),
                    "count": sgg_stats["count"],
                    "with_coords": sgg_stats["with_coords"],
                    "lat": sgg_stats["lat"],
                    "lng": sgg_stats["lng"],
                    "bounds": sgg_stats["bounds"],
                    "categories": sgg_stats["categories"],
                }
            )
        sidos_out.append(
            {
                "name": sido_name,
                "short": short_sido(sido_name),
                "count": stats["count"],
                "with_coords": stats["with_coords"],
                "lat": stats["lat"],
                "lng": stats["lng"],
                "bounds": stats["bounds"],
                "categories": stats["categories"],
                "sgg_count": len(sggs),
                "sggs": sggs,
            }
        )

    cat_totals = collections.Counter(r.get("category") or "general" for r in raw)
    regions = {
        "meta": {
            "version": 1,
            "generated_at": generated_at,
            "data_updated_at": summary.get("latest_data_updated_at"),
            "source": "행정안전부 LOCALDATA 문화_인터넷컴퓨터게임시설제공업 (영업/정상)",
            "total": total,
            "with_coords": with_coords,
            "missing_coords": total - with_coords,
            "sido_count": len(sidos_out),
            "sgg_count": len(sgg_groups),
            "categories": {c: cat_totals.get(c, 0) for c in CATEGORIES},
            "bounds_order": "[minLat, minLng, maxLat, maxLng]",
        },
        "sidos": sidos_out,
    }
    regions_path = out_dir / "pcbang_regions.json"
    regions_bytes = json.dumps(regions, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    regions_path.write_bytes(regions_bytes)

    # ---------- 3. 검증 출력 ----------
    def size_line(path: Path, data: bytes) -> str:
        gz = gzip.compress(data, compresslevel=9, mtime=0)
        return (
            f"- {path.name}: raw {len(data):,} bytes ({len(data)/1024/1024:.2f} MB) / "
            f"gzip {len(gz):,} bytes ({len(gz)/1024:.0f} KB)"
        )

    print("피씨라인 데이터 생성 완료")
    print(f"- 원본: {src_path} ({len(raw):,}행)")
    print(f"- 총 매장: {total:,}곳 / 좌표 보유: {with_coords:,}곳 / 좌표 없음: {total - with_coords:,}곳")
    print(f"- 시·도: {len(sidos_out)}개 / 시·군·구: {len(sgg_groups)}개")
    print("- 분류: " + ", ".join(f"{c} {cat_totals.get(c, 0):,}" for c in CATEGORIES))
    print(size_line(compact_path, compact_bytes))
    print(size_line(regions_path, regions_bytes))
    print("- 시·도별 개수: " + ", ".join(f"{s['short']} {s['count']:,}" for s in sidos_out))

    # 요약 파일과 대조
    if summary:
        ok = (
            summary.get("active_count") == total
            and summary.get("with_lat_lng") == with_coords
            and summary.get("sgg_count") == len(sgg_groups)
        )
        print(f"- 요약 파일 대조: {'일치' if ok else '불일치'} "
              f"(active {summary.get('active_count'):,}, coords {summary.get('with_lat_lng'):,}, sgg {summary.get('sgg_count')})")
        if not ok:
            return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
