/**
 * 피씨라인 Supabase 연동 자리 (placeholder)
 * ─────────────────────────────────────────────────────────────
 * ⚠️ 지금 이 앱의 회원가입·30분 무료 체험·구독 상태는 모두 브라우저 localStorage 기반의
 *    'UX 미리보기'다. 사용자가 저장소를 지우거나 기기 시계를 바꾸면 우회할 수 있다.
 *
 * 정식 출시(프로덕션)에서는 반드시 서버(Supabase/PostgreSQL)에서 강제해야 한다:
 *
 *  1) profiles 테이블에 trial_started_at / trial_expires_at 을 저장한다.
 *     - 값은 가입 시 DB 트리거에서 서버 시간(now())으로 '딱 한 번만' 설정한다.
 *       (클라이언트가 보낸 시간이나 update 문을 신뢰하지 않는다. 1계정 1회 = 이 컬럼이 null 일 때만 설정)
 *  2) pcbang_stores 의 RLS SELECT 정책을 아래처럼 강제한다.
 *       using ( exists ( select 1 from public.profiles p
 *                        where p.id = auth.uid()
 *                          and ( p.sub_until > now()
 *                                or (p.trial_expires_at is not null and now() < p.trial_expires_at) ) ) )
 *     → 무료 체험 중이거나 구독 중인 회원만 매장 데이터를 내려받을 수 있다.
 *  3) 현재 public/data/pcbang_stores_compact.json 정적 JSON 은 잠금 UI 미리보기용이다.
 *     정식 출시에서는 잠긴 사용자가 파일 URL 로 전체 매장을 받지 못하도록
 *     Supabase RLS(또는 서버 API)를 통해서만 매장 데이터를 제공해야 완전한 잠금이 된다.
 *  4) 무료 체험 종료 시각은 항상 서버 시간 now() 로 비교하고, 화면 카운트다운은 표시용으로만 쓴다.
 *
 * 환경 변수 (pcline/web/.env.example):
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
 * @supabase/supabase-js 는 아직 설치하지 않았다. 연동 시 npm i @supabase/supabase-js 후
 *   createClient(supabaseConfig.url, supabaseConfig.anonKey)
 * 로 교체하면 된다. (anon key 는 공개되어도 되는 키 — service_role 키는 절대 프론트엔드에 넣지 말 것)
 */
import type { AccessRecord, AccessStatus } from '../types';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export const supabaseConfig: SupabaseConfig = {
  url: (import.meta.env.VITE_SUPABASE_URL ?? '').trim(),
  anonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim(),
};

export const isSupabaseConfigured: boolean = Boolean(supabaseConfig.url && supabaseConfig.anonKey);

/**
 * 서버 측 30분 무료 체험 강제에 필요한 마이그레이션 SQL (참고용 · 실행은 출시 전에 Supabase SQL Editor 에서).
 * 현재 pcline/supabase/schema.sql 의 profiles 는 sub_until 컬럼만 있으므로 아래를 추가해야 한다.
 */
export const SUPABASE_TRIAL_MIGRATION_SQL = `-- 1) 무료 체험 컬럼 (1계정 1회 · 서버 시간 기준)
alter table public.profiles
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_expires_at timestamptz;

-- 2) 가입 시 프로필 생성 + 무료 30분 체험을 서버 시간으로 1회만 설정
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
`;

/**
 * 서버 기준 상태 계산 예시 (참고):
 *   status = record.subscribed ? 'subscribed'
 *          : record.trial_expires_at && Date.now() < Date.parse(record.trial_expires_at) ? 'trial_active'
 *          : 'trial_expired'
 * 실제 프로덕션에서는 이 판단을 서버(RLS/ RPC)가 하고, 클라이언트는 결과만 표시한다.
 */
export function describeServerGuard(record: AccessRecord, status: AccessStatus): string {
  if (!record.account) return 'guest: no server row';
  return `user=${record.account.id} status=${status} trial_expires_at=${record.trial_expires_at ?? 'null'}`;
}
