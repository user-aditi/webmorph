import { withRedis } from "../../services/redis";
import { studentLlmConfig } from "../../services/student-llm";

// A small circuit breaker for the AI interpreter. After a provider failure or timeout, the model is
// skipped for two minutes, so a slow or unreachable provider costs one request rather than every request.
// The rule engine answers in the meantime, and the interface says so.
export type AiStatus = "on" | "offline" | "off";

const DOWN_KEY = "cm:ai:down";
export const AI_COOLDOWN_SECONDS = 120;

export async function aiStatus(): Promise<AiStatus> {
  if (!studentLlmConfig().ready) return "off";
  return (await withRedis((r) => r.exists(DOWN_KEY), 0)) ? "offline" : "on";
}
export const markAiDown = () => withRedis((r) => r.set(DOWN_KEY, "1", { EX: AI_COOLDOWN_SECONDS }), null);
export const markAiUp = () => withRedis((r) => r.del(DOWN_KEY), 0);

