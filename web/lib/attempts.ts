import type { AttemptIn } from "./api";

type Answer = Omit<AttemptIn, "client_attempt_id">;

const key = (questionId: string) => `sc_attempt_${questionId}`;

function stored(questionId: string): AttemptIn | null {
  try {
    return JSON.parse(sessionStorage.getItem(key(questionId)) ?? "null");
  } catch {
    return null;
  }
}

/**
 * Nội dung gửi đi. Câu trả lời giống hệt lần gửi chưa rõ kết quả (mất mạng, tải lại trang) dùng lại khóa cũ,
 * nên dù máy chủ đã ghi lần trước thì cũng chỉ tính một lần.
 */
export function attemptBody(answer: Answer): AttemptIn {
  const last = stored(answer.question_id);
  if (last && last.choice === answer.choice && last.answer === answer.answer) return last;
  const body = { ...answer, client_attempt_id: crypto.randomUUID() };
  try {
    sessionStorage.setItem(key(answer.question_id), JSON.stringify(body));
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn gửi được, chỉ mất bảo vệ khi tải lại trang.
  }
  return body;
}

/** Đã biết kết quả của lần gửi: lần trả lời sau dùng khóa mới. */
export function settleAttempt(questionId: string) {
  try {
    sessionStorage.removeItem(key(questionId));
  } catch {}
}
