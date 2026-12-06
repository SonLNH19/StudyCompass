"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, request } from "./client-api";

const RETRY_MS = 5000;

/** pollWhile cho dữ liệu không tự đổi. */
export const never = () => false;

/**
 * Đọc một đường dẫn và đọc lại chừng nào pollWhile còn đúng. Mất kết nối thì giữ dữ liệu cũ và tự thử lại.
 * pollWhile phải là hàm khai báo ngoài component.
 */
export function useApi<T>(path: string, pollWhile: (data: T) => boolean, everyMs = 2000) {
  const [state, setState] = useState<{ path: string; data?: T; error?: ApiError }>({ path });
  const [round, setRound] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await request<T>(path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setState({ path, data });
        if (pollWhile(data)) timer = setTimeout(load, everyMs);
      } catch (error) {
        if (controller.signal.aborted) return;
        const known = error instanceof ApiError ? error : new ApiError(0, "Có lỗi khi tải dữ liệu.");
        setState((old) => ({ path, data: old.path === path ? old.data : undefined, error: known }));
        if (known.status === 0 || known.status >= 500) timer = setTimeout(load, RETRY_MS);
      }
    }
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, pollWhile, everyMs, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  /** Dùng kết quả mà một thao tác vừa trả về, khỏi phải đọc lại. */
  const replace = useCallback((data: T) => setState({ path, data }), [path]);
  const current = state.path === path ? state : { path };
  return { data: current.data, error: current.error, reload, replace };
}
