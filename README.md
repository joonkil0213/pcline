# 피씨라인 (PC LINE) 웹앱

전국 **영업/정상 PC방 18,647곳**(좌표 보유 18,069곳)을 카카오맵 위에 표시하는 **React + Vite + TypeScript** 웹앱입니다.
**회원가입 시 30분 무료 체험** → 이후 **월정액 구독(1·3·6·12개월)** 으로 잠금이 풀리는 접근 상태 머신을 포함합니다.

```
pcline/web/
├─ public/
│  ├─ favicon.svg
│  └─ data/
│     ├─ pcbang_stores_compact.json   # 18,647행 컴팩트 매장 데이터 (4.52MB raw / gzip 853KB)
│     ├─ pcbang_regions.json          # 16개 시·도 + 230개 시·군·구 집계·중심좌표·경계 (52KB / gzip 12KB)
│     └─ korea_outline.json           # 미리보기 SVG 지도용 시·도 외곽선 (25KB / gzip 9KB)
├─ scripts/
│  ├─ build_data.py                   # pcline/data/pcbang_stores.json → public/data/*.json
│  ├─ build_korea_outline.py          # GeoJSON → SVG path 외곽선
│  └─ vendor/skorea_provinces_geo_simple.json
├─ src/
│  ├─ App.tsx                         # 접근 상태·탭·모달·데이터 로딩 총괄
│  ├─ components/
│  │  ├─ Header.tsx                   # 다크 슬레이트 헤더 + 무료 체험 카운트다운 바(TrialBar)
│  │  ├─ AppNav.tsx                   # 데스크톱 사이드 내비 / 모바일 하단 4탭
│  │  ├─ MapScreen.tsx                # 지도 탭 (검색·필터·요약·잠금 오버레이)
│  │  ├─ KakaoMapView.tsx             # 카카오맵 JS SDK + MarkerClusterer (18,069핀)
│  │  ├─ FallbackMap.tsx              # 앱키 없을 때 SVG 시·도 버블 미리보기 지도
│  │  ├─ LockedOverlay.tsx            # 잠금 페이월 (시·도 합계 16개 배지)
│  │  ├─ StoreDetailSheet.tsx         # 매장 상세 드로어/바텀시트 (찜·메모·링크)
│  │  ├─ RegionsScreen.tsx            # 목록(지역별) 탭
│  │  ├─ FavoritesScreen.tsx          # 관심매장(찜·메모) 탭
│  │  ├─ PlansScreen.tsx              # 이용권(요금제) 탭 + 데모 미리보기 컨트롤
│  │  ├─ SignupModal.tsx              # 경량 회원가입 모달
│  │  ├─ TrialExpiredModal.tsx        # 30분 종료 시 자동 구독 안내 모달
│  │  ├─ PlanNoticeModal.tsx          # 결제 연동 전 플랜 안내
│  │  └─ Icons.tsx
│  ├─ hooks/useKakaoSdk.ts            # 카카오맵 SDK 동적 로드 (autoload=false&libraries=clusterer,services)
│  ├─ lib/
│  │  ├─ access.ts                    # guest / trial_active / trial_expired / subscribed 상태 머신
│  │  ├─ data.ts                      # 데이터 로드·필터·검색
│  │  ├─ favorites.ts                 # 찜·메모 localStorage
│  │  ├─ supabase.ts                  # Supabase 자리 + 서버 보안 문서 + 마이그레이션 SQL 초안
│  │  ├─ koreaMap.ts                  # 미리보기 지도 프로젝션·충돌 완화
│  │  ├─ constants.ts                 # 확정 요금제·분류 메타
│  │  └─ format.ts
│  ├─ types.ts, types/kakao.d.ts, vite-env.d.ts
│  └─ test/                           # vitest 단위·UI·카카오 SDK 목 테스트 (23개)
├─ vitest.config.ts, vitest.setup.ts
├─ index.html, package.json, tsconfig.json, vite.config.ts
├─ .env.example, .gitignore
└─ README.md
```

---

## 1. 빠른 시작

요구 사항: **Node 20.19+ 또는 22.12+** (Vite 7), Python 3.10+ (데이터 재생성 시에만).

```bash
cd pcline/web
npm install
cp .env.example .env      # 아래 환경 변수 입력 (카카오 키가 없어도 미리보기 모드로 동작)
npm run dev               # http://localhost:5173
npm run build             # tsc --noEmit && vite build → dist/
npm run preview           # http://localhost:4173
npm test                  # vitest (23개 테스트)
npm run data              # (선택) public/data/*.json 재생성
```

