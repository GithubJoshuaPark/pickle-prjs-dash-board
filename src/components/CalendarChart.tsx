import type { CalendarEvent, LangCode, WeeklyLearningRow } from '../types/dashboard';
import { WeeklyChart } from './WeeklyChart';
import type { PickFn, TFn } from './shared';

export interface CalendarChartProps {
  t: TFn;
  lang: LangCode;
  pick: PickFn;
  hasData: boolean;
  open: boolean;
  onToggle: () => void;
  events: CalendarEvent[];
  calendarSyncedAt?: string;
  weeklyLearning: WeeklyLearningRow[];
}

/**
 * 접이식 "일정 · 주간 통계" 묶음 — collapse 버튼(#btnToggleInsights) + #insightsWrap.
 * 안에는 Apple 캘린더 일정 카드(#calCard)와 주간 학습 통계(WeeklyChart #weeklyChartCard)가 들어간다.
 * 라이브 index.html 과 같이 접힌 상태에서는 카드 내용을 비워 두고, 펼칠 때만 그린다.
 */
export function CalendarChart({
  t,
  lang,
  pick,
  hasData,
  open,
  onToggle,
  events,
  calendarSyncedAt,
  weeklyLearning,
}: CalendarChartProps) {
  const isKo = lang !== 'en';
  const toggleLabel = open
    ? isKo
      ? '▼ 일정 · 주간 통계 접기'
      : '▼ Hide Calendar & Stats'
    : isKo
      ? '▶ 일정 · 주간 통계 보기'
      : '▶ Calendar & Weekly Stats';
  const metaText = hasData
    ? isKo
      ? `${events.length}건 · ${weeklyLearning.length}일`
      : `${events.length} · ${weeklyLearning.length}d`
    : '';

  const synced =
    hasData && calendarSyncedAt ? calendarSyncedAt.slice(5, 16).replace('T', ' ') : '';
  const syncMeta = open && synced ? (lang === 'en' ? `Synced ${synced}` : `동기화 ${synced}`) : '';

  return (
    <>
      <button
        type="button"
        className="collapse-btn"
        id="btnToggleInsights"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span id="toggleInsightsLabel">{toggleLabel}</span>
        <span id="toggleInsightsMeta" style={{ color: 'var(--muted)', fontSize: 12 }}>
          {metaText}
        </span>
      </button>

      <div id="insightsWrap" className={open ? undefined : 'hidden'}>
        <section className="viz-card" id="calCard">
          <div className="viz-head">
            <div className="viz-title" id="calCardTitle">
              {t('calTitle')}
            </div>
            <div className="viz-meta" id="calSyncMeta">
              {syncMeta}
            </div>
          </div>
          <div className="cal-list" id="calEventList">
            {open && hasData && events.length === 0 && (
              <div className="cal-empty">
                {lang === 'en'
                  ? 'No upcoming Apple Calendar events.'
                  : '다가오는 Apple 캘린더 일정이 없어요.'}
              </div>
            )}
            {open &&
              hasData &&
              events.map((ev) => {
                const md = (ev.date || '').slice(5).replace('-', '/');
                const tm = ev.time
                  ? pick(ev.time)
                  : ev.allDay
                    ? lang === 'en'
                      ? 'All Day'
                      : '종일'
                    : '';
                return (
                  <div className="cal-row" key={ev.id}>
                    <div className="cal-left">
                      <span className="cal-date-pill">{md}</span>
                      <span className="cal-title">{pick(ev.title)}</span>
                    </div>
                    <span className="cal-time">{tm}</span>
                  </div>
                );
              })}
          </div>
        </section>

        {open && hasData ? (
          <WeeklyChart t={t} lang={lang} pick={pick} rows={weeklyLearning} />
        ) : (
          <section className="viz-card" id="weeklyChartCard">
            <div className="viz-head">
              <div className="viz-title" id="weeklyChartTitle">
                {t('weeklyTitle')}
              </div>
              <div className="viz-meta" id="weeklyChartMeta"></div>
            </div>
            <div className="chart-svg-wrap" id="weeklyChartWrap"></div>
          </section>
        )}
      </div>
    </>
  );
}
