export { useTheme, THEME_STORAGE_KEY, THEME_COLOR_LIGHT, THEME_COLOR_DARK, readStoredTheme } from './useTheme';
export type { UseThemeResult } from './useTheme';

export {
  useRtdbI18n,
  I18N_CACHE_KEY,
  LANG_STORAGE_KEY,
  I18N_LANGS,
  normalizeI18nPayload,
  resolveInitialLang,
} from './useRtdbI18n';
export type { UseRtdbI18nResult } from './useRtdbI18n';

export { useAuth, authErrorKey } from './useAuth';
export type { AuthActionSource, AuthErrorState, UseAuthResult } from './useAuth';

export {
  useDashboardData,
  normalizeDashboardData,
  parseFirestoreDashboardDoc,
  DASHBOARD_DATA_URL,
  DATA_CACHE_KEY,
  SNAPSHOT_KEY,
} from './useDashboardData';
export type { DashboardDataSource, UseDashboardDataResult } from './useDashboardData';

export {
  useKeyCopy,
  formatPickleKey,
  isValidPickleKeyType,
  PICKLE_KEY_TYPES,
  KEY_COPY_TOAST_KEY,
  KEY_COPY_TOAST_MS,
} from './useKeyCopy';
export type { KeyCopyToastState, UseKeyCopyResult } from './useKeyCopy';