### 환경 변수 (`.env`)

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `VITE_KAKAO_MAP_KEY` | 카카오맵 사용 시 | 카카오 디벨로퍼스 **JavaScript 키**. 비어 있으면 자동으로 미리보기(SVG 버블) 지도 모드 |
| `VITE_SUPABASE_URL` | 정식 출시 시 | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | 정식 출시 시 | Supabase anon public key (service_role 키는 절대 넣지 마세요) |

`VITE_*` 값은 빌드 시 브라우저 번들에 포함됩니다. `.env` 는 `.gitignore` 처리되어 있습니다.

---

## 2. 카카오맵 JavaScript 키 발급 · 등록

1. <https://developers.kakao.com> 로그인 → **내 애플리케이션** → **애플리케이션 추가하기** (앱 이름 예: `피씨라인`).
2. **플랫폼 → Web 플랫폼 등록** → 사이트 도메인에 아래를 추가:
   - `http://localhost:5173` (로컬 개발)
   - `https://내-배포-도메인` (정식 배포)
   - Capacitor 앱으로 빌드할 때는 `capacitor://localhost`, `https://localhost` 도 추가
3. **앱 키 → JavaScript 키**를 복사해 `.env` 의 `VITE_KAKAO_MAP_KEY` 에 붙여넣고 dev 서버를 재시작합니다.
4. JavaScript 키는 프론트엔드에 노출되는 공개 키입니다. 실제 보호는 카카오 콘솔의 **사이트 도메인 제한**으로 하세요.

### 지도 동작

- SDK 는 `https://dapi.kakao.com/v2/maps/sdk.js?appkey=…&autoload=false&libraries=clusterer,services` 로 **동적 로드**합니다 (`src/hooks/useKakaoSdk.ts`).
- **열람 상태(무료 체험 중 · 구독 중)**: 좌표가 있는 18,069개 매장을 `kakao.maps.MarkerClusterer` 에 등록합니다.
  - 옵션: `averageCenter: true`, `minLevel: 6`, `minClusterSize: 2`, `disableClickZoom: false`(클러스터 클릭 시 확대), `calculator: [10, 100, 1000]` + 커스텀 4단계 클러스터 스타일(에메랄드/민트)
  - 18,069개 마커는 `requestAnimationFrame` 으로 1,200개씩 나눠 등록해 UI 블로킹을 줄입니다 (진행률 칩 표시).
  - 필터 변경 시 클러스터러의 마커만 교체, 시·도/시·군·구 선택 시 `setBounds` 로 이동, 검색 결과 선택 시 `panTo` 로 포커스.
  - 핀 클릭 → 매장 상세 드로어(데스크톱) / 바텀시트(모바일).
- **잠금 상태(비회원 · 체험 만료)**: 마커 없이 지도 타일만 표시(드래그·줌 비활성화). 잠금 오버레이가 지도를 흐리게 덮고 **시·도별 합계 배지 16개**만 보여 줍니다. 매장명·주소·전화번호·핀은 노출되지 않으며, 잠금 상태에서는 매장 JSON 자체를 요청하지 않습니다.
- **키가 없거나 SDK 로드 실패 시**: 빈 화면 대신 **미리보기 모드**로 자동 전환합니다.
  - 배너: `PREVIEW · 카카오맵 JS 앱키 연결 전 미리보기 모드`
  - `korea_outline.json` 외곽선 + 실제 16개 시·도 중심좌표·정확한 개수의 버블 지도
  - 열람 상태에서는 전국 → 시·도 버블 → 시·군·구 버블 → 개별 매장 핀(실좌표) → 상세 시트까지 드릴다운, 검색·필터·찜·메모 모두 동일하게 동작합니다.

---

## 3. 접근 상태와 30분 무료 체험

`src/lib/access.ts` 의 상태 머신:

| 상태 | 조건 | 지도·검색·상세 | 화면 |
| --- | --- | --- | --- |
| `guest` | 계정 없음 | 잠금 (시·도 합계만) | 흐린 지도 + 페이월, 주 CTA **“회원가입하고 30분 무료 보기”**, 보조 **“이용권 보기”** |
| `trial_active` | 계정 있음 · `now < trial_expires_at` · 미구독 | **구독자와 동일하게 전체 열람** | 상단 고정 카운트다운 바 `무료 체험 29:42 남음` + 진행 바 + **이용권 보기** 버튼 |
| `trial_expired` | 계정 있음 · 체험 만료 · 미구독 | 잠금 | “30분 무료 체험이 종료되었어요” 안내 + 이용권 4개 요금제 · 같은 계정 재체험 불가(1계정 1회) |
| `subscribed` | 구독 중 | 전체 열람 | 타이머 없음 · 상단 배지 `구독 중` |

