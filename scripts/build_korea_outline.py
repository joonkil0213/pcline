#!/usr/bin/env python3
"""카카오맵 앱키 없이 동작하는 '미리보기 지도'용 한국 시·도 외곽선 생성.

입력: scripts/vendor/skorea_provinces_geo_simple.json
      (통계청 KOSTAT/SGIS 기반 공개 형상, southkorea/southkorea-maps 저장소의 단순화 GeoJSON)
출력: public/data/korea_outline.json  — SVG path 문자열(프로젝션 좌표계 0..1000 x 0..960)

프로젝션(런타임 koreaMap.ts와 동일):
    x = (lng - 124.0) * 125
    y = (39.0 - lat)  * 155
"""
from __future__ import annotations

import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB_DIR = HERE.parent
SRC = HERE / "vendor" / "skorea_provinces_geo_simple.json"
OUT = WEB_DIR / "public" / "data" / "korea_outline.json"

VIEW_W = 1000
VIEW_H = 960
LNG0 = 124.0
LAT0 = 39.0
KX = 125.0
KY = 155.0

# 시·도 이름 -> 짧은 이름 (build_data.py와 동일 규칙)
SHORT = {
    "서울특별시": "서울",
    "부산광역시": "부산",
    "대구광역시": "대구",
    "인천광역시": "인천",
    "대전광역시": "대전",
    "울산광역시": "울산",
    "세종특별자치시": "세종",
    "경기도": "경기",
    "강원도": "강원",
    "강원특별자치도": "강원",
    "충청북도": "충북",
    "충청남도": "충남",
    "전라북도": "전북",
    "전북특별자치도": "전북",
    "전라남도": "전남",
    "경상북도": "경북",
    "경상남도": "경남",
    "제주특별자치도": "제주",
}


def project(lng: float, lat: float) -> tuple[float, float]:
    return (lng - LNG0) * KX, (LAT0 - lat) * KY


def perpendicular_distance(p, a, b) -> float:
    if a == b:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    x1, y1 = a
    x2, y2 = b
    x0, y0 = p
    num = abs((y2 - y1) * x0 - (x2 - x1) * y0 + x2 * y1 - y2 * x1)
    den = math.hypot(y2 - y1, x2 - x1)
    return num / den if den else 0.0


def douglas_peucker(points: list[tuple[float, float]], tolerance: float) -> list[tuple[float, float]]:
    if len(points) < 3:
        return points
    dmax = 0.0
    index = 0
    for i in range(1, len(points) - 1):
        d = perpendicular_distance(points[i], points[0], points[-1])
        if d > dmax:
            index = i
            dmax = d
    if dmax > tolerance:
        left = douglas_peucker(points[: index + 1], tolerance)
        right = douglas_peucker(points[index:], tolerance)
        return left[:-1] + right
    return [points[0], points[-1]]


def ring_area(points: list[tuple[float, float]]) -> float:
    area = 0.0
    for i in range(len(points)):
        x1, y1 = points[i]
        x2, y2 = points[(i + 1) % len(points)]
        area += x1 * y2 - x2 * y1
    return abs(area) / 2.0


def main() -> None:
    data = json.loads(SRC.read_text(encoding="utf-8"))
    tolerance = 1.4  # 프로젝션 좌표(약 1px) 단위 — 웹 지도 실루엣용으로 충분히 매끄럽다
    min_area = 18.0  # 아주 작은 섬은 생략 (프로젝션 px²)

    provinces = []
    total_pts = 0
    for feature in data["features"]:
        props = feature.get("properties", {})
        name = props.get("name", "")
        geom = feature.get("geometry", {})
        gtype = geom.get("type")
        if gtype == "Polygon":
            polygons = [geom["coordinates"]]
        elif gtype == "MultiPolygon":
            polygons = geom["coordinates"]
        else:
            continue

        paths: list[str] = []
        for polygon in polygons:
            if not polygon:
                continue
            outer = polygon[0]
            pts = [project(x, y) for x, y in outer]
            # 닫힌 링 중복 끝점 제거
            if len(pts) > 1 and pts[0] == pts[-1]:
                pts = pts[:-1]
            if len(pts) < 3:
                continue
            if ring_area(pts) < min_area:
                continue
            simplified = douglas_peucker(pts, tolerance)
            if len(simplified) < 3:
                continue
            # 다시 닫아준다 (Z)
            coords = [(round(x, 1), round(y, 1)) for x, y in simplified]
            d = "M" + " ".join(f"{'L' if i else ''}{x} {y}" for i, (x, y) in enumerate(coords)) + "Z"
            paths.append(d)
            total_pts += len(coords)

        if paths:
            provinces.append(
                {
                    "name": name,
                    "short": SHORT.get(name, name[:2]),
                    "d": " ".join(paths),
                }
            )

    outline = {
        "meta": {
            "viewBox": [0, 0, VIEW_W, VIEW_H],
            "projection": {"lng0": LNG0, "lat0": LAT0, "kx": KX, "ky": KY},
            "source": "KOSTAT/SGIS (southkorea/southkorea-maps, skorea_provinces_geo_simple.json)",
            "note": "미리보기(SVG) 지도 전용 외곽선. 카카오맵 SDK 사용 시에는 쓰이지 않는다.",
        },
        "provinces": provinces,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(outline, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    OUT.write_bytes(payload)
    print(f"외곽선 생성 완료: {OUT}")
    print(f"- 시·도 {len(provinces)}개, 경로 점 {total_pts:,}개, raw {len(payload):,} bytes")


if __name__ == "__main__":
    main()
