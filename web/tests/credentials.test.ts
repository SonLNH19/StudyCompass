import { expect, test } from "vitest";
import openapi from "@/lib/openapi.json";
import { EMAIL_MAX, EMAIL_PATTERN, PASSWORD_MAX, PASSWORD_MIN, fieldErrors, validate } from "@/lib/credentials";

test("ràng buộc của form khớp OpenAPI", () => {
  const { email, password } = openapi.components.schemas.Credentials.properties;
  expect([email.pattern, email.maxLength]).toEqual([EMAIL_PATTERN, EMAIL_MAX]);
  expect([password.minLength, password.maxLength]).toEqual([PASSWORD_MIN, PASSWORD_MAX]);
});

test.each([
  ["an@example.com", "12345678", []],
  ["an@example.com", "1234567", ["password"]],
  ["an@example.com", "x".repeat(128), []],
  ["an@example.com", "x".repeat(129), ["password"]],
  ["an@example.com", "😀".repeat(7), ["password"]],
  ["an@example.com", "😀".repeat(128), []],
  ["an", "12345678", ["email"]],
  [`${"a".repeat(250)}@b.co`, "12345678", ["email"]],
  ["", "", ["email", "password"]],
])("kiểm tra %j", (email, password, fields) => {
  expect(Object.keys(validate({ email, password }))).toEqual(fields);
});

test("lỗi 422 của API về đúng ô, bỏ qua ô lạ", () => {
  const error = (field: string) => ({ loc: ["body", field], msg: "x", type: "x" });
  expect(Object.keys(fieldErrors({ detail: [error("password"), error("khac")] }))).toEqual(["password"]);
});