- **무료 체험 시간은 정확히 30분 = 1,800초** (`TRIAL_SECONDS = 30 * 60`).
- 회원가입 모달: 이메일·비밀번호(6자 이상)·이름(닉네임) 또는 **데모 간편 가입**. 가입 완료 즉시 타이머가 시작됩니다.
  - 현재는 Supabase 연동 전이라 **데모 저장(localStorage)** 이며 모달에도 그렇게 표시됩니다.
- **새로고침해도 시간이 이어짐**: `pcline:access:v1` 에 ISO 타임스탬프로 저장합니다.
  - `trial_started_at` (체험 시작 시각)
  - `trial_expires_at` (종료 시각 = 시작 + 30분)
  - `account`, `subscribed`, `planId`, `usedTrialEmails`(1계정 1회 기록)
- 타이머는 500ms 마다 `Date.now()` 기준으로 남은 시간을 계산하며(탭 복귀·포커스 시 즉시 보정), **`00:00` 이 되면 자동으로 재잠금**되고 “30분 무료 체험이 종료되었어요” 모달(4개 요금제 포함)이 뜹니다. 열려 있던 검색 결과·상세 시트·필터는 즉시 닫힙니다.
- **로그인 · 회원가입 · 로그아웃**:
  - 비회원 헤더 우측에 `로그인`(외곽선) · `회원가입`(`#03A94D`) 버튼이 있고, 로그인하면 사용자 이름 + 상태 칩(`무료 체험 중` / `체험 종료` / `구독 중`)이 보입니다.
  - 로그인·회원가입 모달은 `로그인 | 회원가입` 탭을 가집니다. 가입한 계정은 `pcline:accounts:v1`(정규화된 소문자 이메일 기준 배열)에 저장되며, 비밀번호는 평문이 아닌 계정별 salt 를 섞은 단방향 해시만 남깁니다(UX 미리보기용 — 실서비스는 Supabase Auth).
  - 로그인하면 그 계정의 마지막 접근 기록(`AccessRecord` — 체험 시각·구독 플랜·추천인 코드·초대 수)을 그대로 복원합니다. 계정이 없거나 비밀번호가 다르면 `가입된 이메일이 없거나 비밀번호가 맞지 않습니다.` 를 보여 줍니다.
  - `내정보` 메뉴 아래 조용한 `로그아웃` 버튼은 현재 세션만 비회원으로 되돌리고 저장된 계정·찜·포인트는 유지합니다.
- 찜·메모는 `pcline:favorites:v1` 에 `{ [storeId]: { memo, savedAt, updatedAt } }` 로 저장됩니다 (`public.favorites` 테이블과 같은 형태).

### 확정 요금제 (`pcline/README.md` 와 동일)

| 플랜 | 가격 | 할인 | 월 환산 |
| --- | --- | --- | --- |
| 지도 1개월 | ₩99,000 | — | ₩99,000 |
| 지도 3개월 | ₩267,000 | 10% | 월 ₩89,000 |
| 지도 6개월 | ₩462,000 | 22% | 월 ₩77,000 |
| 지도 12개월 | ₩780,000 | 34% (BEST) | 월 ₩65,000 |

> ‘구독하기’는 아직 결제 연동 전이라 안내 모달이 열리며, 모달에서 **데모로 해당 플랜 구독 상태**를 미리볼 수 있습니다.

### 데모 미리보기 컨트롤 (이용권 탭)

실결제 연동 전에 4가지 접근 상태를 바로 확인하는 버튼입니다. 모두 브라우저 localStorage 에만 저장됩니다.

- **데모 구독 잠금 해제** 토글 (ON: 구독자 모드 / OFF: 비회원 잠금)
- **비회원 잠금** — 시·도 합계만 보이는 잠금 화면
- **30분 체험 시작** — 새 데모 계정으로 `30:00` 부터 시작
- **체험 10초 남기기** — 10초 뒤 자동 만료·재잠금 모달을 바로 테스트
- **구독자 모드** — 타이머 없는 영구 열람 (지도 12개월 데모)
- **회원가입 창 열기** / **로컬 데이터 초기화** (찜·메모·체험 기록)

---

## 4. ⚠️ 보안 — localStorage 는 UX 미리보기 전용입니다 (정식 출시 전 필수)

현재 앱의 회원가입·30분 체험·구독 상태는 **브라우저 localStorage 기반의 UX 미리보기**입니다.
사용자가 저장소를 지우거나 기기 시계를 바꾸면 30분 제한을 우회할 수 있고, `public/data/pcbang_stores_compact.json` 은 정적 파일이라 URL 을 직접 호출하면 전체 매장을 받을 수 있습니다.

