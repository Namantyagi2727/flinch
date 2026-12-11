import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { OasisClient, OasisError, quoteSafe } from "../../shared/oasis.ts";
import { summarizeCut } from "../../shared/stats.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// filter({ id }) as a get-by-id is unconfirmed in Base44 docs.
async function byId(entity: any, id: string) {
  const rows = await entity.filter({ id });
  return rows?.[0] ?? null;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

// {studyId, round} -> {oasisMessageId}: per-cut counts (per exact cutId + cutVersion) and every answer,
// tagged by sessionId only (no names), posted to the creative room mentioning Audience.
export default async function handler(req: Request): Promise<Response> {
  try {
    let input: any;
    try {
      input = await req.json();
    } catch {
      return json({ error: "body must be JSON" }, 400);
    }
    const studyId = typeof input?.studyId === "string" ? input.studyId.trim() : "";
    const round = Number(input?.round);
    if (!studyId) return json({ error: "studyId is required" }, 400);
    if (round !== 1 && round !== 2) return json({ error: "round must be 1 or 2" }, 400);

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const study = await byId(db.Study, studyId);
    if (!study) return json({ error: "study not found" }, 404);
    if (!study.creativeRoomId) return json({ error: "study has no creativeRoomId" }, 400);
    const audience = study.oasisAgents?.audience;
    if (!audience) return json({ error: "study has no Audience teammate id (oasisAgents.audience)" }, 400);

    // filter() is unconfirmed in Base44 docs.
    const sessions: any[] = (await db.ViewerSession.filter({ studyId, round })) ?? [];
    if (sessions.length === 0) return json({ error: `no viewer sessions in round ${round}` }, 400);
    const cuts: any[] = (await db.Cut.filter({ studyId })) ?? [];
    const cutName = new Map(cuts.map((c) => [c.id, c.name]));

    const groups = new Map<string, { cutId: string; cutVersion: number; rows: any[] }>();
    for (const s of sessions) {
      const key = `${s.cutId}@${s.cutVersion}`;
      if (!groups.has(key)) groups.set(key, { cutId: s.cutId, cutVersion: s.cutVersion, rows: [] });
      groups.get(key)!.rows.push(s);
    }

    const label = (cutId: string, v: number) => `cut=${cutName.get(cutId) ?? cutId} v${v}`;
    const lines: string[] = [`[study:${studyId}] Round ${round} summary: ${sessions.length} viewers.`, ""];
    for (const g of groups.values()) {
      const rows = g.rows.map((s) => ({
        completed: Boolean(s.completed),
        recallScore: s.recallScore ?? null,
        mainMeasureScore: s.mainMeasureScore ?? null,
      }));
      const st = summarizeCut(rows);
      const scoredMain = rows.filter((r) => r.mainMeasureScore === 0 || r.mainMeasureScore === 1).length;
      lines.push(
        `${label(g.cutId, g.cutVersion)} (cutId=${g.cutId}) n=${st.n} completed=${st.completed} ` +
          `completion=${pct(st.completionRate)} recall=${pct(st.recallRate)} ` +
          `main=${pct(st.mainRate)} (scored ${scoredMain}) ci95=[${pct(st.ci95Main[0])}, ${pct(st.ci95Main[1])}]`,
      );
    }
    lines.push("", "Answers:");
    for (const s of sessions) {
      if (!String(s.recallAnswer ?? "").trim() && !String(s.productAnswer ?? "").trim()) continue;
      let line = `[session:${s.id}] ${label(s.cutId, s.cutVersion)} recall="${quoteSafe(s.recallAnswer ?? "")}" product="${quoteSafe(s.productAnswer ?? "")}"`;
      if (s.followupQuestion) line += ` followup="${quoteSafe(s.followupQuestion)}" reply="${quoteSafe(s.followupAnswer ?? "")}"`;
      lines.push(line);
    }

    const apiKey = await secrets.get("OASIS_API_KEY");
    if (!apiKey) return json({ error: "OASIS_API_KEY not set" }, 500);

    const { id } = await new OasisClient(apiKey).postMessage(
      study.creativeRoomId,
      lines.join("\n"),
      [audience],
      `summary-${studyId}-${round}-n${sessions.length}`, // new key when more viewers arrive
    );
    return json({ oasisMessageId: id });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: e.message }, 502);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}
