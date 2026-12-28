import { useMemo, useState } from 'react';
import type { AccessStatus, ChangeFilter, ChangesData, ChangesSummary, StoreChange } from '../types';
import { CHANGE_TYPE_LABEL } from '../lib/constants';
import { extractSigungu, shortSido } from '../lib/changes';
import { formatNumber } from '../lib/format';
import { AlertIcon, LockIcon, PinIcon, RefreshIcon } from './Icons';

interface PermitsPanelProps {
  status: AccessStatus;
  canView: boolean;
  changes: ChangesData | null;
  changesSummary: ChangesSummary | null;
  changesError: string | null;
  onRetryChanges: () => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  onShowChangeOnMap: (item: StoreChange) => void;
  /** 지금 보이는 신규 인허가(좌표 있는 곳)를 최단 코스로 정렬해 지도에 연다 */
  onStartRoute?: (items: StoreChange[]) => void;
  routePending?: boolean;
}

const CHANGE_FILTERS: Array<{ key: ChangeFilter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'new', label: '신규 허가' },
  { key: 'renamed', label: '상호 변경' },
  { key: 'closed', label: '폐업' },
];

function changeTitle(item: StoreChange): string {
  if (item.type === 'renamed' && item.old_name && item.new_name) return `${item.old_name} → ${item.new_name}`;
  return item.name;
}

