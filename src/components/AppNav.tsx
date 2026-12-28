import type { ReactNode } from 'react';
import type { RegionsData, TabKey } from '../types';
import { formatDataUpdatedAt, formatNumber } from '../lib/format';
import { HeartIcon, ListIcon, MapIcon, TicketIcon } from './Icons';

interface NavItem {
  key: TabKey;
  label: string;
  icon: ReactNode;
}

const ITEMS: NavItem[] = [
  { key: 'map', label: '지도', icon: <MapIcon size={22} /> },
  { key: 'regions', label: '목록', icon: <ListIcon size={22} /> },
  { key: 'favorites', label: '관심매장', icon: <HeartIcon size={22} /> },
  { key: 'plans', label: '이용권', icon: <TicketIcon size={22} /> },
];

interface NavProps {
  tab: TabKey;
  onChange: (tab: TabKey) => void;
  favoritesCount: number;
  regions?: RegionsData | null;
}

export function SideNav({ tab, onChange, favoritesCount, regions }: NavProps) {
  return (
    <aside className="side-nav" aria-label="주요 메뉴">
      <nav className="side-nav-list">
        {ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`side-nav-item${tab === item.key ? ' is-active' : ''}`}
            onClick={() => onChange(item.key)}
            aria-current={tab === item.key ? 'page' : undefined}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
            {item.key === 'favorites' && favoritesCount > 0 ? (
              <span className="nav-badge">{favoritesCount}</span>
            ) : null}
          </button>
        ))}
      </nav>
      <div className="side-nav-foot">
        <strong>전국 {formatNumber(regions?.meta.total ?? 18647)}곳</strong>
        <span>
          {regions ? `${regions.meta.sido_count}개 시·도 · ${regions.meta.sgg_count}개 시·군·구` : '16개 시·도 · 230개 시·군·구'}
        </span>
        <span>공공데이터 {regions ? formatDataUpdatedAt(regions.meta.data_updated_at) : '2026.12.27'} 기준</span>
      </div>
    </aside>
  );
}

export function BottomNav({ tab, onChange, favoritesCount }: NavProps) {
  return (
    <nav className="bottom-nav" aria-label="주요 메뉴">
      {ITEMS.map((item) => (
        <button
          key={item.key}
          type="button"
          className={`bottom-nav-item${tab === item.key ? ' is-active' : ''}`}
          onClick={() => onChange(item.key)}
          aria-current={tab === item.key ? 'page' : undefined}
        >
          <span className="nav-icon">
            {item.icon}
            {item.key === 'favorites' && favoritesCount > 0 ? <span className="nav-badge dot">{favoritesCount}</span> : null}
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
