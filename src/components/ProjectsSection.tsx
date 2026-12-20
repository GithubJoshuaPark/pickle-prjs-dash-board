import type { LangCode, PickleKeyType, ProjectItem } from '../types/dashboard';
import { localizedList, matchesQuery, type PickFn, type TFn } from './shared';

export interface ProjectsSectionProps {
  t: TFn;
  lang: LangCode;
  pick: PickFn;
  hasData: boolean;
  projects: ProjectItem[];
  searchQuery: string;
  summaryFilter: 'all' | 'liked';
  likedIds: ReadonlySet<string>;
  onToggleLikedFilter: () => void;
  onOpenProject: (project: ProjectItem) => void;
  onCopyKey: (type: PickleKeyType, id: string, title: string) => void;
}

/**
 * 요약 탭 프로젝트 섹션 — 섹션 헤더(좋아요 필터 칩) + 1줄 카드 목록.
 * 카드 클릭 → 상세 시트(DetailSheet), 📋 버튼 → `[PKL:PRJ:...]` 키 복사.
 */
export function ProjectsSection({
  t,
  lang,
  pick,
  hasData,
  projects,
  searchQuery,
  summaryFilter,
  likedIds,
  onToggleLikedFilter,
  onOpenProject,
  onCopyKey,
}: ProjectsSectionProps) {
  const matched = projects.filter((p) => {
    if (summaryFilter === 'liked' && !likedIds.has(p.id)) return false;
    return matchesQuery(searchQuery, [
      pick(p.title),
      pick(p.summary),
      p.updatedAt,
      (p.tags || []).join(' '),
      localizedList(p.highlights, lang).join(' '),
    ]);
  });

  const emptyMessage =
    summaryFilter === 'liked' && !searchQuery.trim()
      ? lang === 'en'
        ? 'No favorite projects yet. Tap 🤍 on a card!'
        : '아직 좋아요한 프로젝트가 없어요. 카드의 🤍 버튼을 눌러 보세요!'
      : lang === 'en'
        ? 'No matching projects'
        : '일치하는 프로젝트가 없어요';

  const lockLabel = t('privateRepoLabel');

  return (
    <>
      <div className="sec-head" style={{ marginTop: 12 }}>
        <div className="sec-title" id="secProjectsTitle">
          {t('secProjects')}
        </div>
        <button
          type="button"
          className={`chip${summaryFilter === 'liked' ? ' active' : ''}`}
          data-sum-flt="liked"
          id="sumFltLiked"
          style={{ padding: '4px 9px', fontSize: 11 }}
          onClick={onToggleLikedFilter}
        >
          ❤️ {likedIds.size}
        </button>
      </div>

      <div className="card-list" id="projectList">
        {hasData && matched.length === 0 && <div className="empty-msg">{emptyMessage}</div>}
        {hasData &&
          matched.map((p) => {
            const isPrivate = p.visibility === 'private';
            const title = pick(p.title);
            return (
              <div
                key={p.id}
                className={`proj-card${isPrivate ? ' is-private' : ''}`}
                onClick={() => onOpenProject(p)}
              >
                <div className="proj-top">
                  <div className="proj-name">
                    <span className={`status-dot${p.status === 'active' ? '' : ' stable'}`}></span>
                    <span>{title}</span>
                    {isPrivate && (
                      <span className="proj-lock" title={lockLabel} aria-label={lockLabel} role="img">
                        🔒
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn-key-mini btn-proj-copy"
                      aria-label="인식표 키 복사"
                      title="인식표 키 복사"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyKey('PRJ', p.id, title);
                      }}
                    >
                      📋
                    </button>
                    <span className="proj-link-hint">›</span>
                  </div>
                </div>
                <div className="proj-summary">{pick(p.summary)}</div>
              </div>
            );
          })}
      </div>
    </>
  );
}
