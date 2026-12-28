import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccessRecord,
  AccessStatus,
  FavoritesMap,
  FilterState,
  FocusTarget,
  OutlineData,
  PlanId,
  RegionsData,
  Store,
  TabKey,
  ToastMessage,
} from './types';
import { PLANS } from './lib/constants';
import { EMPTY_FILTER, filterStores, loadOutline, loadRegions, loadStores } from './lib/data';
import {
  TRIAL_MS,
  activateDemoSubscriber,
  beginDemoTrial,
  canViewStores,
  clearToGuest,
  deriveStatus,
  getTrialRemainingMs,
  loadAccessRecord,
  resetAllLocalData,
  saveAccessRecord,
  signupWithTrial,
} from './lib/access';
import { loadFavorites, saveFavorites } from './lib/favorites';
import { useKakaoSdk } from './hooks/useKakaoSdk';
import { Header, TrialBar } from './components/Header';
import { BottomNav, SideNav } from './components/AppNav';
import { MapScreen } from './components/MapScreen';
import { RegionsScreen } from './components/RegionsScreen';
import { FavoritesScreen } from './components/FavoritesScreen';
import { PlansScreen } from './components/PlansScreen';
import { StoreDetailSheet } from './components/StoreDetailSheet';
import { SignupModal } from './components/SignupModal';
import { TrialExpiredModal } from './components/TrialExpiredModal';
import { PlanNoticeModal } from './components/PlanNoticeModal';

const KAKAO_KEY = (import.meta.env.VITE_KAKAO_MAP_KEY ?? '').trim();

