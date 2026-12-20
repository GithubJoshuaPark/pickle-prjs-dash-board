import type { TFn } from './shared';

export interface HeroKpisProps {
  t: TFn;
  hasData: boolean;
  joinedAt?: string;
  projectsCount: number;
  commitsCount: number;
  joinedDays: number;
}

/**
 * 상단 KPI 알약 바(hero-card) — 여정 일수 · 프로젝트 · 누적 커밋.
 * 라이브 index.html #heroCard · .kpi-pill-bar 구조 그대로.
 */
export function HeroKpis({ t, hasData, projectsCount, commitsCount, joinedDays }: HeroKpisProps) {
  return (
    <section className="hero-card" id="heroCard">
      <div className="kpi-pill-bar">
        <span className="kpi-pill-item">
          <span className="kpi-val" id="kpiDays">
            {hasData ? `D+${joinedDays}` : '-'}
          </span>
          <span className="kpi-label" id="kpiDaysLabel">
            {t('daysLabel')}
          </span>
        </span>
        <span className="kpi-sep">·</span>
        <span className="kpi-pill-item">
          <span className="kpi-val" id="kpiProjects">
            {hasData ? String(projectsCount) : '-'}
          </span>
          <span className="kpi-label" id="kpiProjectsLabel">
            {t('projectsLabel')}
          </span>
        </span>
        <span className="kpi-sep">·</span>
        <span className="kpi-pill-item">
          <span className="kpi-val" id="kpiCommits">
            {hasData ? String(commitsCount) : '-'}
          </span>
          <span className="kpi-label" id="kpiCommitsLabel">
            {t('commitsLabel')}
          </span>
        </span>
      </div>
    </section>
  );
}
