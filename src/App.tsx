import { useMemo } from 'react';
import { formatPickleKey, useAuth, useDashboardData, useKeyCopy, useRtdbI18n, useTheme } from './hooks';
import type { LocalizedText, PickleKeyType } from './types/dashboard';

const STEPS: ReadonlyArray<{ id: number; label: LocalizedText; state: 'done' | 'now' | 'next' }> = [
  { id: 1, label: { ko: 'Vite + React + TS 골격 & CI', en: 'Vite + React + TS skeleton & CI' }, state: 'done' },
  { id: 2, label: { ko: '타입 · CSS · 핵심 훅 5종', en: 'Types · CSS · 5 core hooks' }, state: 'now' },
  { id: 3, label: { ko: 'UI 컴포넌트 분할 이관', en: 'Split & port UI components' }, state: 'next' },
  { id: 4, label: { ko: '스크립트 · PWA · 문서', en: 'Scripts · PWA · docs' }, state: 'next' },
  { id: 5, label: { ko: 'index.html 전환 & 라이브 배포', en: 'Switch index.html & go live' }, state: 'next' },
];

/** Step 2 미리보기 전용 라벨 (라이브 UI 문구가 아니라 Vite 엔트리 확인용) */
const PREVIEW = {
  data: { ko: '📊 데이터 연결', en: '📊 Data connection' },
  langTheme: { ko: '🌐 언어 · 🎨 테마', en: '🌐 Language · 🎨 Theme' },
  auth: { ko: '🔐 Auth 연결', en: '🔐 Auth connection' },
  keys: { ko: '📋 식별자 키 복사', en: '📋 Pickle key copy' },
  steps: { ko: '🚀 전환 단계', en: '🚀 Migration steps' },
  toLight: { ko: '☀️ 라이트 모드로 전환', en: '☀️ Switch to Light' },
  toDark: { ko: '🌙 다크 모드로 전환', en: '🌙 Switch to Dark' },
  refreshBusy: { ko: '동기화 중…', en: 'Syncing…' },
  copy: { ko: '복사', en: 'Copy' },
  copied: { ko: '복사됨', en: 'Copied' },
  copyFailed: { ko: '복사하지 못했어요', en: 'Copy failed' },
  loading: { ko: '캐시 → Firestore → data/dashboard.json 확인 중…', en: 'Checking cache → Firestore → data/dashboard.json…' },
  empty: { ko: '데이터 없음', en: 'No data' },
  signedOut: { ko: '로그인 안 됨', en: 'Signed out' },
} satisfies Record<string, LocalizedText>;

interface SampleKey {
  type: PickleKeyType;
  id: string;
  title: string;
}

