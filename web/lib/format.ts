/** YYYY-MM-DD của API → dd/mm/yyyy, không qua Date để không lệch múi giờ. */
export const formatDate = (iso: string) => iso.split("-").reverse().join("/");
export const formatHours = (hours: number) => `${hours.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} giờ`;
/** Số phút → "40 phút", "1 tiếng", "1 tiếng 40 phút". */
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  if (!hours) return `${minutes} phút`;
  return rest ? `${hours} tiếng ${rest} phút` : `${hours} tiếng`;
}
export const formatScore = (score: number) =>
  score.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatPercent = (share: number) =>
  share.toLocaleString("vi-VN", { style: "percent", maximumFractionDigits: 1 });
/** Phần trăm API đã tính sẵn (0–100), ví dụ 66.7 → "66,7%". */
export const formatPercent100 = (percent: number) => `${percent.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
/** Thời điểm của API, theo giờ Việt Nam như "hôm nay" của API. */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
