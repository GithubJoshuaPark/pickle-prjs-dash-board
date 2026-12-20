import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from '../types/dashboard';

/** 라이브 앱과 같은 저장소 키 · `html[data-theme]` 속성 · theme-color meta */
export const THEME_STORAGE_KEY = 'pickle-dash:theme-v1';
export const THEME_COLOR_LIGHT = '#0b8f7a';
export const THEME_COLOR_DARK = '#0e1513';

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function readStoredTheme(): ThemeMode | null {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

function systemTheme(): ThemeMode {
  try {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    /* matchMedia 미지원 → 라이트 */
  }
  return 'light';
}

function initialTheme(): ThemeMode {
  // index.vite.html(· 라이브 index.html) <head> 인라인 스크립트가 첫 페인트 전에 심어 둔 값을 우선한다.
  const attr = document.documentElement.getAttribute('data-theme');
  if (isThemeMode(attr)) return attr;
  return readStoredTheme() ?? systemTheme();
}

function applyThemeToDocument(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
}

export interface UseThemeResult {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

export function useTheme(): UseThemeResult {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);

  const setTheme = useCallback((next: ThemeMode) => {
    const normalized: ThemeMode = next === 'dark' ? 'dark' : 'light';
    applyThemeToDocument(normalized);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      /* 저장소 사용 불가 → 현재 세션만 적용 */
    }
    setThemeState(normalized);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  return { theme, isDark: theme === 'dark', setTheme, toggleTheme };
}
