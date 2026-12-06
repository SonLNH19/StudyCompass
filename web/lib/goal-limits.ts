import openapi from "./openapi.json";

/** Ràng buộc của GoalIn do API công bố. Chỉ import ở máy chủ, như upload-limits.ts. */
const { title, topics, study_days, hours_per_week } = openapi.components.schemas.GoalIn.properties;
export const GOAL_LIMITS = { title, topics, study_days, hours_per_week };
export type GoalLimits = typeof GOAL_LIMITS;
