import type { RefObject } from 'react';
import type { LangCode } from '../types/dashboard';
import type { TFn } from './shared';

export type ActiveTab = 'summary' | 'timeline';

export interface HeaderProps {
  lang: LangCode;
  t: TFn;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  searchOpen: boolean;
  searchQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onToggleSearch: () => void;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onShare: () => void;
  onOpenMore: () => void;
  iconSrc: string;
}

/**
 * 브랜드 헤더(top-bar) · 요약/시계열 탭(tab-bar) · 검색 토글(search-wrap).
 * 라이브 index.html 의 DOM 구조·클래스·id·접근성 속성을 그대로 유지한다.
 */
export function Header({
  lang,
  t,
  activeTab,
  onTabChange,
  searchOpen,
  searchQuery,
  searchInputRef,
  onToggleSearch,
  onSearchChange,
  onClearSearch,
  onShare,
  onOpenMore,
  iconSrc,
}: HeaderProps) {
  const shareLabel = lang === 'en' ? 'Share dashboard' : '대시보드 공유하기';
  const searchPlaceholder = lang === 'en' ? 'Search (title, keyword, date)' : '검색 (제목 · 키워드 · 날짜)';

  return (
    <>
      <header className="top-bar">
        <div className="brand">
          <img className="brand-icon" src={iconSrc} alt="Pickle Dashboard" />
          <div className="brand-title" id="brandTitle">
            Pickle
          </div>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="btn-more"
            id="btnToggleSearch"
            aria-label="검색"
            title="검색"
            onClick={onToggleSearch}
          >
            🔍
          </button>
          <button
            type="button"
            className="btn-share"
            id="shareBtn"
            aria-label={shareLabel}
            title={shareLabel}
            onClick={onShare}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
              <polyline points="16 6 12 2 8 6" />
              <line x1="12" y1="2" x2="12" y2="15" />
            </svg>
          </button>
          <button type="button" className="btn-more" id="btnMore" aria-label="More" onClick={onOpenMore}>
            ···
          </button>
        </div>
      </header>

      <nav className="tab-bar" role="tablist">
        <button
          type="button"
          className={`tab-btn${activeTab === 'summary' ? ' active' : ''}`}
          id="tabSummary"
          role="tab"
          onClick={() => onTabChange('summary')}
        >
          {t('tabSummary')}
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === 'timeline' ? ' active' : ''}`}
          id="tabTimeline"
          role="tab"
          onClick={() => onTabChange('timeline')}
        >
          {t('tabTimeline')}
        </button>
      </nav>

      <div className={`search-wrap${searchOpen ? '' : ' hidden'}`} id="searchWrap" role="search">
        <span className="search-ico" aria-hidden="true">
          🔍
        </span>
        <input
          ref={searchInputRef}
          type="text"
          className="search-input"
          id="searchInput"
          placeholder={searchPlaceholder}
          autoComplete="off"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        <button
          type="button"
          className={`search-clear${searchQuery.length ? '' : ' hidden'}`}
          id="btnClearSearch"
          aria-label="검색 지우기"
          onClick={onClearSearch}
        >
          ✕
        </button>
      </div>
    </>
  );
}
