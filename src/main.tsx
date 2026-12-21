import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/dashboard.css';
// Step 4 — 라이브 공통 스크립트가 런타임에 주입하던 스타일을 같은 순서로 import 한다.
import './styles/font-size.css';
import './styles/prj-btn.css';
import './styles/font-select.css';
import './styles/pwa-install.css';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('#root element not found in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
