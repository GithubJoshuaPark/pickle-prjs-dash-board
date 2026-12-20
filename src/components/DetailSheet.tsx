import { Fragment, useEffect, useRef, useState } from 'react';
import type { LangCode, PickleKeyType, ProjectItem } from '../types/dashboard';
import { animatePop, localizedList, type PickFn, type TFn } from './shared';

export interface DetailSheetProps {
  t: TFn;
  lang: LangCode;
  pick: PickFn;
  project: ProjectItem | null;
  githubUser: string;
  liked: boolean;
  onClose: () => void;
  onToggleLike: () => void;
  onCopyKey: (type: PickleKeyType, id: string, title: string) => void;
}

/**
 * 프로젝트 상세 바텀시트(#detailOverlay).
 * 요약 · 목표 진척 바 · 커밋 추이 SVG · 핵심 구현(상위 3 + 더보기) · 다음 고도화 포인트 ·
 * 공개 페이지/Git 링크 · 좋아요 · `[PKL:PRJ:...]` 키 복사.
 * 라이브 openProjectDetail · renderProjectViz · renderDetailHighlights 의 DOM 을 그대로 유지한다.
 */
export function DetailSheet({
  t,
  lang,
  pick,
  project,
  githubUser,
  liked,
  onClose,
  onToggleLike,
  onCopyKey,
}: DetailSheetProps) {
  const [highExpanded, setHighExpanded] = useState(false);
  const [goalWidth, setGoalWidth] = useState('0%');
  const sheetRef = useRef<HTMLDivElement>(null);

  const open = project !== null;
  const gp = project?.goalProgress ?? null;
  const series = project?.commitSeries ?? [];
  const pct = gp && gp.target ? Math.min(100, Math.round((gp.current / gp.target) * 100)) : 0;

  // 시트가 열릴 때마다 핵심 구현 접힘 초기화 + 시트 팝 모션
  useEffect(() => {
    if (!project) return;
    setHighExpanded(false);
    const raf = requestAnimationFrame(() => animatePop(sheetRef.current));
    return () => cancelAnimationFrame(raf);
  }, [project]);

  // 목표 진척 바: 0% → pct% (라이브 requestAnimationFrame 과 같은 진입 애니메이션)
  useEffect(() => {
    if (!project || !gp) return;
    setGoalWidth('0%');
    const raf = requestAnimationFrame(() => setGoalWidth(`${pct}%`));
    return () => cancelAnimationFrame(raf);
  }, [project, gp, pct]);

  const highlights = localizedList(project?.highlights, lang);
  const nextUpgrades = localizedList(project?.nextUpgrades, lang);
  const showCount = highExpanded ? highlights.length : Math.min(3, highlights.length);
  const showMoreBtn = !highExpanded && highlights.length > 3;
  const remHighlights = highlights.length - 3;

  const vizVisible = !project ? true : Boolean(gp || series.length);
  const goalVisible = Boolean(gp);

  const isPrivateRepo = project?.visibility === 'private';
  const showGit = Boolean(project && !isPrivateRepo && project.repo);
  const gitHref = showGit && project ? `https://github.com/${githubUser}/${project.repo}` : undefined;
  const gitLabel = lang === 'en' ? 'Open GitHub repository' : 'GitHub 저장소 열기';

  const maxC = series.length ? Math.max(4, ...series.map((s) => s.count || 0)) : 4;
  const W = 320;
  const H = 86;
  const padX = 14;
  const padTop = 16;
  const padBot = 18;
  const plotH = H - padTop - padBot;
  const step = series.length ? (W - padX * 2) / series.length : 1;
  const barW = Math.min(22, step * 0.52);

  return (
    <div
      className={`overlay${open ? ' open' : ''}`}
      id="detailOverlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" ref={sheetRef}>
        <div className="sheet-head">
          <div className="sheet-title" id="detailTitle">
            {project ? pick(project.title) : ''}
          </div>
          <button type="button" className="btn-close" id="btnDetailClose" onClick={onClose}>
            ✕
          </button>
        </div>

        <div id="detailSummary" style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.5 }}>
          {project ? pick(project.summary) : ''}
        </div>

        <div className={`sheet-sec${vizVisible ? '' : ' hidden'}`} id="detailVizSec">
          <div className="sheet-label" id="detailVizLabel">
            {t('detailViz')}
          </div>
          <div className={`goal-box${goalVisible ? '' : ' hidden'}`} id="detailGoalBox">
            <div className="goal-top">
              <span id="detailGoalName">{gp ? pick(gp.label) : ''}</span>
              <span className="goal-pct" id="detailGoalStat">
                {gp ? `${gp.current}/${gp.target}${lang === 'en' ? ' ' : ''}${pick(gp.unit)} (${pct}%)` : ''}
              </span>
            </div>
            <div className="goal-track">
              <div
                className="goal-fill"
                id="detailGoalFill"
                style={{ width: goalVisible ? goalWidth : '0%' }}
              ></div>
            </div>
          </div>
          <div className="chart-svg-wrap" id="detailCommitChart">
            {series.length > 0 && (
              <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Commit trend">
                {series.map((s, i) => {
                  const c = s.count || 0;
                  const bh = c > 0 ? Math.max(5, Math.round((c / maxC) * plotH)) : 3;
                  const cx = padX + step * i + step / 2;
                  const bx = cx - barW / 2;
                  const by = padTop + plotH - bh;
                  const fill = c > 0 ? '#0b8f7a' : 'rgba(148,163,184,0.28)';
                  return (
                    <Fragment key={`${s.date}-${i}`}>
                      {c > 0 && (
                        <text
                          x={cx}
                          y={by - 4}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="var(--accent)"
                        >
                          {c}
                        </text>
                      )}
                      <rect
                        x={bx.toFixed(1)}
                        y={by.toFixed(1)}
                        width={barW.toFixed(1)}
                        height={bh}
                        rx="4"
                        fill={fill}
                      />
                      <text
                        x={cx}
                        y={H - 4}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="600"
                        fill="var(--muted)"
                      >
                        {s.date.slice(3)}
                      </text>
                    </Fragment>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        <div className="sheet-sec">
          <div className="sheet-label" id="detailHighLabel">
            {t('detailHigh')}
          </div>
          <ul className="sheet-ul" id="detailHighList">
            {highlights.slice(0, showCount).map((x, i) => (
              <li key={`${i}-${x}`}>{x}</li>
            ))}
          </ul>
          <button
            type="button"
            className={`btn-subtle-more${showMoreBtn ? '' : ' hidden'}`}
            id="btnMoreHighlights"
            onClick={() => setHighExpanded(true)}
          >
            {showMoreBtn
              ? lang === 'en'
                ? `+ Show ${remHighlights} more`
                : `+ ${remHighlights}개 더 보기`
              : ''}
          </button>
        </div>

        <div className="sheet-sec">
          <div className="sheet-label" id="detailNextLabel">
            {t('detailNext')}
          </div>
          <ul className="sheet-ul" id="detailNextList">
            {nextUpgrades.map((x, i) => (
              <li key={`${i}-${x}`}>{x}</li>
            ))}
          </ul>
        </div>

        <div className="detail-footer">
          <a
            className="btn-primary"
            id="detailOpenBtn"
            href={project?.liveUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            style={{ marginTop: 0, flex: 1 }}
          >
            {t('detailOpen')}
          </a>
          <a
            className={`btn-key-pill detail-git-link${showGit ? '' : ' hidden'}`}
            id="detailGitLink"
            href={gitHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={gitLabel}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.34.96.1-.75.4-1.25.72-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.1-.12-.29-.51-1.47.11-3.06 0 0 .96-.31 3.16 1.18a11 11 0 0 1 2.88-.39c.98 0 1.96.13 2.88.39 2.2-1.49 3.16-1.18 3.16-1.18.62 1.59.23 2.77.11 3.06.73.81 1.18 1.84 1.18 3.1 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
            </svg>
            Git
          </a>
          <button
            type="button"
            className="btn-key-pill"
            id="detailLikeBtn"
            style={{
              minWidth: 44,
              padding: '11px 12px',
              ...(liked
                ? { borderColor: 'rgba(239, 68, 68, 0.4)', background: 'rgba(239, 68, 68, 0.12)' }
                : {}),
            }}
            aria-label="좋아요"
            onClick={onToggleLike}
          >
            {liked ? '❤️' : '🤍'}
          </button>
          <button
            type="button"
            className="btn-key-pill"
            id="detailCopyKeyBtn"
            aria-label={t('detailCopyKey')}
            title={t('detailCopyKey')}
            onClick={() => {
              if (!project) return;
              onCopyKey('PRJ', project.id, pick(project.title));
            }}
          >
            {t('detailCopyKey')}
          </button>
        </div>
      </div>
    </div>
  );
}
