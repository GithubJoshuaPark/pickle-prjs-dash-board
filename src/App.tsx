import { useEffect, useState } from 'react';

interface DashboardMeta {
  owner?: string;
  updatedAt?: string;
  joinedAt?: string;
}

interface DashboardData {
  meta?: DashboardMeta;
  projects?: unknown[];
  learning?: unknown[];
  tasks?: unknown[];
  timeline?: unknown[];
}

interface DashboardCounts {
  projects: number;
  learning: number;
  tasks: number;
  timeline: number;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; meta: DashboardMeta; counts: DashboardCounts }
  | { kind: 'unavailable'; reason: string };

const STEPS = [
  { id: 1, label: 'Vite + React + TS 골격 & CI', state: 'now' },
  { id: 2, label: '테마 · i18n · Auth · 데이터 훅 이관', state: 'next' },
  { id: 3, label: 'UI 컴포넌트 분할 이관', state: 'next' },
  { id: 4, label: '스크립트 · PWA · 문서 현행화', state: 'next' },
  { id: 5, label: 'index.html 전환 & 라이브 배포', state: 'next' },
] as const;

export default function App() {
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    const url = `${import.meta.env.BASE_URL}data/dashboard.json`;

    fetch(url, { signal: controller.signal, cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<DashboardData>;
      })
      .then((data) => {
        setLoad({
          kind: 'ready',
          meta: data.meta ?? {},
          counts: {
            projects: data.projects?.length ?? 0,
            learning: data.learning?.length ?? 0,
            tasks: data.tasks?.length ?? 0,
            timeline: data.timeline?.length ?? 0,
          },
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoad({
          kind: 'unavailable',
          reason: error instanceof Error ? error.message : String(error),
        });
      });

    return () => controller.abort();
  }, []);

  return (
    <main className="step1">
      <header className="step1__header">
        <p className="step1__eyebrow">Step 1 · Vite + React + TypeScript</p>
        <h1>Pickle Projects Dashboard</h1>
        <p className="step1__lead">
          기존 라이브 앱(<code>index.html</code>)은 그대로 두고, 전환용 골격만 먼저 세운 상태입니다.
        </p>
      </header>

      <section className="card" aria-label="대시보드 데이터 상태">
        <h2>데이터 상태</h2>
        {load.kind === 'loading' && <p className="muted">data/dashboard.json 확인 중…</p>}
        {load.kind === 'unavailable' && (
          <p className="muted">
            정적 데이터 파일을 읽지 못했습니다 ({load.reason}). Step 2에서 연결됩니다.
          </p>
        )}
        {load.kind === 'ready' && (
          <>
            <p className="muted">
              {load.meta.owner ?? 'owner'} · 최신 {load.meta.updatedAt ?? '—'}
            </p>
            <ul className="counts">
              <li>
                <strong>{load.counts.projects}</strong>
                <span>프로젝트</span>
              </li>
              <li>
                <strong>{load.counts.learning}</strong>
                <span>학습</span>
              </li>
              <li>
                <strong>{load.counts.tasks}</strong>
                <span>Task</span>
              </li>
              <li>
                <strong>{load.counts.timeline}</strong>
                <span>타임라인</span>
              </li>
            </ul>
          </>
        )}
      </section>

      <section className="card" aria-label="전환 단계">
        <h2>전환 단계</h2>
        <ol className="steps">
          {STEPS.map((step) => (
            <li key={step.id} data-state={step.state}>
              <span className="steps__id">Step {step.id}</span>
              <span>{step.label}</span>
            </li>
          ))}
        </ol>
      </section>

      <footer className="step1__footer">
        <span>
          base: <code>{import.meta.env.BASE_URL}</code>
        </span>
        <span>
          entry: <code>index.vite.html</code>
        </span>
      </footer>
    </main>
  );
}