**정식 출시에서는 반드시 서버(Supabase/PostgreSQL)에서 강제해야 합니다:**

1. **`trial_started_at` / `trial_expires_at` 을 Supabase `profiles` 에 서버 시간으로 저장**하고, 가입 시 DB 트리거에서 **딱 한 번만** 설정합니다 (1계정 1회 = 컬럼이 `NULL` 일 때만 설정).
2. 사용자가 해당 컬럼을 직접 수정하지 못하게 `revoke update` 로 막습니다.
3. **RLS 정책** `now() < trial_expires_at OR sub_until > now()` 로 **체험 중이거나 구독 중인 회원만** `public.pcbang_stores` 를 조회할 수 있게 강제합니다.
4. 잠긴 사용자가 정적 JSON 파일을 직접 받지 못하도록, 프로덕션에서는 매장 데이터를 **RLS 가 걸린 Supabase(또는 서버 API)** 를 통해서만 내려받습니다.
5. 무료 체험 종료 판정은 항상 **서버 시간 `now()`** 로 하고, 화면 카운트다운은 표시용으로만 씁니다.

필요한 마이그레이션 SQL 초안은 `src/lib/supabase.ts` 의 `SUPABASE_TRIAL_MIGRATION_SQL` 에 있습니다:

```sql
-- 1) 무료 체험 컬럼 (1계정 1회 · 서버 시간 기준)
alter table public.profiles
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_expires_at timestamptz;

-- 2) 가입 시 프로필 생성 + 무료 30분 체험을 서버 시간으로 1회만 설정
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname, trial_started_at, trial_expires_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nickname', new.raw_user_meta_data->>'name', '회원'),
    now(),
    now() + interval '30 minutes'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) 사용자가 체험/구독 컬럼을 직접 수정하지 못하게 막는다
revoke update (trial_started_at, trial_expires_at, sub_until) on public.profiles from authenticated;

-- 4) 매장 데이터는 '체험 중 OR 구독 중'인 본인만 조회 가능 (RLS)
drop policy if exists "stores_read_subscribed" on public.pcbang_stores;
create policy "stores_read_trial_or_subscribed" on public.pcbang_stores
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (
          p.sub_until > now()
          or (p.trial_expires_at is not null and now() < p.trial_expires_at)
        )
    )
  );
```

