export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** detail nguyên dạng của API, ví dụ danh sách lỗi theo ô của 422. */
    readonly detail?: unknown,
  ) {
    super(message);
  }
}

/** Gọi API từ trình duyệt qua /api/backend; lỗi mang đúng lý do API trả. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/backend${path}`, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError(0, "Chưa kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (response.ok && data !== null) return data;
  // Tải lại cả trang để dữ liệu của phiên cũ không còn trong bộ nhớ trình duyệt.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (response.status === 401) window.location.assign("/login");
  throw new ApiError(
    response.status,
    typeof data?.detail === "string" ? data.detail : "Máy chủ trả lời không như mong đợi. Hãy thử lại.",
    data?.detail,
  );
}
