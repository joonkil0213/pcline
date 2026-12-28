import type { ReactNode } from 'react';
import type { RegionsData, TabKey } from '../types';
import { formatDataUpdatedAt, formatNumber } from '../lib/format';
import { BriefcaseIcon, ChatIcon, MailIcon, MapIcon, StoreIcon, UserIcon } from './Icons';

interface NavItem {
  key: TabKey;
  label: string;
  icon: ReactNode;
}

const ITEMS: NavItem[] = [
  { key: 'map', label: 'PC방지도', icon: <MapIcon size={22} /> },
  { key: 'market', label: '매매', icon: <StoreIcon size={22} /> },
  { key: 'jobs', label: '구인구직', icon: <BriefcaseIcon size={22} /> },
  { key: 'board', label: '게시판', icon: <ChatIcon size={22} /> },
  { key: 'messages', label: '쪽지', icon: <MailIcon size={22} /> },
  { key: 'account', label: '내정보', icon: <UserIcon size={22} /> },
];

type NavBadges = Partial<Record<TabKey, number>>;

interface NavProps {
  tab: TabKey;
  onChange: (tab: TabKey) => void;
  badges?: NavBadges;
  regions?: RegionsData | null;
}

function badgeCount(badges: NavBadges | undefined, key: TabKey): number {
  const n = badges?.[key] ?? 0;
  return n > 0 ? n : 0;
}

export function SideNav({ tab, onChange, badges, regions }: NavProps) {
  return (
    <aside className="side-nav" aria-label="주요 메뉴">
      <nav className="side-nav-list">
        {ITEMS.map((item) => {
          const count = badgeCount(badges, item.key);
          return (
            <button
              key={item.key}
              type="button"
              className={`side-nav-item${tab === item.key ? ' is-active' : ''}`}
              onClick={() => onChange(item.key)}
              aria-current={tab === item.key ? 'page' : undefined}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
              {count > 0 ? <span className="nav-badge">{count > 99 ? '99+' : count}</span> : null}
            </button>
          );
        })}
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

export function BottomNav({ tab, onChange, badges }: NavProps) {
  return (
    <nav className="bottom-nav" aria-label="주요 메뉴">
      {ITEMS.map((item) => {
        const count = badgeCount(badges, item.key);
        return (
          <button
            key={item.key}
            type="button"
            className={`bottom-nav-item${tab === item.key ? ' is-active' : ''}`}
            onClick={() => onChange(item.key)}
            aria-current={tab === item.key ? 'page' : undefined}
          >
            <span className="nav-icon">
              {item.icon}
              {count > 0 ? <span className="nav-badge dot">{count > 99 ? '99+' : count}</span> : null}
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
