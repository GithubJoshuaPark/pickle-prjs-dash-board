import { useEffect, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import type { DashboardData, LangCode, PickleKeyType } from '../types/dashboard';
import { matchesQuery, type LiveCommit, type PickFn, type TFn } from './shared';

export type TimelineFilter = 'all' | 'project' | 'learning' | 'commit' | 'liked';

export interface TimelineSectionProps {
  t: TFn;
  lang: LangCode;
  pick: PickFn;
  data: DashboardData | null;
  liveCommits: LiveCommit[];
  searchQuery: string;
  likedIds: ReadonlySet<string>;
  onToggleLike: (id: string) => void;
  onCopyKey: (type: PickleKeyType, id: string, title: string) => void;
}

interface MergedTimelineItem {
  id: string;
  keyType: PickleKeyType;
  date: string;
  category: unknown;
  title: string;
  detail: string;
  url: string;
}

const TL_PAGE_SIZE = 10;

/**
 * 시계열 탭(#viewTimeline) — 카테고리 필터 · 실시간 커밋 병합 · 10건 페이지네이션 · 키 복사.
 * 라이브 renderTimeline 과 같은 정렬(날짜 내림차순)·필터·문구를 쓴다.
 */
export function TimelineSection({
  t,
  lang,
  pick,
  data,
  liveCommits,
  searchQuery,
  likedIds,
  onToggleLike,
  onCopyKey,
}: TimelineSectionProps) {
  const [tlFilter, setTlFilter] = useState<TimelineFilter>('all');
  const [tlPage, setTlPage] = useState(1);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  // 라이브 renderTimeline(true) — 검색어·필터가 바뀌면 1페이지로 되돌린다.
  useEffect(() => {
    setTlPage(1);
  }, [searchQuery, tlFilter]);

  const isKo = lang !== 'en';
  const likedCount = likedIds.size;

  const merged: MergedTimelineItem[] = [];
  if (data) {
    (data.timeline || []).forEach((it) => {
      merged.push({
        id: it.id,
        keyType: 'TL',
        date: it.date,
        category: it.category,
        title: pick(it.title),
        detail: pick(it.detail),
        url: it.url || '',
      });
    });
    liveCommits.forEach((c) => {
      merged.push({
        id: `${c.repo}@${(c.sha || '').slice(0, 7)}`,
        keyType: 'CMT',
        date: c.date,
        category: 'commit',
        title: `[${c.repo}] ${c.message}`,
        detail: `${t('liveCommitBadge')} · ${c.sha.slice(0, 7)}`,
        url: c.url,
      });
    });
  }
  merged.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));

  const filtered = data
    ? merged.filter((m) => {
        if (tlFilter === 'liked') {
          if (!likedIds.has(m.id)) return false;
        } else if (tlFilter !== 'all' && m.category !== tlFilter) {
          return false;
        }
        return matchesQuery(searchQuery, [m.title, m.detail, m.date, m.id]);
      })
    : [];

  const totalPages = Math.max(1, Math.ceil(filtered.length / TL_PAGE_SIZE));
  useEffect(() => {
    if (tlPage > totalPages) setTlPage(totalPages);
    if (tlPage < 1) setTlPage(1);
  }, [tlPage, totalPages]);

  const safePage = Math.max(1, Math.min(tlPage, totalPages));
  const startIdx = (safePage - 1) * TL_PAGE_SIZE;
  const toShow = filtered.slice(startIdx, startIdx + TL_PAGE_SIZE);

  const toggleOpen = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleItemClick = (e: MouseEvent<HTMLDivElement>, id: string) => {
    const target = e.target as HTMLElement;
    if (target.closest('a') || target.closest('.btn-key-mini') || target.closest('.btn-like-mini')) return;
    toggleOpen(id);
  };

  const handleItemKeyDown = (e: KeyboardEvent<HTMLDivElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const target = e.target as HTMLElement;
      if (target.closest('a') || target.closest('.btn-key-mini') || target.closest('.btn-like-mini')) return;
      e.preventDefault();
      toggleOpen(id);
    }
  };

  const emptyMessage =
    tlFilter === 'liked' && !searchQuery.trim()
      ? isKo
        ? '아직 좋아요한 시계열 항목이 없어요. 항목의 🤍 버튼을 눌러 보세요!'
        : 'No favorite timeline items yet. Tap 🤍 on any row!'
      : isKo
        ? '일치하는 기록이 없어요'
        : 'No matching timeline items';

  const showPager = Boolean(data) && filtered.length > 0 && totalPages > 1;

  return (
    <>
      <div className="filter-row" id="filterRow">
        {(
          [
            { key: 'all', id: 'fltAll', label: t('fltAll') },
            { key: 'project', id: 'fltProject', label: t('fltProject') },
            { key: 'learning', id: 'fltLearning', label: t('fltLearning') },
            { key: 'commit', id: 'fltCommit', label: t('fltCommit') },
            {
              key: 'liked',
              id: 'fltLiked',
              label: isKo ? `❤️ 좋아요 (${likedCount})` : `❤️ Favorites (${likedCount})`,
            },
          ] as Array<{ key: TimelineFilter; id: string; label: string }>
        ).map((chip) => (
          <button
            key={chip.key}
            type="button"
            className={`chip${tlFilter === chip.key ? ' active' : ''}`}
            data-cat={chip.key}
            id={chip.id}
            onClick={() => {
              setTlFilter(chip.key);
              setTlPage(1);
            }}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="tl-wrap" id="timelineWrap" style={{ marginTop: 12 }}>
        {data && filtered.length === 0 && <div className="empty-msg">{emptyMessage}</div>}
        {toShow.map((item) => {
          const isOpen = Boolean(openIds[item.id]);
          const shortDate = item.date && item.date.length >= 10 ? item.date.slice(5) : item.date;
          const isTlLiked = likedIds.has(item.id);
          return (
            <div
              key={`${item.keyType}:${item.id}`}
              className={`tl-item${isOpen ? ' open' : ''}`}
              tabIndex={0}
              role="button"
              aria-expanded={isOpen}
              onClick={(e) => handleItemClick(e, item.id)}
              onKeyDown={(e) => handleItemKeyDown(e, item.id)}
            >
              <div className="tl-head">
                <div className="tl-head-left">
                  <span className="tl-date">{shortDate}</span>
                  <span className="tl-title">{item.title}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className={`btn-like-mini${isTlLiked ? ' liked' : ''}`}
                    aria-label="좋아요"
                    aria-pressed={isTlLiked}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLike(item.id);
                    }}
                  >
                    {isTlLiked ? '❤️' : '🤍'}
                  </button>
                  <span className="tl-chevron" aria-hidden="true">
                    ›
                  </span>
                </div>
              </div>
              <div className="tl-body">
                <div className="tl-detail">{item.detail}</div>
                <div className="tl-actions">
                  {item.url ? (
                    <a className="tl-link" href={item.url} target="_blank" rel="noopener noreferrer">
                      {t('detailOpen')}
                    </a>
                  ) : (
                    <span></span>
                  )}
                  <button
                    type="button"
                    className="btn-key-mini"
                    aria-label="Copy Key"
                    title="Copy Key"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCopyKey(item.keyType, item.id, item.title);
                    }}
                  >
                    📋
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className={`pager-row${showPager ? '' : ' hidden'}`} id="tlPager">
        <button
          type="button"
          className="pager-btn"
          id="btnTlPrev"
          disabled={safePage <= 1}
          onClick={() => {
            if (safePage > 1) {
              setTlPage(safePage - 1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
        >
          {isKo ? '‹ 이전' : '‹ Prev'}
        </button>
        <span className="pager-info" id="tlPageInfo">
          {showPager
            ? isKo
              ? `${safePage} / ${totalPages} · ${filtered.length}건`
              : `${safePage} / ${totalPages} · ${filtered.length}`
            : '1 / 1'}
        </span>
        <button
          type="button"
          className="pager-btn"
          id="btnTlNext"
          disabled={safePage >= totalPages}
          onClick={() => {
            setTlPage(safePage + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          {isKo ? '다음 ›' : 'Next ›'}
        </button>
      </div>
    </>
  );
}
