import { useCallback, useEffect, useRef, useState } from 'react';
import { CLOUD_FUNCTIONS_BASE } from '../config/firebase';
import type { AdminDeleteUserResponse, AdminListUsersResponse } from '../types/dashboard';
import { getFirebaseIdToken } from './useAuth';

/**
 * 관리자 전용 사용자 관리 API 훅 (2026-12-29 · HQ PR)
 *
 * HQ Cloud Functions 2종(`listUsersByAdmin` · `deleteUserAccountByAdmin`)을
 * Firebase Callable HTTPS 프로토콜(`POST { data }` · `Authorization: Bearer <ID token>`)로 직접 호출한다.
 *  · 서버가 권한 이중 검증(requireAdmin Custom Claim + user_profile/{uid}.roles 'admin')을 하므로
 *    클라이언트는 현재 세션의 ID 토큰만 붙이면 된다.
 *  · 오류는 `{ code, reason }` 으로 정규화해 `adminErrorKey()` 로 i18n 키(`adminErr*`)로 바꾼다.
 *  · 이 훅은 관리자 UI(`AdminUsersView`)가 열려 있을 때만 목록을 불러온다.
 */

const CALLABLE_STATUS_TO_CODE: Record<string, string> = {
  INVALID_ARGUMENT: 'invalid-argument',
  FAILED_PRECONDITION: 'failed-precondition',
  PERMISSION_DENIED: 'permission-denied',
  UNAUTHENTICATED: 'permission-denied',
  NOT_FOUND: 'not-found',
  INTERNAL: 'internal',
  UNAVAILABLE: 'unavailable',
};

export interface AdminApiError {
  code: string;
  reason?: string;
  message?: string;
}

function isAdminApiError(value: unknown): value is AdminApiError {
  return Boolean(value) && typeof value === 'object' && typeof (value as AdminApiError).code === 'string';
}

async function callAdminCallable<T>(name: string, payload: Record<string, unknown>): Promise<T> {
  const token = await getFirebaseIdToken();
  if (!token) {
    throw { code: 'permission-denied', reason: 'admin_required', message: 'no-id-token' } as AdminApiError;
  }
  let res: Response;
  try {
    res = await fetch(`${CLOUD_FUNCTIONS_BASE}/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: payload }),
      cache: 'no-store',
    });
  } catch (err) {
    throw { code: 'network', reason: 'network_error', message: String(err) } as AdminApiError;
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const errorBody =
    body && typeof body === 'object'
      ? (body as { error?: { status?: string; message?: string; details?: { reason?: string } } }).error
      : undefined;
  if (!res.ok || errorBody) {
    const status = String(errorBody?.status || '').toUpperCase();
    const code = CALLABLE_STATUS_TO_CODE[status] || (res.ok ? 'internal' : `http-${res.status}`);
    throw {
      code,
      reason: errorBody?.details?.reason,
      message: errorBody?.message || `HTTP ${res.status}`,
    } as AdminApiError;
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  if (record && 'result' in record) return record.result as T;
  return body as T;
}

/** 관리자 목록 조회 — Auth 전체 사용자 + user_profile 전체 문서 병합 + 요약 KPI */
export async function fetchAdminUsers(): Promise<AdminListUsersResponse> {
  return callAdminCallable<AdminListUsersResponse>('listUsersByAdmin', {});
}

/** 관리자 완전 삭제 — Storage · Firestore · Auth 데이터 삭제 (confirmEmail 은 서버에서도 대조) */
export async function deleteAdminUser(uid: string, confirmEmail: string): Promise<AdminDeleteUserResponse> {
  return callAdminCallable<AdminDeleteUserResponse>('deleteUserAccountByAdmin', { uid, confirmEmail });
}

/** 서버 오류 { code, reason } → i18n 키 (adminErr*) */
export function adminErrorKey(error: unknown): string {
  const err: AdminApiError = isAdminApiError(error) ? error : { code: String(error || '') };
  if (err.reason === 'admin_required') return 'adminErrPermission';
  if (err.reason === 'admin_target') return 'adminErrAdminTarget';
  if (err.reason === 'self_delete') return 'adminErrSelf';
  if (err.reason === 'email_mismatch') return 'adminErrEmailMismatch';
  if (err.reason === 'invalid_uid' || err.reason === 'invalid_confirm_email') return 'adminErrInvalid';
  if (err.reason === 'target_not_found') return 'adminErrNotFound';
  const code = String(err.code || '');
  if (code.includes('failed-precondition')) return 'adminErrSelf';
  if (code.includes('permission-denied') || code.includes('unauthenticated')) return 'adminErrPermission';
  if (code.includes('not-found')) return 'adminErrNotFound';
  if (code.includes('invalid-argument')) return 'adminErrEmailMismatch';
  if (code.includes('network') || code.includes('unavailable')) return 'adminErrNetwork';
  return 'adminErrGeneric';
}

export interface UseAdminUsersResult {
  data: AdminListUsersResponse | null;
  loading: boolean;
  errorKey: string | null;
  reload: () => Promise<void>;
}

/** 관리자 사용자 관리 뷰 데이터 — open 이 true 가 될 때마다 목록을 다시 불러온다 */
export function useAdminUsers(open: boolean): UseAdminUsersResult {
  const [data, setData] = useState<AdminListUsersResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const seqRef = useRef(0);

  const reload = useCallback(async () => {
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    setLoading(true);
    setErrorKey(null);
    try {
      const res = await fetchAdminUsers();
      if (seq !== seqRef.current) return;
      setData(res);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorKey(adminErrorKey(err));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void reload();
  }, [open, reload]);

  return { data, loading, errorKey, reload };
}
