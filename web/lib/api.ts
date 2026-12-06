import type { components, paths } from "./api-schema";

type Schemas = components["schemas"];
export type Credentials = Schemas["Credentials"];
export type Session = Schemas["Session"];
export type ValidationError = Schemas["HTTPValidationError"];
export type Source = Schemas["Source"];
export type SourceChunks = Schemas["SourceChunks"];
export type Chunk = Schemas["Chunk"];
export type Analysis = Schemas["Analysis"];
export type Quote = Schemas["Quote"];
export type FormulaExample = Schemas["FormulaExample"];
export type GoalIn = Schemas["GoalIn"];
export type Goal = Schemas["Goal"];
export type LearningPath = Schemas["LearningPath"];
export type Step = Schemas["Step"];
export type Missing = Schemas["Missing"];
export type Evidence = Schemas["Evidence"];
export type GraphEdge = Schemas["GraphEdge"];
export type RemovedEdge = Schemas["RemovedEdge"];
export type Schedule = Schemas["Schedule"];
export type StudySession = Schemas["StudySession"];
export type MissedIn = Schemas["MissedIn"];
export type MissedOptions = Schemas["MissedOptions"];
export type LessonView = Schemas["LessonView"];
export type Tip = Schemas["Tip"];
export type TipFeedbackIn = Schemas["TipFeedbackIn"];
export type Review = Schemas["Review"];
export type Question = Schemas["Question"];
export type Attempt = Schemas["Attempt"];
export type AttemptIn = Schemas["AttemptIn"];
export type Progress = Schemas["Progress"];
export type Dashboard = Schemas["Dashboard"];
export type TopicSuggestions = Schemas["TopicSuggestions"];
export type UpcomingReview = Schemas["UpcomingReview"];
export type Research = Schemas["Research"];
export type Assessment = Schemas["Assessment"];
export type AssessmentIn = Schemas["AssessmentIn"];
export type AssessmentResult = Schemas["AssessmentResult"];

/** Gọi FastAPI từ máy chủ Next.js. Trả null khi không kết nối được. */
export function callApi(path: keyof paths, init?: ApiInit) {
  return callApiPath(path, init);
}

type ApiInit = RequestInit & { token?: string };

/** Như callApi, cho đường dẫn đã điền tham số. */
export async function callApiPath(path: string, init: ApiInit = {}) {
  const { token, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch((process.env.API_URL ?? "http://127.0.0.1:8000") + path, {
      signal: AbortSignal.timeout(10_000),
      ...rest,
      headers,
      cache: "no-store",
    });
  } catch {
    return null;
  }
}