- `src/lib/supabase.ts` 는 `@supabase/supabase-js` 없이 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` 를 읽는 placeholder 입니다. 연동 시 `npm i @supabase/supabase-js` 후 `createClient(supabaseConfig.url, supabaseConfig.anonKey)` 로 교체하면 됩니다.
- 찜·메모는 기존 `pcline/supabase/schema.sql` 의 `public.favorites` (`target_type='store'`, `target_id=storeId`, `memo`)와 동일한 형태로 저장되도록 해 두었습니다.
- 현재 `pcline/supabase/schema.sql` 의 `profiles` 에는 `sub_until` 만 있고 체험 컬럼·가입 트리거가 없으므로, 출시 전 위 SQL(또는 동등한 마이그레이션)을 적용해야 합니다.

---

## 5. 데이터 자산 (`public/data/`)

원본 `pcline/data/pcbang_stores.json`(행정안전부 LOCALDATA `문화_인터넷컴퓨터게임시설제공업` 영업/정상, 데이터 갱신 2026-12-27 22:34:20)은 **읽기만** 하고 수정하지 않습니다.

| 파일 | 내용 | 크기 |
| --- | --- | --- |
| `pcbang_stores_compact.json` | 18,647행 전체 · 좌표 보유 18,069 · 좌표 없음 578 | 4,734,898 B (4.52 MB) / **gzip 873,581 B (853 KB)** |
| `pcbang_regions.json` | 16개 시·도 + 230개 시·군·구: 개수, 좌표 보유 수, 분류별 수, 중심좌표(`lat`/`lng`), 경계 `bounds: [minLat, minLng, maxLat, maxLng]` | 52,252 B (51 KB) / gzip 12,439 B (12 KB) |
| `korea_outline.json` | 미리보기 지도용 시·도 외곽선 SVG path (프로젝션 `x=(lng-124)×125`, `y=(39-lat)×155`) | 25,447 B (25 KB) / gzip 9,219 B (9 KB) |

- `pcbang_stores_compact.json` 형식: `{ meta, rows }`, `rows` 는 배열의 배열이며 열 순서는 `meta.columns` 와 같습니다.
  `["id","name","sido","sgg_code","address_road","address_jibun","tel","seats","area_m2","license_date","category","lat","lng"]`
  (`seats ← seat_count`, `area_m2 ← area_sqm`, `license_date ← licensed_at`, 좌표 없으면 `lat/lng = null`)
- 분류: `general`(일반, 8,454) / `small`(소형, 좌석 30석 이하 = 30대 이하, 10,003) / `adult_suspect`(성인 의심, 매장명에 성인·보드·홀덤·바둑이·포커·맞고·카지노 포함, 190 — 공공데이터 기반 휴리스틱으로 법적 판단이 아님) / `adult_est`(성인 추정 = 소형 + 성인 의심 통합, 10,193)
- 시·군·구 이름은 원본에 없어 도로명/지번 주소의 시·도 다음 토큰에서 추출했습니다 (예: `경기도 수원시 권선구 …` → `수원시 권선구`; 세종은 `세종특별자치시`).
- **좌표가 없는 578곳**은 지도 핀·미리보기 핀에 표시되지 않지만, 목록·검색·상세·찜·메모에서는 그대로 다루어지며 상세에 “좌표 없음” 안내와 카카오맵 검색 링크가 나옵니다.
- 재생성:

```bash
python3 scripts/build_data.py            # --input, --out-dir 로 경로 지정 가능
python3 scripts/build_korea_outline.py   # 외곽선(선택)
# 또는 npm run data
```

- 외곽선 출처: KOSTAT/SGIS 기반 공개 형상 `southkorea/southkorea-maps` (`kostat/2013/json/skorea_provinces_geo_simple.json`)를 프로젝션·단순화한 것입니다. 카카오맵 SDK 사용 시에는 쓰이지 않습니다.

---

## 6. 검색 · 필터 · 화면

- **지도(메인)**: 시·도 / 시·군·구 드롭다운, 분류 칩(`전체`·`일반`·`성인 추정`·`소형`·`성인 의심`), 즉시 검색(매장명·주소, 공백 무시), `필터 결과 4,877곳 (좌표 표시 4,710곳)` 요약, 좌표 없는 매장 수 표시.
- **목록(지역별)**: 시·도별 카드 → 시·군·구 목록 → 열람 상태에서는 매장 목록(20곳씩 더 보기)과 ‘지도에서 보기’. 잠금 상태에서는 합계만 보이고 매장 행은 잠금 안내로 대체됩니다.
- **관심매장(찜·메모)**: 찜한 매장 카드 + 메모, 상세 열기, 찜 해제. 잠금 상태에서는 개수만 안내하고 이름·메모는 숨깁니다.
- **이용권(요금제·데모 토글)**: 현재 상태 카드, 4개 요금제, 데모 미리보기 컨트롤, 서버 보안 안내.
- **상세 시트**: 매장명, 분류 배지, 도로명/지번 주소(복사), 좌석수, 시설면적(㎡/평), 인허가일자, 전화번호(`tel:`), **관심 매장 찜**, **매장 메모(350ms 자동 저장)**, **카카오맵 길찾기** (`https://map.kakao.com/link/to/이름,lat,lng`), **로드뷰** (`https://map.kakao.com/link/roadview/lat,lng`), 카카오맵 검색 링크.
- 모바일 우선 반응형(하단 4탭) + 960px 이상 데스크톱(사이드 내비 + 지도 위 플로팅 필터 패널 + 우측 상세 드로어). Pretendard 스택, 다크 슬레이트 헤더 + 에메랄드/민트 포인트.

---

## 7. Capacitor(Android/iOS 앱 패키징) 메모

- `vite.config.ts` 는 `base: './'` 로 상대 경로 자산을 쓰고, 데이터는 `${import.meta.env.BASE_URL}data/...` 로 불러와 Capacitor WebView(`https://localhost`)에서도 그대로 동작합니다.
- 일반적인 순서: `npm run build` → `npx cap add android`(또는 `ios`) → `capacitor.config.ts` 에 `webDir: 'dist'` → `npx cap sync` → 스토어 빌드.
- 카카오 디벨로퍼스 **Web 플랫폼 사이트 도메인**에 `https://localhost`(Android/iOS Capacitor 기본)와 사용하는 스킴을 반드시 추가하세요.
- 길찾기·로드뷰 링크는 외부(카카오맵)로 열리므로 WebView 에서 `window.open`/외부 브라우저 처리를 확인하세요.
- 구글 플레이 인앱결제·앱스토어 구독은 출시 전 백엔드(`subscriptions` 테이블)와 연결이 필요합니다.

---

## 8. 검증 · 테스트

