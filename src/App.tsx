import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccessRecord,
  AccessStatus,
  AccountView,
  BoardPost,
  BoardPostDraft,
  ChangesData,
  ChangesSummary,
  Conversation,
  FavoritesMap,
  FilterState,
  FocusTarget,
  JobPost,
  JobPostDraft,
  Listing,
  ListingDraft,
  MapSpotlight,
  MapSubView,
  OutlineData,
  PlanId,
  PointLedgerEntry,
  PointPackage,
  RegionsData,
  Store,
  StoreChange,
  TabKey,
  ToastMessage,
} from './types';
import { CHANGE_TYPE_LABEL, DEFAULT_POINTS, PLANS, REFERRAL_BONUS_POINTS } from './lib/constants';
import { EMPTY_FILTER, filterStores, loadOutline, loadRegions, loadStores } from './lib/data';
import {
  TRIAL_MS,
  activateDemoSubscriber,
  beginDemoTrial,
  canViewStores,
  clearToGuest,
  deriveStatus,
  findStoredAccount,
  getTrialRemainingMs,
  loadAccessRecord,
  loginWithSavedAccount,
  registerStoredAccount,
  resetAllLocalData,
  saveAccessRecord,
  signupWithTrial,
  simulateReferralInvite,
  syncStoredAccount,
} from './lib/access';
import { loadFavorites, saveFavorites } from './lib/favorites';
import { loadChanges, loadChangesSummary } from './lib/changes';
import {
  clearPointsData,
  loadPointLedger,
  loadPoints,
  savePointLedger,
  savePoints,
} from './lib/points';
import { BASE_JOB_POSTS, clearJobsData, loadCustomJobs, saveCustomJobs, sortJobs } from './lib/jobs';
import {
  BASE_BOARD_POSTS,
  BASE_LISTINGS,
  clearMarketLocalData,
  loadBoardPosts,
  loadConversations,
  loadCustomListings,
  loadListingFavorites,
  saveBoardPosts,
  saveConversations,
  saveCustomListings,
  saveListingFavorites,
  sortListings,
  sortPosts,
} from './lib/market';
import { formatNumber } from './lib/format';
import { useKakaoSdk } from './hooks/useKakaoSdk';
import { useContentProtection } from './hooks/useContentProtection';
import { buildWatermarkText, PRINT_NOTICE_DESC, PRINT_NOTICE_TITLE } from './lib/protection';
import { WatermarkOverlay } from './components/WatermarkOverlay';
import { AppFooter } from './components/AppFooter';
import { Header, TrialBar } from './components/Header';
import { BottomNav, SideNav } from './components/AppNav';
import { MapTabScreen } from './components/MapTabScreen';
import { MarketScreen } from './components/MarketScreen';
import { ListingDetailSheet } from './components/ListingDetailSheet';
import { BoardScreen } from './components/BoardScreen';
import { MessagesScreen } from './components/MessagesScreen';
import { JobsScreen } from './components/JobsScreen';
import { AccountScreen } from './components/AccountScreen';
import { StoreDetailSheet } from './components/StoreDetailSheet';
import { SignupModal, type AuthTab } from './components/SignupModal';
import { TrialExpiredModal } from './components/TrialExpiredModal';
import { PlanNoticeModal } from './components/PlanNoticeModal';

const KAKAO_KEY = (import.meta.env.VITE_KAKAO_MAP_KEY ?? '').trim();

