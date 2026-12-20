import { Fragment } from 'react';
import type { LangCode, WeeklyLearningRow } from '../types/dashboard';
import type { PickFn, TFn } from './shared';

export interface WeeklyChartProps {
  t: TFn;
  lang: LangCode;
  pick: PickFn;
  rows: WeeklyLearningRow[];
}

/**
 * 주간 학습 통계 바 차트(viz-card #weeklyChartCard).
 * 라이브 renderWeeklyChart 의 SVG(viewBox 0 0 330 104 · 표현 막대 + 묵상 점)를 그대로 옮겼다.
 */
export function WeeklyChart({ t, lang, pick, rows }: WeeklyChartProps) {
  const hasRows = rows.length > 0;
  const totalExpr = rows.reduce((s, r) => s + (r.expr || 0), 0);
  const totalBible = rows.reduce((s, r) => s + (r.bible || 0), 0);
  const metaText = hasRows
    ? lang === 'en'
      ? `${totalExpr} expr · ${totalBible} days`
      : `표현 ${totalExpr}개 · 묵상 ${totalBible}일`
    : '';
  const maxVal = hasRows ? Math.max(10, ...rows.map((r) => r.expr || 0)) : 10;

  const W = 330;
  const H = 104;
  const padX = 16;
  const padTop = 20;
  const padBot = 22;
  const plotH = H - padTop - padBot;
  const step = hasRows ? (W - padX * 2) / rows.length : 1;
  const barW = Math.min(24, step * 0.54);

  return (
    <section className="viz-card" id="weeklyChartCard">
      <div className="viz-head">
        <div className="viz-title" id="weeklyChartTitle">
          {t('weeklyTitle')}
        </div>
        <div className="viz-meta" id="weeklyChartMeta">
          {metaText}
        </div>
      </div>
      <div className="chart-svg-wrap" id="weeklyChartWrap">
        {hasRows && (
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('weeklyTitle')}>
            <defs>
              <linearGradient id="wkBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2cb096" />
                <stop offset="100%" stopColor="#0b8f7a" />
              </linearGradient>
            </defs>
            {rows.map((r, i) => {
              const val = r.expr || 0;
              const bh = val > 0 ? Math.max(6, Math.round((val / maxVal) * plotH)) : 3;
              const cx = padX + step * i + step / 2;
              const bx = cx - barW / 2;
              const by = padTop + plotH - bh;
              const fill = val > 0 ? 'url(#wkBarGrad)' : 'rgba(148,163,184,0.28)';
              return (
                <Fragment key={`${r.date}-${i}`}>
                  {val > 0 && (
                    <text x={cx} y={by - 5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--accent)">
                      {val}
                    </text>
                  )}
                  <rect x={bx.toFixed(1)} y={by.toFixed(1)} width={barW.toFixed(1)} height={bh} rx="5" fill={fill} />
                  <text x={cx} y={H - 10} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--muted)">
                    {pick(r.day)}
                  </text>
                  {r.bible ? <circle cx={cx} cy={H - 4} r="2.2" fill="#f59e0b" /> : null}
                </Fragment>
              );
            })}
          </svg>
        )}
      </div>
    </section>
  );
}