export default function App() {
  const i18n = useRtdbI18n();
  const { lang, t, pick } = i18n;
  const theme = useTheme();
  const dashboard = useDashboardData();
  const auth = useAuth();
  const keyCopy = useKeyCopy();

  const data = dashboard.data;
  const meta = dashboard.meta;

  const sampleKeys = useMemo<SampleKey[]>(() => {
    const rows: SampleKey[] = [];
    if (!data) return rows;
    const project = data.projects[0];
    if (project) rows.push({ type: 'PRJ', id: project.id, title: pick(project.title) });
    const learning = data.learning[0];
    if (learning) rows.push({ type: 'LRN', id: learning.id, title: pick(learning.title) });
    const task = data.tasks[0];
    if (task) rows.push({ type: 'TSK', id: task.id, title: pick(task.title) });
    const timeline = data.timeline[0];
    if (timeline) rows.push({ type: 'TL', id: timeline.id, title: pick(timeline.title) });
    return rows;
  }, [data, pick]);

  const authActions = [
    ['signInWithGoogle', auth.signInWithGoogle],
    ['signInWithEmail', auth.signInWithEmail],
    ['signUpWithEmail', auth.signUpWithEmail],
    ['resendVerification', auth.resendVerification],
    ['sendPasswordReset', auth.sendPasswordReset],
    ['signOut', auth.signOut],
  ] as const;

  const countItems = [
    { key: 'projects', label: t('projectsLabel'), value: dashboard.counts.projects },
    { key: 'learning', label: t('fltLearning'), value: dashboard.counts.learning },
    { key: 'tasks', label: t('secTasks'), value: dashboard.counts.tasks },
    { key: 'timeline', label: t('tabTimeline'), value: dashboard.counts.timeline },
  ];

  return (
    <div className="app-shell step2">
      <header className="step2-head">
        <p className="step2-eyebrow">Step 2 · TypeScript · CSS · Hooks</p>
        <h1 className="step2-title">Pickle Projects Dashboard</h1>
        <p className="step2-lead">
          {t('eyebrow')} — 5종 핵심 훅을 라이브 구조 그대로 이관하고 연결 상태만 미리 봅니다. 라이브{' '}
          <code>index.html</code>은 그대로입니다.
        </p>
      </header>

      <section className="viz-card step2-card" aria-label={pick(PREVIEW.data)}>
        <div className="viz-head">
          <div className="viz-title">{pick(PREVIEW.data)}</div>
          <div className="viz-meta">source: {dashboard.source ?? '—'}</div>
        </div>
        {dashboard.loading && <p className="step2-line">{pick(PREVIEW.loading)}</p>}
        {!dashboard.loading && !data && (
          <p className="step2-line">
            {pick(PREVIEW.empty)}
            {dashboard.error ? ` · ${dashboard.error}` : ''}
          </p>
        )}
        {data && meta && (
          <>
            <ul className="step2-kpis">
              {countItems.map((item) => (
                <li key={item.key}>
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
            <p className="step2-line">
              <strong>{meta.owner}</strong> · {meta.updatedAt} · {pick(meta.mission)}
            </p>
          </>
        )}
        <button
          type="button"
          className="btn-primary step2-btn"
          onClick={() => void dashboard.refresh()}
          disabled={dashboard.refreshing}
        >
          {dashboard.refreshing ? pick(PREVIEW.refreshBusy) : t('syncBtn')}
        </button>
      </section>

      <section className="viz-card step2-card" aria-label={pick(PREVIEW.langTheme)}>
        <div className="viz-head">
          <div className="viz-title">{pick(PREVIEW.langTheme)}</div>
          <div className="viz-meta">
            i18n v{i18n.version} · {i18n.source}
          </div>
        </div>
        <div className="step2-rows">
          <div className="step2-row">
            <div className="step2-row-info">
              <span className="step2-row-label">Language (useRtdbI18n)</span>
              <span className="step2-row-value">
                {lang === 'en' ? 'English' : '한국어'} · {t('eyebrow')}
              </span>
            </div>
            <button
              type="button"
              className="chip active step2-toggle"
              aria-pressed={lang === 'en'}
              onClick={() => i18n.toggleLang()}
            >
              {lang === 'ko' ? '한 → En' : 'En → 한'}
            </button>
          </div>
          <div className="step2-row">
            <div className="step2-row-info">
              <span className="step2-row-label">Theme (useTheme)</span>
              <span className="step2-row-value">data-theme = {theme.theme}</span>
            </div>
            <button
              type="button"
              className="chip active step2-toggle"
              aria-pressed={theme.isDark}
              onClick={theme.toggleTheme}
            >
              {pick(theme.isDark ? PREVIEW.toLight : PREVIEW.toDark)}
            </button>
          </div>
        </div>
      </section>

      <section className="viz-card step2-card" aria-label={pick(PREVIEW.auth)}>
        <div className="viz-head">
          <div className="viz-title">{pick(PREVIEW.auth)}</div>
          <div className="viz-meta">{auth.ready ? 'ready' : auth.status}</div>
        </div>
        <div className="step2-rows">
          <p className="step2-line">
            DashFirebaseAuth: <strong>{auth.apiAvailable ? 'available' : 'unavailable'}</strong> · status{' '}
            <strong>{auth.status}</strong>
          </p>
          <p className="step2-line">
            user:{' '}
            <strong>
              {auth.user ? `${auth.user.email}${auth.isAdmin ? ' · admin' : ''}` : pick(PREVIEW.signedOut)}
            </strong>
          </p>
          <p className="step2-line">
            user_profile/{auth.user?.uid ?? '{uid}'}:{' '}
            <strong>
              {auth.profile
                ? `${auth.profile.source} · ${auth.profile.email} · ${auth.profile.roles.join(', ')}`
                : '—'}
            </strong>
          </p>
          <p className="step2-line">
            profileStatus: <strong>{auth.profileStatus}</strong>
          </p>
        </div>
        {auth.authError && (
          <p className="auth-msg" role="alert">
            {t(auth.authError.messageKey)} <span className="step2-code">({auth.authError.code})</span>
          </p>
        )}
        <div className="step2-auth-actions">
          {authActions.map(([name, fn]) => (
            <span key={name} className={`step2-auth-chip${typeof fn === 'function' ? ' is-on' : ''}`}>
              {name}
            </span>
          ))}
        </div>
        {auth.isSignedIn && (
          <button type="button" className="btn-key-pill step2-btn" onClick={() => void auth.signOut()}>
            {t('acctLogout')}
          </button>
        )}
      </section>

      <section className="viz-card step2-card" aria-label={pick(PREVIEW.keys)}>
        <div className="viz-head">
          <div className="viz-title">{pick(PREVIEW.keys)}</div>
          <div className="viz-meta">useKeyCopy</div>
        </div>
        {sampleKeys.length === 0 ? (
          <p className="step2-line">{pick(PREVIEW.empty)}</p>
        ) : (
          <div className="step2-keys">
            {sampleKeys.map((row) => {
              const fullKey = formatPickleKey(row.type, row.id, row.title);
              const copied = keyCopy.copiedKey === fullKey;
              return (
                <button
                  key={fullKey}
                  type="button"
                  className={`step2-key${copied ? ' is-copied' : ''}`}
                  onClick={() => void keyCopy.copyKey(row.type, row.id, row.title)}
                >
                  <span className="step2-key-text">
                    <span className="step2-key-id">
                      [PKL:{row.type}:{row.id}]
                    </span>
                    <span className="step2-key-title">{row.title}</span>
                  </span>
                  <span className="step2-key-action">{copied ? pick(PREVIEW.copied) : pick(PREVIEW.copy)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="viz-card step2-card" aria-label={pick(PREVIEW.steps)}>
        <div className="viz-head">
          <div className="viz-title">{pick(PREVIEW.steps)}</div>
          <div className="viz-meta">Step 2 / 5</div>
        </div>
        <ol className="step2-steps">
          {STEPS.map((step) => (
            <li key={step.id} data-state={step.state}>
              <span className="step2-step-id">Step {step.id}</span>
              <span>{pick(step.label)}</span>
            </li>
          ))}
        </ol>
      </section>

      <footer className="step2-footer">
        <span>
          base: <code>{import.meta.env.BASE_URL}</code>
        </span>
        <span>
          entry: <code>index.vite.html</code>
        </span>
        <span>hooks: 5</span>
      </footer>

      <div className={`step2-toast${keyCopy.toastVisible ? ' is-show' : ''}`} role="status" aria-live="polite">
        {keyCopy.toastVisible ? (keyCopy.toast.ok ? t(keyCopy.toastKey) : pick(PREVIEW.copyFailed)) : ''}
      </div>
    </div>
  );
}
