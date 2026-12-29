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

export { useAuth, authErrorKey, getFirebaseIdToken } from './useAuth';

export {
  useAdminUsers,
  fetchAdminUsers,
  deleteAdminUser,
  adminErrorKey,
} from './useAdminUsers';
export type { AdminApiError, UseAdminUsersResult } from './useAdminUsers';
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

export {
  useFontSelect,
  findFont,
  injectFontSelectAssets,
  FONT_SELECT_STORAGE_KEY,
  FONT_SELECT_DEFAULT_ID,
  FONT_SELECT_CSS_VAR,
  FONT_SELECT_SCALE_VAR,
  FONT_SELECT_GOOGLE_FONTS_URL,
  FONT_SELECT_FONTS,
} from './useFontSelect';
export type { FontOption, UseFontSelectOptions, UseFontSelectResult } from './useFontSelect';

export {
  useFontSize,
  applyFontSizeToSubtree,
  fontSizeLabel,
  fontSizeBadgeText,
  FONT_SIZE_STEPS,
  FONT_SIZE_DEFAULT_STEP,
  FONT_SIZE_STORAGE_KEY,
  FONT_SIZE_BASE_EXCLUDE,
  FONT_SIZE_DASHBOARD_EXCLUDE,
} from './useFontSize';
export type { FontSizeBadgeState, UseFontSizeOptions, UseFontSizeResult } from './useFontSize';

export {
  usePrjBtnStyle,
  initPrjBtnStyle,
  playSolTone,
  spawnWaterSkip,
  PRJ_BTN_DEFAULT_OPTIONS,
} from './usePrjBtnStyle';
export type { PrjBtnStyleOptions } from './usePrjBtnStyle';

export { usePwaInstall } from './usePwaInstall';
export type { PwaInstallOutcome, UsePwaInstallResult } from './usePwaInstall';
