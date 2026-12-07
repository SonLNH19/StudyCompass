/** Tài liệu mẫu và câu trả lời viết sẵn của máy chủ OpenAI giả, dùng chung cho các bài trang học và mốc 7. */
export const BASE_DEF = "Mẫu thử là tập đối tượng được chọn ra để khảo sát.";
export const A_DEF = "Độ nhạy là tỉ lệ người bệnh thật được xét nghiệm phát hiện trong mẫu thử.";
export const A_CONF = "Không ít người lẫn lộn độ nhạy với độ đặc hiệu.";
export const B_DEF = "Độ đặc hiệu là tỉ lệ người khỏe thật được xét nghiệm loại trừ trong mẫu thử.";
export const A_BACKUP = "Nói theo cách khác, độ nhạy cho biết xét nghiệm bắt được bao nhiêu phần người bệnh.";
export const DOC = ["# Xét nghiệm", "## Mẫu thử", BASE_DEF, "## Độ nhạy", `${A_DEF} ${A_CONF}`, "## Độ đặc hiệu", B_DEF, "## Nhắc lại", A_BACKUP].join("\n\n");
export const RIGHT = "Tỉ lệ người bệnh thật được xét nghiệm phát hiện";
export const CONFUSED = "Tỉ lệ người khỏe thật được xét nghiệm loại trừ";
export const OTHER = "Tỉ lệ máy hỏng";
export const DISTINCTION = "Độ nhạy hỏi về người bệnh thật, độ đặc hiệu hỏi về người khỏe thật.";
export const Q_A = "Độ nhạy là tỉ lệ gì?";
export const Q_B = "Độ nhạy cho biết xét nghiệm bắt được điều gì?";

const concept = (name: string, quote: string, before: string[] = []) => ({ concepts: [
  { name, aliases: [], defined_here: true, quote, prerequisites: before.map((p) => ({ name: p, quote })) }] });
const tip = (role: string, kind: string, text: string, quote: string, holds = "", breaks = "") => ({ role, kind, text, quote, holds, breaks, mnemonic: [] });
const blank = { options: [], answer_index: -1, answer_text: "", distractors: [], points: [], explanation: "" };
export const CANNED = {
  [`khai_niem::${BASE_DEF}`]: concept("Mẫu thử", BASE_DEF),
  [`khai_niem::${A_CONF}`]: concept("Độ nhạy", A_DEF, ["mẫu thử"]),
  [`khai_niem::${B_DEF}`]: concept("Độ đặc hiệu", B_DEF, ["mẫu thử"]),
  [`khai_niem::${A_BACKUP}`]: concept("Độ nhạy", A_BACKUP),
  [`bai_hoc::${A_CONF}`]: {
    sufficient: true, insufficient_reason: "", knowledge_type: "term", knowledge_quote: A_DEF,
    tips: [
      tip("opening", "analogy", "Độ nhạy giống tấm lưới bắt cá: lưới càng dày càng ít sót cá.", A_DEF,
        "Cá trong hồ ứng với người bệnh thật, cá bắt được ứng với người được phát hiện.", "Lưới không cho biết đã vớt nhầm bao nhiêu rác, tức người khỏe bị báo nhầm."),
      tip("alternative", "example", "Có 10 người bệnh, xét nghiệm phát hiện 9 người thì độ nhạy là 9/10.", A_DEF),
    ],
    confusions: [{ other_concept: "Độ đặc hiệu", text: DISTINCTION, quote: A_CONF, other_quote: B_DEF }],
    questions: [
      { ...blank, kind: "multiple_choice", question: Q_A, options: [RIGHT, CONFUSED, OTHER], answer_index: 0, quote: A_DEF, explanation: "Câu trích nêu đúng định nghĩa.",
        distractors: [{ option_index: 1, confused_with: "Độ đặc hiệu", why_wrong: "Đó là định nghĩa của độ đặc hiệu." }] },
      { ...blank, kind: "fill_blank", question: "Độ nhạy là tỉ lệ ___ được xét nghiệm phát hiện.", answer_text: "người bệnh thật", quote: A_DEF },
      { ...blank, kind: "short_answer", question: "Độ nhạy xét ai và xét điều gì?", quote: A_DEF, points: [
        { point: "người bệnh thật", quote: A_DEF, keywords: ["người bệnh thật"] }, { point: "được xét nghiệm phát hiện", quote: A_DEF, keywords: ["phát hiện"] }] },
    ],
  },
  [`bai_hoc::${A_BACKUP}`]: {
    sufficient: true, insufficient_reason: "", knowledge_type: "concept", knowledge_quote: A_BACKUP, confusions: [],
    tips: [tip("opening", "example", "Bắt được 9 trong 10 người bệnh thì độ nhạy là 9/10.", A_BACKUP)],
    questions: [{ ...blank, kind: "multiple_choice", question: Q_B, options: ["Bao nhiêu phần người bệnh", "Bao nhiêu phần máy móc", "Bao nhiêu phần thời gian"], answer_index: 0, quote: A_BACKUP }],
  },
  [`kiem_chung::${Q_A}`]: { items: [
    { id: "q0", verdict: "supported", answer: "0", reason: "" }, { id: "q1", verdict: "supported", answer: "người bệnh thật", reason: "" },
    ...["e0", "w0_1", "p2_0", "p2_1", "t0", "t1", "c0"].map((id) => ({ id, verdict: "supported", answer: "", reason: "" }))] },
  [`kiem_chung::${Q_B}`]: { items: [{ id: "q0", verdict: "supported", answer: "0", reason: "" }, { id: "t0", verdict: "supported", answer: "", reason: "" }] },
};
