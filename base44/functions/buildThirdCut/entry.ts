// buildThirdCut {proposalId} -> {cutId}
// Only for an approved proposal that Brand Guard passed. Creates the Cut record; rendering is decided separately.
import { createClientFromRequest } from "npm:@base44/sdk";
import { byId, isId, json, readBody, where } from "../../shared/http.ts";

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.proposalId)) return json({ error: "proposalId is required" }, 400);
    const db = createClientFromRequest(req).asServiceRole.entities;

    const proposal = await byId(db.EditProposal, body.proposalId);
    if (!proposal) return json({ error: "proposal not found" }, 404);
    if (proposal.resultCutId) {
      return json({ error: "third cut already built", cutId: proposal.resultCutId }, 409);
    }
    if (proposal.status !== "approved") {
      return json({ error: `proposal is not approved (status: ${proposal.status ?? "none"})` }, 409);
    }
    if (proposal.guardVerdict !== "pass") {
      return json({ error: `Brand Guard has not passed this proposal (verdict: ${proposal.guardVerdict ?? "none"})` }, 409);
    }

    const study = await byId(db.Study, proposal.studyId);
    if (!study) return json({ error: "study not found" }, 404);

    const shotIds: string[] = Array.isArray(proposal.shotIds) ? proposal.shotIds : [];
    if (shotIds.length === 0) return json({ error: "proposal has no shots" }, 400);
    const [shots, cuts] = await Promise.all([
      where(db.Shot, { studyId: study.id }),
      where(db.Cut, { studyId: study.id }),
    ]);
    const unknown = shotIds.filter((id) => !shots.some((s) => s.id === id));
    if (unknown.length) return json({ error: `proposal uses shots not in this study: ${unknown.join(", ")}` }, 400);

    const version = Math.max(0, ...cuts.map((c) => Number(c.version) || 0)) + 1;
    const cut = await db.Cut.create({
      studyId: study.id,
      origin: "editor",
      name: "Third cut",
      version,
      shotIds,
      caption: proposal.caption ?? "",
      status: "approved",
      approvedAt: new Date().toISOString(),
    });
    await db.Study.update(study.id, { thirdCutId: cut.id });
    await db.EditProposal.update(proposal.id, { resultCutId: cut.id });

    return json({ cutId: cut.id });
  } catch (e) {
    return json({ error: `buildThirdCut failed: ${(e as Error).message}` }, 500);
  }
});