- `npm run build` → TypeScript 오류 0, Vite 빌드 성공 (`dist/assets/index-*.js` 약 263KB / gzip 82KB, CSS 약 44KB / gzip 9KB).
- `npm test` → **64개 테스트 통과** (`access` · `app` · `kakao` · `features` · `changes` · `referral` · `auth` · `ad-inquiry` · `map-list` · `route` · `protection`):
  - `src/test/protection.test.tsx` — 워터마크 문구(비회원 `PCLINE · 무단 복제 금지` / 회원 `마스킹 식별자 · 계정 ID · 날짜시각`), 지도·목록·신규 인허가·매매·매장/매물 상세 시트 워터마크, contextmenu·copy·cut·dragstart 차단과 input·textarea 예외, PrintScreen·F12·Ctrl/Cmd+P·S·Shift+S·Shift+I 차단, visibilitychange·window.blur 블러 가림과 복귀 해제, 인쇄 안내문(`print-notice`), 사업자 정보 footer.
  - `src/test/auth.test.tsx` — `pcline:accounts:v1` salted 해시 저장(평문 비밀번호 미저장), 오답·미가입 이메일 거절, 정답 로그인 시 체험·구독 상태·추천인 코드 복원, 회원가입 → 로그아웃(비회원 헤더 `로그인`/`회원가입`) → 오답 오류 → 정답 로그인 화면 흐름.
  - `src/test/access.test.ts` — 확정 요금제 값, 카운트다운/전화번호 포맷, 상태 머신 전이(guest→trial_active→trial_expired→subscribed), 1계정 1회, 10초 남기기, localStorage `trial_started_at`/`trial_expires_at` 왕복, 데이터 자산 개수·필터·검색(18,647 / 18,069 / 230 시군구 / 경기 4,877 / 평택시 585·좌표 553 등).
  - `src/test/app.test.tsx` — 잠금 화면 배지 16개·매장명 비노출·매장 JSON 미요청, 회원가입 검증→30분 카운트다운→미리보기 지도 드릴다운(경기 4,877 → 평택시 585 → 핀 553)→상세→찜·메모, 검색 상세 링크, 새로고침 시 타이머 유지, 플랜 모달·데모 컨트롤·구독 잠금 해제 토글, 00:00 자동 재잠금·만료 모달, 만료 기록 새로고침.
  - `src/test/kakao.test.tsx` — 가짜 카카오 SDK로 `MarkerClusterer` 옵션(`averageCenter`, `minLevel: 6`, `calculator`, 커스텀 스타일 4단계), 18,069개 마커 등록, 마커 클릭, 필터 시 4,710/553개로 교체, 전체 복원, `panTo` 포커스, 잠금 시 마커 제거·드래그/줌 비활성화 검증.
- **실제 카카오맵 SDK 호출은 이 작업 환경에 브라우저·앱키가 없어 라이브 검증하지 못했습니다.** `VITE_KAKAO_MAP_KEY` 를 넣은 뒤 실기기/브라우저에서 ① 도메인 등록 ② 18,069개 초기 클러스터링 속도 ③ 클러스터 클릭 확대·핀 클릭 상세 ④ 모바일 WebView 를 확인해 주세요.

---

## 9. 남은 작업 / 주의 사항

- **`VITE_KAKAO_MAP_KEY`**: 사용자 카카오 디벨로퍼스 JavaScript 키 + 사이트 도메인 등록 필요.
- **Supabase**: `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` 입력, 위 `profiles` 체험 컬럼·가입 트리거·RLS 마이그레이션 적용, Auth 연동(회원가입/로그인)과 `subscriptions`·`favorites` 연결.
- **실결제**: 구글플레이/앱스토어 인앱결제 또는 웹 결제(PG) 연동 전까지 ‘구독하기’는 안내 모달만 엽니다.
- **정적 JSON 한계**: 현재 잠금은 UI 미리보기이며 데이터 파일 자체는 공개 정적 자산입니다. 프로덕션에서는 RLS/서버 API로 대체해야 실질적인 잠금이 됩니다.
- **좌표 누락 578곳**: 지도 핀에서 제외(상세·목록·검색은 가능).
- **데이터 스냅샷**: 2026-12-27 22:34 기준 영업/정상 18,647곳. 공공데이터 갱신 시 `npm run data` 로 재생성하세요.
- **분류 라벨**: `성인 의심`은 공공데이터 상호 키워드 기반 휴리스틱이며 법적·행정적 판단이 아닙니다.
- **디자인·레이아웃**: 자동화 테스트 환경에 브라우저가 없어 실제 픽셀 렌더링(특히 카카오맵 타일, iOS Safari·Android WebView의 `100dvh`/safe-area)은 기기에서 한 번 확인하는 것을 권장합니다.

