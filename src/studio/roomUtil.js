export const ROLE_NAMES = { signal: "Signal Analyst", scene: "Scene Reader", researcher: "Researcher", strategist: "Format Strategist", guard: "Brand Guard", scorer: "Scorer" };
export const ROLE_ORDER = ["signal", "scene", "researcher", "strategist", "guard", "scorer"];
const BY_TYPE = { moments: "signal", scenes: "scene", research: "researcher", proposals: "strategist", changes: "strategist", format_changes: "strategist", strategy: "strategist", guard: "guard", brand_check: "guard", checks: "guard", recommendation: "scorer", scores: "scorer" };

/** Which teammate wrote a room message: the sender id when the backend matched it, else the block type, else the name. */
export function roleOf(m) {
  if (m.role) return m.role;
  const t = String(m.json?.type || "").toLowerCase();
  if (BY_TYPE[t]) return BY_TYPE[t];
  const from = String(m.from || "").toLowerCase();
  for (const [k, name] of Object.entries(ROLE_NAMES)) if (from.includes(name.toLowerCase()) || from === k) return k;
  return "";
}
export const prose = (text) => String(text || "").replace(/```(?:json)?[ \t]*\r?\n[\s\S]*?```/gi, "").trim();
export const clock = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};
/** Messages that talk about one flinch moment (format name and second both appear). */
export function aboutMoment(messages, formatName, second) {
  const name = formatName.toLowerCase();
  const re = new RegExp(`second\\s*${second}\\b|"second"\\s*:\\s*${second}\\b|\\b${second}\\s*s\\b|sec(?:ond)?\\.?\\s*${second}\\b`, "i");
  return messages.filter((m) => roleOf(m) && !m.ack && m.text.toLowerCase().includes(name) && re.test(m.text));
}
