import openapi from "./openapi.json";

/** Giới hạn do API công bố. Chỉ import ở máy chủ, để openapi.json không vào mã gửi cho trình duyệt. */
export const UPLOAD_LIMITS = openapi.paths["/sources"].post["x-upload"];
export type UploadLimits = typeof UPLOAD_LIMITS;