---

## 10. GitHub Pages 배포 (`https://joonkil0213.github.io/pcline/`)

- 저장소: `github.com/joonkil0213/pcline` (public) · `main` = 이 `web/` 소스, `gh-pages` = 배포 산출물(`dist`)
- 현재 배포 방식: GitHub Pages 설정이 **Deploy from a branch → `gh-pages` / (root)** 이고, `bash scripts/deploy_pages.sh` 가 `VITE_BASE=/pcline/ npm run build` 후 `dist/`(+`.nojekyll`)를 `gh-pages` 브랜치로 강제 푸시합니다.
  - 이유: 연결된 GitHub App 토큰은 `.github/workflows/` 파일을 푸시할 권한(`workflows`)과 Actions variables 권한이 없어(`Resource not accessible by integration`) 워크플로 기반 배포가 막혀 있음.
  - `.github/workflows/deploy.yml` 은 준비만 되어 있음(로컬에 있고 커밋되지 않음) — 나중에 `workflows` 권한 있는 토큰이나 GitHub 웹에서 업로드하면 `main` 푸시마다 `npm ci → npm test → build → deploy-pages` 자동 배포로 전환 가능.
- 빌드 시 `VITE_BASE=/pcline/` 를 넘겨 `vite.config.ts` 의 `base` 가 `/pcline/` 로 바뀌고, 자산(`/pcline/assets/...`)과 데이터(`/pcline/data/pcbang_*.json`, `import.meta.env.BASE_URL` 경유)가 모두 서브 경로에서 로드됩니다. 로컬/Capacitor 빌드는 기존처럼 `./` 상대 경로를 씁니다.
- 키: `pcline/web/.env` 의 `VITE_KAKAO_MAP_KEY` 값을 빌드에 주입해 `gh-pages` 번들에 포함(JavaScript 키는 공개용·도메인 제한 키). `.env` 는 커밋하지 않습니다 — Actions 자동 배포로 전환하면 `gh variable set VITE_KAKAO_MAP_KEY --body "<key>" -R joonkil0213/pcline` (또는 `VITE_SUPABASE_URL` · `VITE_SUPABASE_ANON_KEY`) 변수로 넣으면 됩니다.
- 카카오 디벨로퍼스 → 플랫폼 → Web 사이트 도메인에 `https://joonkil0213.github.io` 가 등록되어 있어야 실지도가 뜹니다(등록 확인됨 · 2026-12-28 실지도 18,069개 핀 클러스터 표시 확인).
- `.env` · `.env.*`(예외 `.env.example`) · `node_modules` · `dist` · `.local` · `*.log` 는 `.gitignore` 로 제외됩니다.

---

## 11. 통합 기능 (2026-12-28) — 6탭 · 변동 공지 · 구인구직 · 포인트 · 추천인

- **6탭 내비게이션**: `지도`(내부 `지도 / 목록` 세그먼트) · `매매` · `구인구직` · `게시판` · `쪽지` · `내정보`.
  - `매매`·`게시판`·`구인구직`·`쪽지`는 비회원도 열람 가능. 매물 “지도에서 보기”는 잠금 상태면 30분 무료 체험을 안내하고, 체험·구독 중이면 카카오맵을 해당 좌표로 이동(`focusTarget`)한다.
  - 매매 · 게시판 · 쪽지 · 구인구직 글은 Supabase 연동 전까지 `localStorage`(`pcline:listings:v1` · `pcline:listing-favorites:v1` · `pcline:board-posts:v1` · `pcline:messages:v1` · `pcline:jobs:v1`)에 저장.
- **변동 공지(구독자 전용)**: `scripts/diff_localdata.py` 가 `pcbang_changes.json`(매장명·주소·좌표 포함 전체 피드)과 `pcbang_changes_summary.json`(집계만 — 잠금 사용자 공개용, 매장명 없음)을 생성.
  - `게시판` 상단 `공지사항`은 모든 사용자에게 공개(집계만)되고, 잠금 사용자는 요약 파일만 요청합니다(`pcbang_changes.json` 미요청 · 매장명 비노출). 무료 체험·구독자는 매장별 `변동 공지` 목록을 보고 항목을 눌러 지도 핀으로 이동할 수 있어요.
  - 정기 갱신: `python3 scripts/diff_localdata.py --old 이전.json --new ../data/pcbang_stores.json` (초기 시드는 `--seed-recent 50`).
