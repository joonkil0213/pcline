import type {
  AccessStatus,
  FilterState,
  FocusTarget,
  MapSpotlight,
  MapSubView,
  OutlineData,
  RegionsData,
  Store,
} from '../types';
import type { KakaoSdkState } from '../hooks/useKakaoSdk';
import { BellIcon, ListIcon, LockIcon, MapIcon } from './Icons';
import { MapScreen } from './MapScreen';
import { RegionsScreen } from './RegionsScreen';

interface MapTabScreenProps {
  mapView: MapSubView;
  onMapViewChange: (view: MapSubView) => void;
  status: AccessStatus;
  canView: boolean;
  regions: RegionsData | null;
  outline: OutlineData | null;
  stores: Store[] | null;
  storesError: string | null;
  storesLoading: boolean;
  filteredStores: Store[];
  filter: FilterState;
  onFilterChange: (next: FilterState) => void;
  selectedStoreId: string | null;
  onSelectStore: (store: Store) => void;
  onFocusStore: (store: Store) => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  kakaoState: KakaoSdkState;
  focusTarget: FocusTarget | null;
  onRetryStores: () => void;
  spotlight: MapSpotlight | null;
  onClearSpotlight: () => void;
  /** 목록에서 시·도/시·군·구를 눌러 지도로 갈 때 */
  onGoMap: (sido: string | null, sgg: string | null) => void;
  /** 상단 '변동 공지' 바로가기 (집계만 표시 — 잠금 사용자에게 매장명 없음) */
  changesShortcutLabel: string;
  changesLocked: boolean;
  onOpenChanges: () => void;
}

/** 지도 탭 — `지도 / 목록` 세그먼트 전환 + 변동 공지 바로가기 + 지도(KakaoMap)/전국 목록 */
export function MapTabScreen({
  mapView,
  onMapViewChange,
  status,
  canView,
  regions,
  outline,
  stores,
  storesError,
  storesLoading,
  filteredStores,
  filter,
  onFilterChange,
  selectedStoreId,
  onSelectStore,
  onFocusStore,
  onOpenSignup,
  onOpenPlans,
  kakaoState,
  focusTarget,
  onRetryStores,
  spotlight,
  onClearSpotlight,
  onGoMap,
  changesShortcutLabel,
  changesLocked,
  onOpenChanges,
}: MapTabScreenProps) {
  return (
    <div className="map-tab">
      <div className="map-tab-bar">
        <div className="segmented" role="tablist" aria-label="지도 · 목록 전환">
          <button
            type="button"
            role="tab"
            aria-selected={mapView === 'map'}
            className={`segmented-btn${mapView === 'map' ? ' is-active' : ''}`}
            onClick={() => onMapViewChange('map')}
          >
            <MapIcon size={15} />
            지도
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapView === 'list'}
            className={`segmented-btn${mapView === 'list' ? ' is-active' : ''}`}
            onClick={() => onMapViewChange('list')}
          >
            <ListIcon size={15} />
            목록
          </button>
        </div>

        <button
          type="button"
          className={`changes-shortcut${changesLocked ? ' is-locked' : ''}`}
          onClick={onOpenChanges}
          aria-label={`변동 공지 바로가기 · ${changesShortcutLabel}`}
        >
          {changesLocked ? <LockIcon size={13} /> : <BellIcon size={13} />}
          <span>변동 공지</span>
          <span className="changes-shortcut-count">{changesShortcutLabel}</span>
        </button>
      </div>

      {mapView === 'map' ? (
        <MapScreen
          status={status}
          canView={canView}
          regions={regions}
          outline={outline}
          stores={stores}
          storesError={storesError}
          storesLoading={storesLoading}
          filteredStores={filteredStores}
          filter={filter}
          onFilterChange={onFilterChange}
          selectedStoreId={selectedStoreId}
          onSelectStore={onSelectStore}
          onFocusStore={onFocusStore}
          onOpenSignup={onOpenSignup}
          onOpenPlans={onOpenPlans}
          kakaoState={kakaoState}
          focusTarget={focusTarget}
          onRetryStores={onRetryStores}
          spotlight={spotlight}
          onClearSpotlight={onClearSpotlight}
        />
      ) : (
        <div className="map-tab-scroll">
          <RegionsScreen
            regions={regions}
            canView={canView}
            status={status}
            stores={stores}
            onGoMap={onGoMap}
            onSelectStore={onSelectStore}
            onOpenSignup={onOpenSignup}
            onOpenPlans={onOpenPlans}
          />
        </div>
      )}
    </div>
  );
}