/** PC방지도 > 신규 인허가 — 변동 공지(신규 인허가 · 상호 변경 · 폐업) 패널 */
export function PermitsPanel({
  status,
  canView,
  changes,
  changesSummary,
  changesError,
  onRetryChanges,
  onOpenSignup,
  onOpenPlans,
  onShowChangeOnMap,
  onStartRoute,
  routePending = false,
}: PermitsPanelProps) {
  const [changeFilter, setChangeFilter] = useState<ChangeFilter>('all');
  const [changeSido, setChangeSido] = useState('');
  const [changeSigungu, setChangeSigungu] = useState('');

  // 전체 공개 집계 (요약 파일에는 매장명·주소가 없다)
  const publicCounts = changesSummary?.counts ?? (canView ? changes?.counts : null) ?? null;
  const newCountText = publicCounts ? formatNumber(publicCounts.new) : '…';
  const renamedCountText = publicCounts ? formatNumber(publicCounts.renamed) : '…';
  const closedCountText = publicCounts ? formatNumber(publicCounts.closed) : '…';

  const allChanges = useMemo(() => changes?.items ?? [], [changes]);
  const regionActive = Boolean(changeSido);

  // 시·도 옵션 — 변동 공지에 실제로 있는 시·도만, 건수 많은 순
  const sidoOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of allChanges) {
      if (it.sido) counts.set(it.sido, (counts.get(it.sido) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  }, [allChanges]);

  // 시·군·구 옵션 — 선택한 시·도의 항목에서 주소로 추출
  const sigunguOptions = useMemo(() => {
    if (!changeSido) return [];
    const counts = new Map<string, number>();
    for (const it of allChanges) {
      if (it.sido !== changeSido) continue;
      const g = extractSigungu(it);
      if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  }, [allChanges, changeSido]);

  // 지역(시·도/시·군·구)만 적용한 목록 — 칩 건수는 이 범위 안에서 다시 센다
  const regionScoped = useMemo(() => {
    if (!changeSido) return allChanges;
    return allChanges.filter(
      (it) => it.sido === changeSido && (!changeSigungu || extractSigungu(it) === changeSigungu),
    );
  }, [allChanges, changeSido, changeSigungu]);

  const regionCounts = useMemo(() => {
    const c = { new: 0, renamed: 0, closed: 0 };
    for (const it of regionScoped) c[it.type] += 1;
    return c;
  }, [regionScoped]);

  const visibleChanges = regionScoped.filter((it) => changeFilter === 'all' || it.type === changeFilter);

  const routeCoordCount = useMemo(
    () => visibleChanges.filter((it) => it.lat !== null && it.lng !== null).length,
    [visibleChanges],
  );

  const resetRegion = () => {
    setChangeSido('');
    setChangeSigungu('');
  };

  return (
    <div className="permits-panel-wrap">
      <section className="changes-panel" aria-label="변동 공지">
        <div className="changes-head">
          <div>
            <p className="eyebrow">신규 인허가 · 상호 변경 · 폐업</p>
            <h2>변동 공지</h2>
          </div>
          {canView ? (
            <span className="changes-count-badge">
              신규 {formatNumber(changes?.counts.new ?? 0)} · 상호변경 {formatNumber(changes?.counts.renamed ?? 0)} · 폐업{' '}
              {formatNumber(changes?.counts.closed ?? 0)}
            </span>
          ) : (
            <span className="changes-lock-badge">
              <LockIcon size={12} /> 구독자 전용
            </span>
          )}
        </div>

        {!canView ? (
          <div className="changes-locked">
            <p className="changes-locked-text">
              구독 회원 전용 · 신규 {newCountText} / 상호변경 {renamedCountText} / 폐업 {closedCountText}
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={status === 'trial_expired' ? onOpenPlans : onOpenSignup}
            >
              {status === 'trial_expired' ? '이용권 보기' : '30분 무료 체험'}
            </button>
          </div>
        ) : (
          <>
            {changesError ? (
              <div className="changes-error" role="alert">
                <AlertIcon size={18} />
                <span>{changesError}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onRetryChanges}>
                  <RefreshIcon size={14} />
                  다시 시도
                </button>
              </div>
            ) : null}

            {!changes && !changesError ? (
              <div className="changes-loading" role="status">
                <span className="spinner small" aria-hidden="true" /> 변동 공지 불러오는 중…
              </div>
            ) : null}

            {changes ? (
              <>
                <p className="changes-meta">
                  {changes.meta.latest_license_date ? `최신 인허가 ${changes.meta.latest_license_date}` : null}
                  {changes.meta.window ? ` · ${changes.meta.window}` : ''} · 항목을 누르면 지도에서 위치를 바로 열어요
                </p>
                <div className="chip-row" role="group" aria-label="변동 공지 필터">
                  {CHANGE_FILTERS.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`chip${changeFilter === f.key ? ' is-active' : ''}`}
                      onClick={() => setChangeFilter(f.key)}
                      aria-pressed={changeFilter === f.key}
                    >
                      {f.label}
                      {f.key !== 'all' ? (
                        <span className="chip-count">
                          {formatNumber(regionActive ? regionCounts[f.key] : changes.counts[f.key])}
                        </span>
                      ) : (
                        <span className="chip-count">
                          {formatNumber(regionActive ? regionScoped.length : changes.items.length)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="changes-region-row" role="group" aria-label="변동 공지 지역 필터">
                  <select
                    className="select changes-region-select"
                    value={changeSido}
                    onChange={(e) => {
                      setChangeSido(e.target.value);
                      setChangeSigungu('');
                    }}
                    aria-label="변동 공지 시·도 선택"
                  >
                    <option value="">전국</option>
                    {sidoOptions.map(([name, count]) => (
                      <option key={name} value={name}>
                        {name} ({formatNumber(count)})
                      </option>
                    ))}
                  </select>

                  <select
                    className="select changes-region-select"
                    value={changeSigungu}
                    disabled={!changeSido}
                    onChange={(e) => setChangeSigungu(e.target.value)}
                    aria-label="변동 공지 시·군·구 선택"
                  >
                    <option value="">시·군·구 전체</option>
                    {sigunguOptions.map(([name, count]) => (
                      <option key={name} value={name}>
                        {name} ({formatNumber(count)})
                      </option>
                    ))}
                  </select>

                  {regionActive ? (
                    <button type="button" className="changes-region-reset" onClick={resetRegion}>
                      초기화
                    </button>
                  ) : null}

                  {onStartRoute && routeCoordCount >= 2 ? (
                    <button
                      type="button"
                      className="route-sort-btn changes-route-btn"
                      onClick={() => onStartRoute(visibleChanges)}
                      disabled={routePending}
                      title="지금 보이는 신규 인허가를 최단 코스로 정렬해 지도에 표시"
                    >
                      {routePending ? '위치 확인 중…' : '최단 코스 정렬'}
                    </button>
                  ) : null}
                </div>

                {regionActive ? (
                  <p className="changes-result" aria-live="polite">
                    <strong>
                      {shortSido(changeSido)}
                      {changeSigungu ? ` · ${changeSigungu}` : ''}
                    </strong>{' '}
                    · {formatNumber(visibleChanges.length)}건
                  </p>
                ) : null}

                {visibleChanges.length === 0 ? (
                  regionActive ? (
                    <div className="changes-empty changes-empty-region">
                      <p>선택한 지역에 변동 공지 내역이 없습니다.</p>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={resetRegion}>
                        지역 초기화
                      </button>
                    </div>
                  ) : (
                    <p className="changes-empty">해당하는 변동 공지가 없어요. 다음 데이터 갱신 때 자동으로 반영됩니다.</p>
                  )
                ) : (
                  <div className="change-list">
                    {visibleChanges.map((item) => {
                      const hasCoords = item.lat !== null && item.lng !== null;
                      return (
                        <button
                          key={`${item.type}-${item.id}`}
                          type="button"
                          className="change-item"
                          onClick={() => onShowChangeOnMap(item)}
                          aria-label={`${CHANGE_TYPE_LABEL[item.type]} ${changeTitle(item)} 지도에서 보기`}
                        >
                          <span className={`change-badge change-${item.type}`}>{CHANGE_TYPE_LABEL[item.type]}</span>
                          <span className="change-main">
                            <strong>{changeTitle(item)}</strong>
                            <small>
                              {item.sido}
                              {item.address_road ? ` · ${item.address_road}` : ''}
                            </small>
                          </span>
                          <span className="change-side">
                            <span className="change-date">{item.license_date ?? item.changed_date ?? ''}</span>
                            {hasCoords ? (
                              <span className="change-map">
                                <PinIcon size={11} /> 지도
                              </span>
                            ) : (
                              <span className="change-nomap">좌표 없음</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
