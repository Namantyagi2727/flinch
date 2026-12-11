// The brand-rule checks, shared by the generator and the reviser so a line that would have been
// rejected when a format was first written is rejected the same way when the room's changes are
// applied to it. Pure: no npm or base44 imports, so the tests can exercise it directly.
//
// Lifted verbatim from generateFormats so the two paths cannot drift apart. If you change a rule
// here, both the first generation and every revision change with it. That is the point.

export const MAX_LINE = 48;

/** Words or phrases the brand rules put in double quotes are banned outright. */
export function banned(rules: string[]): string[] {
  const out: string[] = [];
  // Only prohibitions ban their quoted words; a rule like: Only these claims are allowed: "..." lists permitted text.
  for (const r of rules) {
    if (!/^\s*(never|no\b|don'?t|do not|avoid|ban)/i.test(r)) continue;
    for (const m of r.matchAll(/["“]([^"”]{1,40})["”]/g)) out.push(m[1].toLowerCase());
  }
  return [...new Set(out)];
}

const NUMBER_WORDS: Record<string, number> = { three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** A rule such as "Every on-screen line is six words or fewer" gives a word limit. */
export function wordLimit(rules: string[]): number | null {
  for (const r of rules) {
    const m = r.match(/\b(\d+|three|four|five|six|seven|eight|nine|ten)\s+words\s+or\s+(fewer|less)/i);
    if (m) return NUMBER_WORDS[m[1].toLowerCase()] ?? Number(m[1]);
  }
  return null;
}

const hasWord = (line: string, term: string) =>
  new RegExp(`(^|[^a-z0-9#])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`, "i").test(line);

/** Every way this line breaks the brand rules, in words a person can read. Empty means it passes. */
export function violations(line: string, ban: string[], rules: string[]): string[] {
  const v: string[] = [];
  if (!line.trim()) v.push("empty line");
  if (line.length > MAX_LINE) v.push(`longer than ${MAX_LINE} characters`);
  for (const b of ban) if (hasWord(line, b)) v.push(`uses "${b}", which the brand rules forbid`);
  const limit = wordLimit(rules);
  const words = line.trim().split(/\s+/).filter(Boolean).length;
  if (limit && words > limit) v.push(`has ${words} words; the brand rules allow ${limit}`);
  if (rules.some((r) => /no exclamation/i.test(r)) && line.includes("!")) {
    v.push("uses an exclamation mark, which the brand rules forbid");
  }
  return v;
}
