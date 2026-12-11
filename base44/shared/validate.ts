// Input checks for recordSession. Pure: no npm or base44 imports.

export const MAX_ANSWER = 1000;

function answerError(value: unknown, label: string): string | null {
  if (typeof value !== "string" || value.trim() === "") return `Please answer: ${label}`;
  if (value.length > MAX_ANSWER) return `Answer is too long (max ${MAX_ANSWER} characters): ${label}`;
  return null;
}

export function validateSessionInput(input: unknown): { ok: true } | { error: string } {
  if (!input || typeof input !== "object") return { error: "Request body must be a JSON object" };
  const x = input as Record<string, unknown>;
  if (typeof x.sessionId !== "string" || x.sessionId === "") return { error: "sessionId is required" };
  if (typeof x.secondsWatched !== "number" || !Number.isFinite(x.secondsWatched) || x.secondsWatched < 0) {
    return { error: "secondsWatched must be a number >= 0" };
  }
  const err =
    answerError(x.recallAnswer, "what do you remember from the video?") ??
    answerError(x.productAnswer, "what does the product do?");
  return err ? { error: err } : { ok: true };
}