- **구인구직 + 데모 포인트**: `constants.ts` 의 `JOB_POST_COST(3,000P)` · `JOB_SEEK_POST_COST(1,000P)` · `JOB_HIGHLIGHT_EXTRA(+2,000P)`,
  포인트 저장 `pcline:points:v1`(기본 5,000P) · 내역 `pcline:point-ledger:v1`. 충전 패키지는 `POINT_PACKAGES`(10,000원→11,000P / 30,000원→34,000P / 50,000원→58,000P / 100,000원→120,000P, 보너스 1,000P 단위).
- **추천인 이벤트**: `REFERRAL_BONUS_DAYS = 3`. `AccessRecord`에 `referralCode`(PCL-XXXX 결정적) · `referredBy`(1회) · `referralCount` · `bonusMapUntil`을 저장하며, 추천인 코드로 가입하거나 내정보에서 초대 시뮬레이션을 누르면 지도 +3일이 적용됩니다. 실서비스에서는 가입 RPC/트리거로 1회 검증이 필요합니다.

---

## 12. 🛡️ 캡처 · 무단 유출 방지 + 하단 사업자 정보 (2026-12-31)

### 캡처 · 유출 방지 (`src/lib/protection.ts` · `src/hooks/useContentProtection.ts` · `src/components/WatermarkOverlay.tsx`)
- **동적 반투명 워터마크 오버레이** (`pointer-events: none`, opacity 0.075, 사선 `-25deg` 반복 패턴):
  - 지도 · 목록 · 신규 인허가 · 매매(본문 전체) + 매장 상세 드로어 + 매물 상세 시트 위에 깔린다. 클릭 · 스크롤 · 지도 조작을 전혀 방해하지 않는다.
  - 로그인/체험/구독 회원: `마스킹 식별자 · 계정 ID · YYYY-MM-DD HH:mm` (예: `gu***@ex***.com · user-abc123 · 2026-12-31 14:45`) — 피씨라인은 전화번호를 수집하지 않아 마스킹 이메일을 식별자로 쓰며, 전화번호가 있으면 `010-****-6024` 형태로 마스킹한다. 문구는 30초마다 갱신.
  - 비회원: `PCLINE · 무단 복제 금지`.
- **복사 · 우클릭 · 드래그 · 인쇄 차단**: 유료 데이터 영역 `user-select: none` + `contextmenu` · `copy` · `cut` · `dragstart` 차단. 검색창 · 글쓰기 · 로그인 입력창 · 매장 메모(`input` · `textarea` · `contenteditable`)는 정상 입력/복사 가능. `@media print` 에서는 앱 화면(`.app-shell`)을 숨기고 “인쇄 및 PDF 저장이 제한된 서비스입니다.” 안내문만 표시.
- **단축키 차단**: `PrintScreen`(클립보드 비우기 시도 포함) · `F12` · `Ctrl/Cmd+P` · `Ctrl/Cmd+S`(Shift 포함) · `Ctrl/Cmd+Shift+I/J/C` · `Ctrl/Cmd+U`.
- **화면 이탈 가림**: `visibilitychange`(hidden) · `window.blur` 때 유료 화면을 CSS 블러로 가리고 “화면 보호 중” 안내를 띄운다. 다시 보이거나 포커스 복귀 · 터치/클릭 시 즉시 해제(지도 인스턴스·스크롤·입력 상태는 그대로).
- ⚠️ **한계 — 웹에서는 OS 레벨 스크린샷을 100% 원천 차단할 수 없습니다.** 외부 카메라 촬영, OS 캡처 도구, 일부 모바일 기기 화면 캡처는 웹 브라우저 권한 밖입니다. 워터마크 · 복사 차단 · 이탈 블러는 유출 억제와 추적을 위한 실전 방어이며, **추후 Android/iOS 네이티브 앱(Capacitor WebView) 전환 시 Android `FLAG_SECURE`(WindowManager.LayoutParams.FLAG_SECURE) · iOS 화면 캡처 감지(`isSecure` / `UIScreen.capturedDidChangeNotification`)를 적용해야 완전 차단**됩니다.
- 정적 JSON 한계(§9)와 함께: 번들·네트워크 레벨 데이터 자체는 공개 자산이므로 완전한 보호는 서버 API + RLS 로 옮겨야 합니다.

### 하단 사업자 정보 footer (`src/components/AppFooter.tsx`)
- 토스페이먼츠(PG) 카드사 심사용 필수 표기 — 모든 탭 하단에 작은 회색 텍스트로 표시.
  - 상호 `피씨라인` · 대표자 `박규태` · 사업자등록번호 `560-09-03220` · 통신판매업 신고번호 `신고 진행 중`(발급 후 교체)
  - 사업장 소재지 `경기도 의정부시 범골로82번길 52, 203호(의정부동)` · 고객문의 `010-3333-6024`

---