export default function App() {
  const [tab, setTab] = useState<TabKey>('map');
  const [mapView, setMapView] = useState<MapSubView>('map');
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
  const [accountView, setAccountView] = useState<AccountView>('home');
  const [signupOpen, setSignupOpen] = useState(false);
  const [authTab, setAuthTab] = useState<AuthTab>('signup');
  const [expiredOpen, setExpiredOpen] = useState(false);
  const [planNoticeId, setPlanNoticeId] = useState<PlanId | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // ── 캡처 · 유출 방지 ─────────────────────────────────────────────
  // 전역 차단(복사 · 우클릭 · 드래그 · 단축키 · 인쇄) + 탭 이탈 블러 가림
  const captureShielded = useContentProtection();
  const [watermarkNow, setWatermarkNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setWatermarkNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const watermarkText = useMemo(
    () => buildWatermarkText(access.account, new Date(watermarkNow)),
    [access.account, watermarkNow],
  );

  // ── 직거래 매매 · 게시판 · 쪽지 (localStorage) ─────────────────────
  const [customListings, setCustomListings] = useState<Listing[]>(() => loadCustomListings());
  const [listingFavorites, setListingFavorites] = useState<string[]>(() => loadListingFavorites());
  const [customPosts, setCustomPosts] = useState<BoardPost[]>(() => loadBoardPosts());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState<MapSpotlight | null>(null);
  const [pendingListing, setPendingListing] = useState<Listing | null>(null);

  // ── 구인구직 · 데모 포인트 (localStorage) ─────────────────────────
  const [customJobs, setCustomJobs] = useState<JobPost[]>(() => loadCustomJobs());
  const [points, setPoints] = useState<number>(() => loadPoints());
  const [pointLedger, setPointLedger] = useState<PointLedgerEntry[]>(() => loadPointLedger());

  // ── 변동 공지 (공개 집계 + 구독자 전용 전체 피드) ───────────────────
  const [changesSummary, setChangesSummary] = useState<ChangesSummary | null>(null);
  const [changes, setChanges] = useState<ChangesData | null>(null);
  const [changesError, setChangesError] = useState<string | null>(null);
  const [changesRetryKey, setChangesRetryKey] = useState(0);

  const toastSeq = useRef(0);
  const mainRef = useRef<HTMLElement>(null);
  const prevStatusRef = useRef<AccessStatus | null>(null);

  const kakaoState = useKakaoSdk(KAKAO_KEY);

  const status = useMemo(() => deriveStatus(access, nowMs), [access, nowMs]);
  const remainingMs = status === 'trial_active' ? Math.max(getTrialRemainingMs(access, nowMs), 0) : 0;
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

  // 공개 집계 요약(매장명·주소 없음)은 누구나 로드 — 공지사항·회원가입 모달에 표시
  useEffect(() => {
    let alive = true;
    loadChangesSummary()
      .then((d) => {
        if (alive) setChangesSummary(d);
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

  // 변동 공지 전체 피드 — 열람 권한이 있을 때만 요청. 잠금으로 돌아가면 메모리에서도 비운다.
  useEffect(() => {
    if (!canView) {
      setChanges(null);
      setChangesError(null);
      return;
    }
    let alive = true;
    setChangesError(null);
    loadChanges()
      .then((d) => {
        if (alive) setChanges(d);
      })
      .catch((err: unknown) => {
        if (alive) setChangesError(err instanceof Error ? err.message : '변동 공지를 불러오지 못했어요.');
      });
    return () => {
      alive = false;
    };
  }, [canView, changesRetryKey]);

  // 잠금 상태에서 '지도에서 보기'를 눌렀다가 체험·구독을 시작하면 그 매물 좌표로 바로 이동
  useEffect(() => {
    if (!canView || !pendingListing) return;
    const l = pendingListing;
    setPendingListing(null);
    if (l.lat !== null && l.lng !== null) {
      setFilter({ ...EMPTY_FILTER });
      setMapView('map');
      setTab('map');
      setSpotlight({
        kind: 'listing',
        title: l.title,
        subtitle: `${l.area} · 권 ${formatNumber(l.premium)}만 / 월 ${formatNumber(l.rent)}만 / 보 ${formatNumber(l.deposit)}만`,
        lat: l.lat,
        lng: l.lng,
      });
      setFocusTarget({ lat: l.lat, lng: l.lng, nonce: Date.now() });
    }
  }, [canView, pendingListing]);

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

  const allListings = useMemo(() => sortListings([...customListings, ...BASE_LISTINGS]), [customListings]);
  const allPosts = useMemo(() => sortPosts([...customPosts, ...BASE_BOARD_POSTS]), [customPosts]);
  const allJobs = useMemo(() => sortJobs([...customJobs, ...BASE_JOB_POSTS]), [customJobs]);
  const selectedListing = selectedListingId ? allListings.find((l) => l.id === selectedListingId) ?? null : null;
  const selectedStore = selectedStoreId && canView ? storeIndex.get(selectedStoreId) ?? null : null;
  const favoritesCount = useMemo(() => Object.keys(favorites).length, [favorites]);
  const storesLoading = canView && !stores && !storesErr;
  const planNotice = planNoticeId ? PLANS.find((p) => p.id === planNoticeId) ?? null : null;
  const dataUpdatedAt = regions?.meta.data_updated_at ? regions.meta.data_updated_at.slice(0, 10) : '2026-12-27';
  const navBadges: Partial<Record<TabKey, number>> = {
    account: favoritesCount + listingFavorites.length,
  };

  const commitAccess = useCallback((next: AccessRecord, message?: string) => {
    saveAccessRecord(next);
    // 로그인된 가입 계정이면 최신 접근 기록을 pcline:accounts:v1 스냅샷에도 반영 (로그아웃 후 재로그인 시 복원)
    if (next.account && !next.account.demo) syncStoredAccount(next);
    setAccess(next);
    setNowMs(Date.now());
    if (message) showToast(message);
  }, [showToast]);

  // ── 포인트 적립 (추천인 보상 · 초대 테스트) ──────────────────────
  const grantPoints = useCallback(
    (amount: number, reason: string, toastText: string) => {
      const nextPoints = points + amount;
      const entry: PointLedgerEntry = {
        id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        amount,
        reason,
        createdAt: new Date().toISOString(),
        balanceAfter: nextPoints,
      };
      const nextLedger = [entry, ...pointLedger];
      setPoints(nextPoints);
      savePoints(nextPoints);
      setPointLedger(nextLedger);
      savePointLedger(nextLedger);
      showToast(toastText);
    },
    [points, pointLedger, showToast],
  );

  // ── 회원가입 / 로그인 / 로그아웃 / 무료 체험 ─────────────────────────
  const handleSignupSubmit = useCallback(
    (input: { email: string; name: string; password: string; referralCode?: string }) => {
      if (findStoredAccount(input.email)) {
        return { ok: false as const, error: '이미 가입된 이메일이에요. 로그인 탭에서 로그인해 주세요.' };
      }
      const result = signupWithTrial(
        access,
        { email: input.email, name: input.name, referralCode: input.referralCode },
        Date.now(),
      );
      if (!result.ok) return { ok: false as const, error: result.error };
      registerStoredAccount({
        email: input.email,
        name: input.name,
        password: input.password,
        record: result.record,
      });
      commitAccess(result.record);
      setSignupOpen(false);
      setExpiredOpen(false);
      if (result.record.referredBy) {
        grantPoints(
          REFERRAL_BONUS_POINTS,
          `추천인 가입 보상 +${formatNumber(REFERRAL_BONUS_POINTS)}P`,
          `추천인 코드 확인! ${formatNumber(REFERRAL_BONUS_POINTS)}포인트가 지급되었습니다.`,
        );
      } else {
        showToast('30분 무료 체험이 시작되었습니다.');
      }
      return { ok: true as const };
    },
    [access, commitAccess, grantPoints, showToast],
  );

  const handleLoginSubmit = useCallback(
    (input: { email: string; password: string }) => {
      const result = loginWithSavedAccount(access, input);
      if (!result.ok) return { ok: false as const, error: result.error };
      commitAccess(result.record);
      setSignupOpen(false);
      setExpiredOpen(false);
      showToast(`${result.record.account?.name ?? ''}님, 로그인되었습니다.`);
      return { ok: true as const };
    },
    [access, commitAccess, showToast],
  );

  const handleLogout = useCallback(() => {
    // 저장된 계정(pcline:accounts:v1)·찜·포인트는 그대로 두고 현재 세션만 비회원으로 되돌린다
    commitAccess(clearToGuest(access), '로그아웃되었습니다.');
    setAccountView('home');
    setSelectedStoreId(null);
    setSignupOpen(false);
    setExpiredOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  // ── 탭 이동 / 모달 ────────────────────────────────────────────────
  const handleOpenPlans = useCallback((planId?: PlanId) => {
    setTab('account');
    setAccountView('plan');
    setExpiredOpen(false);
    if (planId) setPlanNoticeId(planId);
  }, []);

  const handleTabChange = useCallback((next: TabKey) => {
    if (next === 'account') setAccountView('home');
    setTab(next);
  }, []);

  const handleOpenSignup = useCallback(() => {
    setExpiredOpen(false);
    setAuthTab('signup');
    setSignupOpen(true);
  }, []);

  const handleOpenLogin = useCallback(() => {
    setExpiredOpen(false);
    setAuthTab('login');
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

  // ── 직거래 매매 ───────────────────────────────────────────────────
  const handleOpenListing = useCallback((listing: Listing) => {
    setSelectedListingId(listing.id);
  }, []);

  const handleCloseListing = useCallback(() => setSelectedListingId(null), []);

  const handleToggleListingFavorite = useCallback(
    (id: string) => {
      const exists = listingFavorites.includes(id);
      const next = exists ? listingFavorites.filter((x) => x !== id) : [...listingFavorites, id];
      setListingFavorites(next);
      saveListingFavorites(next);
      showToast(exists ? '찜한 매물에서 뺐어요.' : '찜한 매물에 저장했어요.');
    },
    [listingFavorites, showToast],
  );

  const handleCreateListing = useCallback(
    (draft: ListingDraft) => {
      const now = new Date().toISOString();
      const listing: Listing = {
        ...draft,
        id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source: '직접',
        pinned: false,
        time: '방금 전',
        views: 1,
        createdAt: now,
      };
      const next = [listing, ...customListings];
      setCustomListings(next);
      saveCustomListings(next);
      showToast('매물이 등록되었습니다.');
    },
    [customListings, showToast],
  );

  const handleShowListingOnMap = useCallback(
    (listing: Listing) => {
      if (listing.lat === null || listing.lng === null) {
        showToast('이 매물은 좌표 정보가 없어 지도에 표시할 수 없어요.');
        return;
      }
      setSelectedListingId(null);
      setMapView('map');
      setTab('map');
      setFilter({ ...EMPTY_FILTER });
      setSpotlight({
        kind: 'listing',
        title: listing.title,
        subtitle: `${listing.area} · 권 ${formatNumber(listing.premium)}만 / 월 ${formatNumber(listing.rent)}만 / 보 ${formatNumber(listing.deposit)}만`,
        lat: listing.lat,
        lng: listing.lng,
      });
      if (canView) {
        setFocusTarget({ lat: listing.lat, lng: listing.lng, nonce: Date.now() });
      } else {
        setPendingListing(listing);
        if (status === 'trial_expired') {
          setExpiredOpen(true);
          showToast('무료 체험이 종료되었어요. 이용권을 구독하면 매물 위치를 지도에서 볼 수 있어요.');
        } else {
          setSignupOpen(true);
          showToast('30분 무료 체험을 시작하면 매물 위치를 지도에서 바로 보여 드려요.');
        }
      }
    },
    [canView, status, showToast],
  );

  // ── 쪽지 ──────────────────────────────────────────────────────────
  const handleInquire = useCallback(
    (listing: Listing) => {
      setSelectedListingId(null);
      let target = conversations.find((c) => c.listingId === listing.id);
      if (!target) {
        const now = new Date().toISOString();
        target = {
          id: `thread_${listing.id}`,
          listingId: listing.id,
          listingTitle: listing.title,
          peerName: '판매자',
          messages: [],
          updatedAt: now,
        };
        const next = [target, ...conversations];
        setConversations(next);
        saveConversations(next);
      }
      setActiveThreadId(target.id);
      setTab('messages');
      showToast('1:1 쪽지 문의를 시작했습니다.');
    },
    [conversations, showToast],
  );

  const handleSendMessage = useCallback(
    (threadId: string, text: string) => {
      const now = new Date().toISOString();
      const next = conversations.map((c) =>
        c.id === threadId
          ? {
              ...c,
              messages: [
                ...c.messages,
                { id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, fromMe: true, text, at: now },
              ],
              updatedAt: now,
            }
          : c,
      );
      setConversations(next);
      saveConversations(next);
    },
    [conversations],
  );

  const handleSelectThread = useCallback((id: string | null) => setActiveThreadId(id), []);

  const handleGoMarket = useCallback(() => setTab('market'), []);
  const handleGoAccount = useCallback(() => {
    setAccountView('home');
    setTab('account');
  }, []);

  // ── 구인구직 · 데모 포인트 ────────────────────────────────────────
  const handleChargePackage = useCallback(
    (pkg: PointPackage) => {
      const nextPoints = points + pkg.total;
      const entry: PointLedgerEntry = {
        id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        amount: pkg.total,
        reason: `포인트 충전 (${formatNumber(pkg.price)}원 · 보너스 ${formatNumber(pkg.bonus)}P)`,
        createdAt: new Date().toISOString(),
        balanceAfter: nextPoints,
      };
      const nextLedger = [entry, ...pointLedger];
      setPoints(nextPoints);
      savePoints(nextPoints);
      setPointLedger(nextLedger);
      savePointLedger(nextLedger);
      showToast(
        `${formatNumber(pkg.price)}원 충전 완료 · +${formatNumber(pkg.total)}P (보너스 ${formatNumber(pkg.bonus)}P 포함)`,
      );
    },
    [points, pointLedger, showToast],
  );

  const handleCreateJob = useCallback(
    (draft: JobPostDraft, cost: number) => {
      if (points < cost) {
        showToast('포인트가 부족합니다. 내정보 > 포인트 충전 · 내역에서 충전해 주세요.');
        return;
      }
      const now = new Date().toISOString();
      const job: JobPost = {
        ...draft,
        id: `j_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        time: '방금 전',
        sample: false,
        createdAt: now,
      };
      const nextJobs = [job, ...customJobs];
      setCustomJobs(nextJobs);
      saveCustomJobs(nextJobs);

      const nextPoints = points - cost;
      const entry: PointLedgerEntry = {
        id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        amount: -cost,
        reason: draft.kind === '구인' ? '구인 글 등록' : '구직 글 등록',
        createdAt: now,
        balanceAfter: nextPoints,
      };
      const nextLedger = [entry, ...pointLedger];
      setPoints(nextPoints);
      savePoints(nextPoints);
      setPointLedger(nextLedger);
      savePointLedger(nextLedger);
      showToast(`${formatNumber(cost)}P 차감하고 ${draft.kind} 글을 등록했어요.`);
    },
    [points, pointLedger, customJobs, showToast],
  );

  const handleInquireJob = useCallback(
    (job: JobPost) => {
      const convId = `thread_job_${job.id}`;
      let target = conversations.find((c) => c.id === convId);
      if (!target) {
        target = {
          id: convId,
          listingId: `job:${job.id}`,
          listingTitle: job.title,
          peerName: job.author,
          messages: [],
          updatedAt: new Date().toISOString(),
        };
        const next = [target, ...conversations];
        setConversations(next);
        saveConversations(next);
      }
      setActiveThreadId(target.id);
      setTab('messages');
      showToast('1:1 쪽지 지원/문의를 시작했어요. 궁금한 점을 남겨 보세요.');
    },
    [conversations, showToast],
  );

  // ── 게시판 ────────────────────────────────────────────────────────
  const handleCreatePost = useCallback(
    (draft: BoardPostDraft) => {
      const now = new Date().toISOString();
      const post: BoardPost = {
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        category: draft.category,
        title: draft.title,
        body: draft.body,
        author: draft.author || '익명',
        time: '방금 전',
        views: 1,
        isAd: draft.category === '광고/홍보',
        createdAt: now,
      };
      const next = [post, ...customPosts];
      setCustomPosts(next);
      saveBoardPosts(next);
      showToast('글이 등록되었습니다.');
    },
    [customPosts, showToast],
  );

  // ── 변동 공지 → 지도에서 보기 ──────────────────────────────────────
  const handleRetryChanges = useCallback(() => {
    setChangesError(null);
    setChanges(null);
    setChangesRetryKey((k) => k + 1);
  }, []);

  const handleShowChangeOnMap = useCallback(
    (item: StoreChange) => {
      const typeLabel = CHANGE_TYPE_LABEL[item.type];
      const title =
        item.type === 'renamed' && item.old_name && item.new_name ? `${item.old_name} → ${item.new_name}` : item.name;
      setSelectedListingId(null);
      setMapView('map');
      setTab('map');
      if (item.lat === null || item.lng === null) {
        setSpotlight(null);
        showToast('이 매장은 좌표 정보가 없어 지도 핀으로 표시할 수 없어요.');
        return;
      }
      const sggValid =
        item.sgg_code && regions?.sidos.some((s) => s.name === item.sido && s.sggs.some((g) => g.code === item.sgg_code))
          ? item.sgg_code
          : null;
      const query = item.type === 'closed' ? '' : item.name;
      const updated = item.license_date ?? item.changed_date ?? '';
      setFilter({ sido: item.sido, sgg: sggValid, category: 'all', query, noCoords: false });
      setSpotlight({
        kind: 'change',
        title,
        subtitle: `${typeLabel}${updated ? ` · ${updated}` : ''} · ${item.sido}${item.address_road ? ` · ${item.address_road}` : ''}`,
        lat: item.lat,
        lng: item.lng,
      });
      setFocusTarget({ lat: item.lat, lng: item.lng, nonce: Date.now() });
    },
    [regions, showToast],
  );

  // ── 지역 이동 ─────────────────────────────────────────────────────
  const handleGoMap = useCallback((sido: string | null, sgg: string | null) => {
    setFilter((prev) => ({ ...prev, sido, sgg, noCoords: false }));
    setMapView('map');
    setSpotlight(null);
    setTab('map');
  }, []);

  const handleRetryStores = useCallback(() => {
    setStoresErr(null);
    setRetryKey((k) => k + 1);
  }, []);

  // ── 데모 미리보기 컨트롤 ──────────────────────────────────────────
  const handleDemoGuest = useCallback(() => {
    commitAccess(clearToGuest(access), '비회원 상태로 전환했습니다.');
    setSelectedStoreId(null);
    setSignupOpen(false);
    setExpiredOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoStartTrial = useCallback(() => {
    commitAccess(beginDemoTrial(access, Date.now(), TRIAL_MS), '30분 무료 체험을 시작했습니다.');
    setExpiredOpen(false);
    setSignupOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoTenSeconds = useCallback(() => {
    commitAccess(beginDemoTrial(access, Date.now(), 10_000), '체험 시간이 10초 남았습니다.');
    setExpiredOpen(false);
    setSignupOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoSubscriber = useCallback(() => {
    commitAccess(activateDemoSubscriber(access, Date.now(), 'm12'), '구독자 모드로 전환했습니다.');
    setExpiredOpen(false);
    setSignupOpen(false);
    setPlanNoticeId(null);
  }, [access, commitAccess]);

  const handleDemoSubscribeWithPlan = useCallback(
    (planId: PlanId) => {
      const plan = PLANS.find((p) => p.id === planId);
      commitAccess(
        activateDemoSubscriber(access, Date.now(), planId),
        `${plan ? plan.label : '선택한 플랜'} 구독 상태로 전환했습니다.`,
      );
      setPlanNoticeId(null);
      setExpiredOpen(false);
    },
    [access, commitAccess],
  );

  const handleDemoReset = useCallback(() => {
    const fresh = resetAllLocalData();
    clearMarketLocalData();
    clearJobsData();
    clearPointsData();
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
    // 매매 · 게시판 · 쪽지 · 구인구직 · 데모 포인트 로컬 데이터 초기화
    setCustomListings([]);
    setListingFavorites([]);
    setCustomPosts([]);
    setConversations(loadConversations());
    setActiveThreadId(null);
    setSelectedListingId(null);
    setSpotlight(null);
    setPendingListing(null);
    setMapView('map');
    setCustomJobs([]);
    setPoints(DEFAULT_POINTS);
    setPointLedger([]);
    setAccountView('home');
    showToast('데이터를 초기화했습니다.');
  }, [showToast]);

  const handleSimulateReferral = useCallback(() => {
    if (!access.account) {
      setSignupOpen(true);
      return;
    }
    commitAccess(simulateReferralInvite(access));
    grantPoints(
      REFERRAL_BONUS_POINTS,
      `친구 초대 보상 +${formatNumber(REFERRAL_BONUS_POINTS)}P`,
      `친구 초대 완료! ${formatNumber(REFERRAL_BONUS_POINTS)}포인트가 지급되었습니다.`,
    );
  }, [access, commitAccess, grantPoints]);

  return (
    <>
    <div className={`app-shell${captureShielded ? ' is-capture-shielded' : ''}`}>
      <div className="top-shell">
        <Header
          status={status}
          account={access.account}
          onBrand={() => setTab('map')}
          onStatusClick={() => {
            setAccountView('home');
            setTab('account');
          }}
          onLogin={handleOpenLogin}
          onSignup={handleOpenSignup}
        />
        {status === 'trial_active' ? (
          <TrialBar remainingMs={remainingMs} onOpenPlans={() => handleOpenPlans()} />
        ) : null}
      </div>

      <div className="app-body">
        <SideNav tab={tab} onChange={handleTabChange} badges={navBadges} regions={regions} />
        <div className="app-main-wrap">
        <main ref={mainRef} className={`main-content${tab === 'map' ? ' is-map' : ''}`}>
          {tab === 'map' ? (
            <MapTabScreen
              mapView={mapView}
              onMapViewChange={setMapView}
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
              spotlight={spotlight}
              onClearSpotlight={() => setSpotlight(null)}
              onGoMap={handleGoMap}
              changes={canView ? changes : null}
              changesSummary={changesSummary}
              changesError={canView ? changesError : null}
              onRetryChanges={handleRetryChanges}
              onShowChangeOnMap={handleShowChangeOnMap}
            />
          ) : null}

          {tab === 'market' ? (
            <MarketScreen
              listings={allListings}
              favorites={listingFavorites}
              regions={regions}
              onToggleFavorite={handleToggleListingFavorite}
              onOpenListing={handleOpenListing}
              onCreateListing={handleCreateListing}
            />
          ) : null}

          {tab === 'jobs' ? (
            <JobsScreen
              jobs={allJobs}
              points={points}
              accountName={access.account?.name ?? null}
              onChargePackage={handleChargePackage}
              onCreateJob={handleCreateJob}
              onInquireJob={handleInquireJob}
              onOpenAccount={handleGoAccount}
            />
          ) : null}

          {tab === 'board' ? (
            <BoardScreen
              status={status}
              canView={canView}
              posts={allPosts}
              changesSummary={changesSummary}
              dataUpdatedAt={dataUpdatedAt}
              onOpenSignup={handleOpenSignup}
              onOpenPlans={() => handleOpenPlans()}
              onCreatePost={handleCreatePost}
              accountName={access.account?.name ?? null}
            />
          ) : null}

          {tab === 'messages' ? (
            <MessagesScreen
              conversations={conversations}
              activeThreadId={activeThreadId}
              onSelectThread={handleSelectThread}
              onSendMessage={handleSendMessage}
              onGoMarket={handleGoMarket}
            />
          ) : null}

          {tab === 'account' ? (
            <AccountScreen
              view={accountView}
              onViewChange={setAccountView}
              status={status}
              access={access}
              remainingMs={remainingMs}
              canView={canView}
              stores={stores}
              storeIndex={storeIndex}
              favorites={favorites}
              listings={allListings}
              listingFavorites={listingFavorites}
              points={points}
              pointLedger={pointLedger}
              onChargePackage={handleChargePackage}
              onSimulateReferral={handleSimulateReferral}
              onOpenSignup={handleOpenSignup}
              onOpenPlans={() => handleOpenPlans()}
              onLogout={handleLogout}
              onSelectStore={handleSelectStore}
              onRemoveFavorite={handleRemoveFavorite}
              onGoMap={() => {
                setMapView('map');
                setTab('map');
              }}
              onOpenListing={handleOpenListing}
              onToggleListingFavorite={handleToggleListingFavorite}
              onGoMarket={handleGoMarket}
              onSelectPlan={(planId) => setPlanNoticeId(planId)}
              onDemoGuest={handleDemoGuest}
              onDemoStartTrial={handleDemoStartTrial}
              onDemoTenSeconds={handleDemoTenSeconds}
              onDemoSubscriber={handleDemoSubscriber}
              onDemoSignupModal={() => {
                setAuthTab('signup');
                setSignupOpen(true);
              }}
              onDemoReset={handleDemoReset}
            />
          ) : null}
        </main>
        <WatermarkOverlay text={watermarkText} />
        </div>
      </div>

      <AppFooter />

      <BottomNav tab={tab} onChange={handleTabChange} badges={navBadges} />

      {selectedStore && canView ? (
        <StoreDetailSheet
          key={selectedStore.id}
          store={selectedStore}
          isFavorite={Boolean(favorites[selectedStore.id])}
          memo={favorites[selectedStore.id]?.memo ?? ''}
          watermarkText={watermarkText}
          onToggleFavorite={handleToggleFavorite}
          onMemoChange={handleMemoChange}
          onClose={handleCloseDetail}
        />
      ) : null}

      {selectedListing ? (
        <ListingDetailSheet
          key={selectedListing.id}
          listing={selectedListing}
          isFavorite={listingFavorites.includes(selectedListing.id)}
          watermarkText={watermarkText}
          onToggleFavorite={handleToggleListingFavorite}
          onShowOnMap={handleShowListingOnMap}
          onInquire={handleInquire}
          onClose={handleCloseListing}
        />
      ) : null}

      {signupOpen ? (
        <SignupModal
          initialTab={authTab}
          onClose={() => setSignupOpen(false)}
          onSubmit={handleSignupSubmit}
          onLogin={handleLoginSubmit}
          noticeNewCount={changesSummary?.counts.new ?? null}
          noticeLatestDate={changesSummary?.meta.latest_license_date ?? null}
        />
      ) : null}

      {expiredOpen ? <TrialExpiredModal onClose={() => setExpiredOpen(false)} onOpenPlans={handleOpenPlans} /> : null}

      {planNotice ? (
        <PlanNoticeModal
          plan={planNotice}
          onClose={() => setPlanNoticeId(null)}
          onSelect={handleDemoSubscribeWithPlan}
        />
      ) : null}

      {captureShielded ? (
        <div className="capture-shield" role="status" aria-live="polite">
          <div className="capture-shield-card">
            <strong>화면 보호 중</strong>
            <span>유료 데이터 화면을 잠시 가렸어요. 돌아오면 바로 표시됩니다.</span>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div key={toast.id} className="toast" role="status">
          {toast.text}
        </div>
      ) : null}
    </div>
    {/* 인쇄 · PDF 저장 시 앱 화면 대신 안내문만 표시 (@media print) */}
    <div className="print-notice" role="note">
      <strong>{PRINT_NOTICE_TITLE}</strong>
      <span>{PRINT_NOTICE_DESC}</span>
    </div>
    </>
  );
}
