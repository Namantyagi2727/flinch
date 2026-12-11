// listAnswers {studyId, round} -> {recallRule, mainMeasure, total, answers: [{sessionId, recallAnswer, productAnswer,
//   followupQuestion, followupAnswer, recallScore, mainMeasureScore}]}
// For the studio's Answers screen. The cut is deliberately left out: whoever applies the recall rule
// must not know which cut a viewer saw. Order is by session id, which carries no cut information.
import { createClientFromRequest } from "npm:@base44/sdk";
import { signedInUser } from "../../shared/auth.ts";
import { byId, isId, json, readBody, where } from "../../shared/http.ts";

const score = (x: unknown): 0 | 1 | null => (x === 0 || x === 1 ? x : null);

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.studyId) || (body.round !== 1 && body.round !== 2)) {
      return json({ error: "studyId and round (1 or 2) are required" }, 400);
    }
    const base44 = createClientFromRequest(req);
    if (!(await signedInUser(base44))) return json({ error: "Sign in to the studio to read answers." }, 401);

    const db = base44.asServiceRole.entities;
    const study = await byId(db.Study, body.studyId);
    if (!study) return json({ error: "study not found" }, 404);

    const sessions = (await where(db.ViewerSession, { studyId: study.id })).filter((s) => s.round === body.round);
    const answers = sessions
      .filter((s) => String(s.recallAnswer ?? "").trim() !== "")
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .map((s) => ({
        sessionId: s.id,
        recallAnswer: s.recallAnswer,
        productAnswer: s.productAnswer ?? "",
        followupQuestion: s.followupQuestion ?? "",
        followupAnswer: s.followupAnswer ?? "",
        recallScore: score(s.recallScore),
        mainMeasureScore: score(s.mainMeasureScore),
      }));
    return json({ recallRule: study.recallRule ?? "", mainMeasure: study.mainMeasure ?? "", total: sessions.length, answers });
  } catch (e) {
    return json({ error: `listAnswers failed: ${(e as Error).message}` }, 500);
  }
});
