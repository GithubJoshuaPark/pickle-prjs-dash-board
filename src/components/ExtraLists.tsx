import { useEffect, useState } from 'react';
import type { LangCode, LearningItem, PickleKeyType, TaskItem } from '../types/dashboard';
import { matchesQuery, type PickFn, type TFn } from './shared';

export interface ExtraListsProps {
  t: TFn;
  lang: LangCode;
  pick: PickFn;
  hasData: boolean;
  learning: LearningItem[];
  tasks: TaskItem[];
  open: boolean;
  onToggle: () => void;
  searchQuery: string;
  onCopyKey: (type: PickleKeyType, id: string, title: string) => void;
}

const EXTRA_PAGE_SIZE = 5;

/**
 * 접이식 "학습 · Task 보기"(#btnToggleExtra + #extraSummaryWrap).
 * 지식 · 학습 내역(분류 필터 + 5건 페이지네이션)과 진행 Task(상태 필터 + 5건 페이지네이션),
 * 각 행의 📋 버튼은 `[PKL:LRN:...]` / `[PKL:TSK:...]` 키를 복사한다.
 */
export function ExtraLists({
  t,
  lang,
  pick,
  hasData,
  learning,
  tasks,
  open,
  onToggle,
  searchQuery,
  onCopyKey,
}: ExtraListsProps) {
  const [learnPage, setLearnPage] = useState(1);
  const [taskPage, setTaskPage] = useState(1);
  const [learnCatFilter, setLearnCatFilter] = useState('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');

  const isSearching = Boolean(searchQuery.trim());
  const active = open || isSearching;

  // 라이브 renderExtraLists(true) — 검색어가 바뀌거나 접힘을 열 때 페이지를 1로 되돌린다.
  useEffect(() => {
    setLearnPage(1);
    setTaskPage(1);
  }, [searchQuery, open]);

  const isKo = lang !== 'en';

  const matchedLearning = active
    ? learning.filter((item) => {
        const catKey = item.categoryKey || 'bible';
        if (learnCatFilter !== 'all' && catKey !== learnCatFilter) return false;
        return matchesQuery(searchQuery, [
          pick(item.title),
          pick(item.detail),
          pick(item.category),
          (item.tags || []).join(' '),
          item.date,
        ]);
      })
    : [];
  const matchedTasks = active
    ? tasks.filter((tk) => {
        if (taskStatusFilter !== 'all' && tk.status !== taskStatusFilter) return false;
        return matchesQuery(searchQuery, [pick(tk.title), tk.status]);
      })
    : [];

  const lTotalPages = Math.max(1, Math.ceil(matchedLearning.length / EXTRA_PAGE_SIZE));
  const tTotalPages = Math.max(1, Math.ceil(matchedTasks.length / EXTRA_PAGE_SIZE));

  // 라이브의 페이지 클램핑(learnPage > lTotalPages → lTotalPages)과 같은 상태 보정
  useEffect(() => {
    if (learnPage > lTotalPages) setLearnPage(lTotalPages);
  }, [learnPage, lTotalPages]);
  useEffect(() => {
    if (taskPage > tTotalPages) setTaskPage(tTotalPages);
  }, [taskPage, tTotalPages]);

  const lSafePage = Math.min(learnPage, lTotalPages);
  const tSafePage = Math.min(taskPage, tTotalPages);
  const lStart = (lSafePage - 1) * EXTRA_PAGE_SIZE;
  const tStart = (tSafePage - 1) * EXTRA_PAGE_SIZE;
  const lSlice = matchedLearning.slice(lStart, lStart + EXTRA_PAGE_SIZE);
  const tSlice = matchedTasks.slice(tStart, tStart + EXTRA_PAGE_SIZE);

  const toggleLabel = open
    ? isKo
      ? '▼ 학습 · Task 접기'
      : '▼ Hide Learning & Tasks'
    : isKo
      ? '▶ 학습 · Task 보기'
      : '▶ Learning & Tasks';
  const toggleCount = hasData ? `${learning.length} · ${tasks.length}` : '';

  const hasAnyExtra = matchedLearning.length > 0 || matchedTasks.length > 0;
  const wrapHidden = isSearching ? !hasAnyExtra : !open;
  const learnHeadHidden = isSearching && matchedLearning.length === 0;
  const learnFilterHidden = isSearching && matchedLearning.length === 0 && learnCatFilter === 'all';
  const taskHeadHidden = isSearching && matchedTasks.length === 0;
  const taskFilterHidden = isSearching && matchedTasks.length === 0 && taskStatusFilter === 'all';
  const learnPagerHidden = matchedLearning.length === 0;
  const taskPagerHidden = matchedTasks.length === 0;

  return (
    <>
      <button
        type="button"
        className={`collapse-btn${isSearching ? ' hidden' : ''}`}
        id="btnToggleExtra"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span id="toggleExtraLabel">{toggleLabel}</span>
        <span id="toggleExtraCount" style={{ color: 'var(--muted)', fontSize: 12 }}>
          {toggleCount}
        </span>
      </button>

      <div id="extraSummaryWrap" className={wrapHidden ? 'hidden' : undefined}>
        <div className={`sec-head${learnHeadHidden ? ' hidden' : ''}`} id="secLearningHead" style={{ marginTop: 12 }}>
          <div className="sec-title" id="secLearningTitle">
            {t('secLearning')}
          </div>
          <div className="sec-sub" id="secLearningCount">
            {active ? matchedLearning.length : ''}
          </div>
        </div>
        <div
          className={`filter-row${learnFilterHidden ? ' hidden' : ''}`}
          id="learningFilterRow"
          style={{ marginBottom: 8 }}
        >
          <button
            type="button"
            className={`chip${learnCatFilter === 'all' ? ' active' : ''}`}
            data-lcat="all"
            id="lFltAll"
            onClick={() => {
              setLearnCatFilter('all');
              setLearnPage(1);
            }}
          >
            {isKo ? '전체' : 'All'}
          </button>
          <button
            type="button"
            className={`chip${learnCatFilter === 'bible' ? ' active' : ''}`}
            data-lcat="bible"
            id="lFltBible"
            onClick={() => {
              setLearnCatFilter('bible');
              setLearnPage(1);
            }}
          >
            {isKo ? '📖 말씀·묵상' : '📖 Bible'}
          </button>
          <button
            type="button"
            className={`chip${learnCatFilter === 'lang' ? ' active' : ''}`}
            data-lcat="lang"
            id="lFltLang"
            onClick={() => {
              setLearnCatFilter('lang');
              setLearnPage(1);
            }}
          >
            {isKo ? '🗣️ 언어·표현' : '🗣️ Language'}
          </button>
        </div>
        <div className="card-list" id="learningList">
          {active && matchedLearning.length === 0 && !isSearching && (
            <div className="empty-msg">
              {isKo ? '해당 분류의 학습 내역이 없어요' : 'No matching learning items'}
            </div>
          )}
          {active &&
            lSlice.map((item) => {
              const titleTxt = pick(item.title);
              return (
                <div className="simple-item" key={item.id}>
                  <div className="row-head">
                    <div className="simple-title">📘 {titleTxt}</div>
                    <button
                      type="button"
                      className="btn-key-mini"
                      aria-label="Copy Key"
                      title="Copy Key"
                      onClick={() => onCopyKey('LRN', item.id, titleTxt)}
                    >
                      📋
                    </button>
                  </div>
                  <div className="simple-desc">{pick(item.detail)}</div>
                </div>
              );
            })}
        </div>
        <div
          className={`pager-row${learnPagerHidden ? ' hidden' : ''}`}
          id="learnPager"
          style={{ marginTop: 8 }}
        >
          <button
            type="button"
            className="pager-btn"
            id="btnLearnPrev"
            disabled={lSafePage <= 1}
            onClick={() => setLearnPage((p) => (p > 1 ? p - 1 : p))}
          >
            {isKo ? '‹ 이전' : '‹ Prev'}
          </button>
          <span className="pager-info" id="learnPageInfo">
            {lSafePage} / {lTotalPages}
          </span>
          <button
            type="button"
            className="pager-btn"
            id="btnLearnNext"
            disabled={lSafePage >= lTotalPages}
            onClick={() => setLearnPage((p) => p + 1)}
          >
            {isKo ? '다음 ›' : 'Next ›'}
          </button>
        </div>

        <div className={`sec-head${taskHeadHidden ? ' hidden' : ''}`} id="secTaskHead" style={{ marginTop: 14 }}>
          <div className="sec-title" id="secTaskTitle">
            {t('secTasks')}
          </div>
          <div className="sec-sub" id="secTaskCount">
            {active ? matchedTasks.length : ''}
          </div>
        </div>
        <div
          className={`filter-row${taskFilterHidden ? ' hidden' : ''}`}
          id="taskFilterRow"
          style={{ marginBottom: 8 }}
        >
          <button
            type="button"
            className={`chip${taskStatusFilter === 'all' ? ' active' : ''}`}
            data-tstat="all"
            id="tFltAll"
            onClick={() => {
              setTaskStatusFilter('all');
              setTaskPage(1);
            }}
          >
            {isKo ? '전체' : 'All'}
          </button>
          <button
            type="button"
            className={`chip${taskStatusFilter === 'in_progress' ? ' active' : ''}`}
            data-tstat="in_progress"
            id="tFltProg"
            onClick={() => {
              setTaskStatusFilter('in_progress');
              setTaskPage(1);
            }}
          >
            {isKo ? '🚀 진행' : '🚀 Active'}
          </button>
          <button
            type="button"
            className={`chip${taskStatusFilter === 'done' ? ' active' : ''}`}
            data-tstat="done"
            id="tFltDone"
            onClick={() => {
              setTaskStatusFilter('done');
              setTaskPage(1);
            }}
          >
            {isKo ? '✅ 완료' : '✅ Done'}
          </button>
        </div>
        <div className="card-list" id="taskList">
          {active && matchedTasks.length === 0 && !isSearching && (
            <div className="empty-msg">{isKo ? '해당 상태의 Task가 없어요' : 'No matching tasks'}</div>
          )}
          {active &&
            tSlice.map((tk) => {
              const tIconKey =
                tk.status === 'done'
                  ? 'taskIconDone'
                  : tk.status === 'in_progress'
                    ? 'taskIconInProgress'
                    : tk.status === 'pending'
                      ? 'taskIconPending'
                      : '';
              const icon = tIconKey ? t(tIconKey) || '•' : '•';
              const titleTxt = pick(tk.title);
              return (
                <div className="simple-item" key={tk.id}>
                  <div className="row-head">
                    <div className="simple-title">
                      {icon} {titleTxt}
                    </div>
                    <button
                      type="button"
                      className="btn-key-mini"
                      aria-label="Copy Key"
                      title="Copy Key"
                      onClick={() => onCopyKey('TSK', tk.id, titleTxt)}
                    >
                      📋
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
        <div
          className={`pager-row${taskPagerHidden ? ' hidden' : ''}`}
          id="taskPager"
          style={{ marginTop: 8 }}
        >
          <button
            type="button"
            className="pager-btn"
            id="btnTaskPrev"
            disabled={tSafePage <= 1}
            onClick={() => setTaskPage((p) => (p > 1 ? p - 1 : p))}
          >
            {isKo ? '‹ 이전' : '‹ Prev'}
          </button>
          <span className="pager-info" id="taskPageInfo">
            {tSafePage} / {tTotalPages}
          </span>
          <button
            type="button"
            className="pager-btn"
            id="btnTaskNext"
            disabled={tSafePage >= tTotalPages}
            onClick={() => setTaskPage((p) => p + 1)}
          >
            {isKo ? '다음 ›' : 'Next ›'}
          </button>
        </div>
      </div>
    </>
  );
}
