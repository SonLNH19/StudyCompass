import type { Credentials, ValidationError } from "./api";

export type FieldErrors = Partial<Record<keyof Credentials, string>>;
export type FormError = { message: string; fields?: FieldErrors };

/** Khớp ràng buộc của Credentials trong OpenAPI; tests/credentials.test.ts kiểm tra điều này. */
export const EMAIL_PATTERN = "^[^@\\s\\x00]+@[^@\\s\\x00]+$";
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const MESSAGES: Required<FieldErrors> = {
  email: "Nhập email hợp lệ, ví dụ an@example.com.",
  password: `Mật khẩu cần từ ${PASSWORD_MIN} tới ${PASSWORD_MAX} ký tự.`,
};

export function validate({ email, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {};
  // API đếm ký tự theo điểm mã Unicode, không theo UTF-16.
  if ([...email].length > EMAIL_MAX || !new RegExp(EMAIL_PATTERN).test(email)) errors.email = MESSAGES.email;
  const length = [...password].length;
  if (length < PASSWORD_MIN || length > PASSWORD_MAX) errors.password = MESSAGES.password;
  return errors;
}

/** Lỗi 422 của API → lỗi cạnh từng ô. */
export function fieldErrors({ detail }: ValidationError): FieldErrors {
  const errors: FieldErrors = {};
  for (const { loc } of detail ?? []) {
    const field = loc[1];
    if (field === "email" || field === "password") errors[field] = MESSAGES[field];
  }
  return errors;
}