export default function App() {
  const [tab, setTab] = useState<TabKey>('map');
  const [access, setAccess] = useState<AccessRecord>(() => loadAccessRecord());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [regions, setRegions] = useState<RegionsData | null>(null);
  const [outline, setOutline] = useState<OutlineData | null>(null);
  const [stores, setStores] = useState<Store[] | null>(null);
  const [storesErr, setStoresErr] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [filter, setFilter] = useState<FilterState>({ ...EMPTY_FILTER });
  const [favorites, setFavorites] = useState<FavoritesMap>(() => loadFavorites());
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [signupOpen, setSignupOpen] = useState(false);
  const [expiredOpen, setExpiredOpen] = useState(false);
  const [planNoticeId, setPlanNoticeId] = useState<PlanId | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastSeq = useRef(0);
  const mainRef = useRef<HTMLElement>(null);
  const prevStatusRef = useRef<AccessStatus | null>(null);

  const kakaoState = useKakaoSdk(KAKAO_KEY);

  const status = useMemo(() => deriveStatus(access, nowMs), [access, nowMs]);
  const remainingMs = status === 'trial_active' ? getTrialRemainingMs(access, nowMs) : 0;
  const canView = canViewStores(status);

  const showToast = useCallback((text: string) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, text });
  }, []);

  // 토스트 자동 닫힘
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => {
      setToast((cur) => (cur && cur.id === toast.id ? null : cur));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // 지역 요약 · 미리보기 외곽선은 항상 로드 (잠금 화면 시·도 배지용)
  useEffect(() => {
    let alive = true;
    loadRegions()
      .then((d) => {
        if (alive) setRegions(d);
      })
      .catch(() => undefined);
    loadOutline()
      .then((d) => {
        if (alive) setOutline(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // 무료 체험 중에는 0.5초마다 현재 시각 갱신 (탭 복귀·포커스 시 즉시 보정)
  useEffect(() => {
    if (status !== 'trial_active') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    const sync = () => setNowMs(Date.now());
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
    };
  }, [status]);

  // trial_active → trial_expired 로 넘어가는 순간 자동 재잠금 + 만료 모달
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (prev === 'trial_active' && status === 'trial_expired') {
      setSelectedStoreId(null);
      setExpiredOpen(true);
    }
  }, [status]);

  // 열람 권한이 생기면 컴팩트 매장 데이터 로드 (잠금 상태에서는 요청하지 않음)
  useEffect(() => {
    if (!canView || stores) return;
    let alive = true;
    loadStores()
      .then((list) => {
        if (alive) setStores(list);
      })
      .catch((err: unknown) => {
        if (alive) setStoresErr(err instanceof Error ? err.message : '알 수 없는 오류가 발생했어요.');
      });
    return () => {
      alive = false;
    };
  }, [canView, stores, retryKey]);

  // 잠금으로 돌아가면 선택된 상세 시트 닫기
  useEffect(() => {
    if (!canView && selectedStoreId) setSelectedStoreId(null);
  }, [canView, selectedStoreId]);

  // 탭 변경 시 스크롤 맨 위로
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [tab]);

  const storeIndex = useMemo(() => {
    const map = new Map<string, Store>();
    if (stores) for (const s of stores) map.set(s.id, s);
    return map;
  }, [stores]);

  const filteredStores = useMemo(() => {
    if (!canView || !stores) return [];
    return filterStores(stores, filter);
  }, [canView, stores, filter]);

  const selectedStore = selectedStoreId && canView ? storeIndex.get(selectedStoreId) ?? null : null;
  const favoritesCount = useMemo(() => Object.keys(favorites).length, [favorites]);
  const storesLoading = canView && !stores && !storesErr;
  const planNotice = planNoticeId ? PLANS.find((p) => p.id === planNoticeId) ?? null : null;

  const commitAccess = useCallback((next: AccessRecord, message?: string) => {
    saveAccessRecord(next);
    setAccess(next);
    setNowMs(Date.now());
    if (message) showToast(message);
  }, [showToast]);

  // ── 회원가입 / 무료 체험 ───────────────────────────────────────────
  const handleSignupSubmit = useCallback(
    (input: { email: string; name: string }) => {
      const result = signupWithTrial(access, input, Date.now());
      if (!result.ok) return { ok: false as const, error: result.error };
      commitAccess(result.record);
      setSignupOpen(false);
      setExpiredOpen(false);
      showToast('30분 무료 체험이 시작되었어요! 지금부터 모든 매장을 볼 수 있어요.');
      return { ok: true as const };
    },
    [access, commitAccess, showToast],
  );

  const handleQuickDemo = useCallback(() => {
    const result = signupWithTrial(access, { email: '', name: '체험회원', demo: true }, Date.now());
    if (!result.ok) return { ok: false as const, error: result.error };
    commitAccess(result.record);
    setSignupOpen(false);
    setExpiredOpen(false);
    showToast('데모 회원가입 완료! 30분 무료 체험이 시작되었어요.');
    return { ok: true as const };
  }, [access, commitAccess, showToast]);

  // ── 탭 이동 / 모달 ────────────────────────────────────────────────
  const handleOpenPlans = useCallback((planId?: PlanId) => {
    setTab('plans');
    setExpiredOpen(false);
    if (planId) setPlanNoticeId(planId);
  }, []);

  const handleOpenSignup = useCallback(() => {
    setExpiredOpen(false);
    setSignupOpen(true);
  }, []);

  // ── 매장 상세 / 찜 / 메모 ─────────────────────────────────────────
  const handleSelectStore = useCallback((store: Store) => {
    setSelectedStoreId(store.id);
  }, []);

  const handleFocusStore = useCallback((store: Store) => {
    setSelectedStoreId(store.id);
    if (store.lat !== null && store.lng !== null) {
      setFocusTarget({ lat: store.lat, lng: store.lng, nonce: Date.now() });
    }
  }, []);

  const handleCloseDetail = useCallback(() => setSelectedStoreId(null), []);

  const handleToggleFavorite = useCallback(
    (id: string) => {
      const exists = Boolean(favorites[id]);
      setFavorites((prev) => {
        const next: FavoritesMap = { ...prev };
        if (next[id]) {
          delete next[id];
        } else {
          const now = new Date().toISOString();
          next[id] = { memo: prev[id]?.memo ?? '', savedAt: now, updatedAt: now };
        }
        saveFavorites(next);
        return next;
      });
      showToast(exists ? '관심 매장에서 뺐어요.' : '관심 매장에 찜했어요.');
    },
    [favorites, showToast],
  );

  const handleMemoChange = useCallback((id: string, memo: string) => {
    setFavorites((prev) => {
      const cur = prev[id];
      if (!cur && memo === '') return prev;
      const now = new Date().toISOString();
      const next: FavoritesMap = {
        ...prev,
        [id]: { memo, savedAt: cur?.savedAt ?? now, updatedAt: now },
      };
      saveFavorites(next);
      return next;
    });
  }, []);

  const handleRemoveFavorite = useCallback(
    (id: string) => {
      setFavorites((prev) => {
        if (!prev[id]) return prev;
        const next: FavoritesMap = { ...prev };
        delete next[id];
        saveFavorites(next);
        return next;
      });
      showToast('관심 매장에서 뺐어요.');
    },
    [showToast],
  );

  // ── 지역 이동 ─────────────────────────────────────────────────────
  const handleGoMap = useCallback((sido: string | null, sgg: string | null) => {
    setFilter((prev) => ({ ...prev, sido, sgg }));
    setTab('map');
  }, []);

  const handleRetryStores = useCallback(() => {
    setStoresErr(null);
    setRetryKey((k) => k + 1);
  }, []);

  // ── 데모 미리보기 컨트롤 ──────────────────────────────────────────
  const handleDemoGuest = useCallback(() => {
    commitAccess(clearToGuest(access), '비회원 잠금 상태로 전환했어요. 시·도별 합계만 보여요.');
    setSelectedStoreId(null);
    setSignupOpen(false);
    setExpiredOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoStartTrial = useCallback(() => {
    commitAccess(beginDemoTrial(access, Date.now(), TRIAL_MS), '새 데모 계정으로 30분 무료 체험을 시작했어요 (실서비스는 1계정 1회).');
    setExpiredOpen(false);
    setSignupOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoTenSeconds = useCallback(() => {
    commitAccess(beginDemoTrial(access, Date.now(), 10_000), '체험 시간이 10초 남았어요. 곧 자동으로 만료돼요!');
    setExpiredOpen(false);
    setSignupOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoSubscriber = useCallback(() => {
    commitAccess(activateDemoSubscriber(access, Date.now(), 'm12'), '구독자 모드로 전환했어요 (지도 12개월 데모).');
    setExpiredOpen(false);
    setSignupOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoSubscribeWithPlan = useCallback(
    (planId: PlanId) => {
      const plan = PLANS.find((p) => p.id === planId);
      commitAccess(
        activateDemoSubscriber(access, Date.now(), planId),
        `${plan ? plan.label : '선택한 플랜'} 구독 상태를 데모로 미리보기 중이에요.`,
      );
      setPlanNoticeId(null);
      setExpiredOpen(false);
    },
    [access, commitAccess],
  );

  const handleDemoReset = useCallback(() => {
    const fresh = resetAllLocalData();
    setAccess(fresh);
    setNowMs(Date.now());
    setFavorites({});
    setStores(null);
    setStoresErr(null);
    setSelectedStoreId(null);
    setFilter({ ...EMPTY_FILTER });
    setSignupOpen(false);
    setExpiredOpen(false);
    setPlanNoticeId(null);
    showToast('로컬 데이터를 모두 초기화했어요.');
  }, [showToast]);

  return (
    <div className="app-shell">
      <div className="top-shell">
        <Header
          status={status}
          account={access.account}
          onBrand={() => setTab('map')}
          onStatusClick={() => setTab('plans')}
        />
        {status === 'trial_active' ? (
          <TrialBar remainingMs={remainingMs} onOpenPlans={() => setTab('plans')} />
        ) : null}
      </div>

      <div className="app-body">
        <SideNav tab={tab} onChange={setTab} favoritesCount={favoritesCount} regions={regions} />
        <main ref={mainRef} className={`main-content${tab === 'map' ? ' is-map' : ''}`}>
          {tab === 'map' ? (
            <MapScreen
              status={status}
              canView={canView}
              regions={regions}
              outline={outline}
              stores={stores}
              storesError={storesErr}
              storesLoading={storesLoading}
              filteredStores={filteredStores}
              filter={filter}
              onFilterChange={setFilter}
              selectedStoreId={selectedStoreId}
              onSelectStore={handleSelectStore}
              onFocusStore={handleFocusStore}
              onOpenSignup={handleOpenSignup}
              onOpenPlans={() => handleOpenPlans()}
              kakaoState={kakaoState}
              focusTarget={focusTarget}
              onRetryStores={handleRetryStores}
            />
          ) : null}

          {tab === 'regions' ? (
            <RegionsScreen
              regions={regions}
              canView={canView}
              status={status}
              stores={stores}
              onGoMap={handleGoMap}
              onSelectStore={handleSelectStore}
              onOpenSignup={handleOpenSignup}
              onOpenPlans={() => handleOpenPlans()}
            />
          ) : null}

          {tab === 'favorites' ? (
            <FavoritesScreen
              canView={canView}
              status={status}
              stores={stores}
              storeIndex={storeIndex}
              favorites={favorites}
              onSelectStore={handleSelectStore}
              onRemoveFavorite={handleRemoveFavorite}
              onGoMap={() => setTab('map')}
              onOpenSignup={handleOpenSignup}
              onOpenPlans={() => handleOpenPlans()}
            />
          ) : null}

          {tab === 'plans' ? (
            <PlansScreen
              status={status}
              access={access}
              remainingMs={remainingMs}
              onOpenSignup={handleOpenSignup}
              onSelectPlan={(planId) => setPlanNoticeId(planId)}
              onDemoGuest={handleDemoGuest}
              onDemoStartTrial={handleDemoStartTrial}
              onDemoTenSeconds={handleDemoTenSeconds}
              onDemoSubscriber={handleDemoSubscriber}
              onDemoSignupModal={() => setSignupOpen(true)}
              onDemoReset={handleDemoReset}
            />
          ) : null}
        </main>
      </div>

      <BottomNav tab={tab} onChange={setTab} favoritesCount={favoritesCount} />

      {selectedStore && canView ? (
        <StoreDetailSheet
          key={selectedStore.id}
          store={selectedStore}
          isFavorite={Boolean(favorites[selectedStore.id])}
          memo={favorites[selectedStore.id]?.memo ?? ''}
          onToggleFavorite={handleToggleFavorite}
          onMemoChange={handleMemoChange}
          onClose={handleCloseDetail}
        />
      ) : null}

      {signupOpen ? (
        <SignupModal onClose={() => setSignupOpen(false)} onSubmit={handleSignupSubmit} onQuickDemo={handleQuickDemo} />
      ) : null}

      {expiredOpen ? <TrialExpiredModal onClose={() => setExpiredOpen(false)} onOpenPlans={handleOpenPlans} /> : null}

      {planNotice ? (
        <PlanNoticeModal
          plan={planNotice}
          onClose={() => setPlanNoticeId(null)}
          onDemoSubscribe={handleDemoSubscribeWithPlan}
        />
      ) : null}

      {toast ? (
        <div key={toast.id} className="toast" role="status">
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
