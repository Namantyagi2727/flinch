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
/** Dashes, odd spacing and case all vary between teammates; compare on a flattened copy. */
const flat = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[‐-―−­]/g, "-")
    .replace(/[  -​]/g, " ");

/** "Logo-first" is also written "logo first", "Logo‑First" and "logo_first", so match the words, not the spelling. */
const nameMatcher = (formatName) => {
  const words = flat(formatName).split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length === 0) return null;
  return new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^a-z0-9]{0,3}"));
};

/**
 * Does this text point at a given second of the ad?
 *
 * The old test demanded the singular - "second 4" - so a teammate writing "seconds 4-5", which is
 * the natural way to describe a two-shot window and exactly what the Scorer writes, matched nothing
 * and the moment read "No research findings". Ranges, plurals, bare "4s" and timestamps all count
 * now, and a range counts for every second inside it.
 */
export function mentionsSecond(text, second) {
  const t = flat(text);
  const n = Number(second);
  if (!Number.isFinite(n)) return false;
  const hit = (a, b) => n >= Math.min(a, b) && n <= Math.max(a, b);

  // "seconds 4-5", "4-5s", "4 to 5 seconds", "between 3 and 5 seconds"
  const ranges = [
    /(?:seconds?|secs?\.?)\s*(\d+(?:\.\d+)?)\s*(?:-|to|and|through|until|till|–)\s*(\d+(?:\.\d+)?)/g,
    /\b(\d+(?:\.\d+)?)\s*(?:-|to|and|through|–)\s*(\d+(?:\.\d+)?)\s*(?:s\b|secs?\b|seconds?\b)/g,
    /between\s*(\d+(?:\.\d+)?)\s*(?:s\b|secs?\b|seconds?\b)?\s*and\s*(\d+(?:\.\d+)?)\s*(?:s\b|secs?\b|seconds?\b)/g,
  ];
  for (const re of ranges) {
    for (const m of t.matchAll(re)) if (hit(parseFloat(m[1]), parseFloat(m[2]))) return true;
  }

  // Single points: "second 4", "seconds: 4", "sec. 4", "4s", "4 sec", "at 4 seconds", '"second": 4', "0:04"
  const points = [
    /(?:seconds?|secs?\.?)\s*[:=]?\s*(\d+(?:\.\d+)?)/g,
    /\b(\d+(?:\.\d+)?)\s*(?:s\b|secs?\b|seconds?\b)/g,
    /"second"\s*:\s*(\d+(?:\.\d+)?)/g,
    /\b0?:(\d{2})\b/g,
  ];
  for (const re of points) {
    for (const m of t.matchAll(re)) if (parseFloat(m[1]) === n) return true;
  }
  return false;
}

/** Messages that talk about one flinch moment (format name and second both appear). */
export function aboutMoment(messages, formatName, second) {
  const re = nameMatcher(formatName);
  if (!re) return [];
  return messages.filter((m) => roleOf(m) && !m.ack && re.test(flat(m.text)) && mentionsSecond(m.text, second));
}

/**
 * Messages about the format at all, whatever second they discuss. The dashboard falls back to these
 * when nothing is pinned to the chosen second, because "nobody has discussed this moment" and "the
 * teammates discussed this format but not this second" are different things, and the panel used to
 * say the first when it meant the second.
 */
export function aboutFormat(messages, formatName) {
  const re = nameMatcher(formatName);
  if (!re) return [];
  return messages.filter((m) => roleOf(m) && !m.ack && re.test(flat(m.text)));
}
