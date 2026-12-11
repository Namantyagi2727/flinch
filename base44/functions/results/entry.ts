// results {studyId, round} -> {cuts: [{cutId, cutVersion, name, n, completed, completionRate, recallRate, mainRate, ci95Main, ci95}], comparison}
// Always per exact cutId + cutVersion. comparison = challenger minus original on the main measure, or null.
import { createClientFromRequest } from "npm:@base44/sdk";
import { diffInterval, scored, summarizeCut, type ViewerSessionLike } from "../../shared/stats.ts";
import { byId, isId, json, readBody, where, type Rec } from "../../shared/http.ts";

const score = (x: unknown): 0 | 1 | null => (x === 0 || x === 1 ? x : null);

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.studyId) || (body.round !== 1 && body.round !== 2)) {
      return json({ error: "studyId and round (1 or 2) are required" }, 400);
    }
    const studyId: string = body.studyId;
    const round: 1 | 2 = body.round;
    const db = createClientFromRequest(req).asServiceRole.entities;

    const study = await byId(db.Study, studyId);
    if (!study) return json({ error: "study not found" }, 404);

    const [allSessions, cuts] = await Promise.all([
      where(db.ViewerSession, { studyId }),
      where(db.Cut, { studyId }),
    ]);
    const sessions = allSessions.filter((s) => s.round === round);

    // Cuts expected in this round, the challenger first and the original last.
    const expected: Rec[] = round === 1
      ? cuts.filter((c) => c.origin === "creator" || c.origin === "client")
      : cuts.filter((c) => c.id === study.thirdCutId || c.id === study.originalCutId);
    expected.sort((a, b) => Number(a.id === study.originalCutId) - Number(b.id === study.originalCutId));

    // One row per exact (cutId, cutVersion): expected cuts at their current version, plus any version seen in sessions.
    const keys: { cutId: string; cutVersion: number }[] = expected.map((c) => ({ cutId: c.id, cutVersion: c.version }));
    for (const s of sessions) {
      if (!keys.some((k) => k.cutId === s.cutId && k.cutVersion === s.cutVersion)) {
        keys.push({ cutId: s.cutId, cutVersion: s.cutVersion });
      }
    }

    const rows = keys.map((k) => {
      const mine: ViewerSessionLike[] = sessions
        .filter((s) => s.cutId === k.cutId && s.cutVersion === k.cutVersion)
        .map((s) => ({ completed: s.completed === true, recallScore: score(s.recallScore), mainMeasureScore: score(s.mainMeasureScore) }));
      const summary = summarizeCut(mine);
      return {
        row: {
          ...k,
          name: cuts.find((c) => c.id === k.cutId)?.name ?? "",
          ...summary,
          ci95: summary.ci95Main,
        },
        main: scored(mine, "mainMeasureScore"),
      };
    });

    const comparison = rows.length === 2
      ? { a: rows[0].row.cutId, b: rows[1].row.cutId, ...diffInterval(rows[0].main, rows[1].main) }
      : null;

    return json({ cuts: rows.map((r) => r.row), comparison });
  } catch (e) {
    return json({ error: `results failed: ${(e as Error).message}` }, 500);
  }
});
