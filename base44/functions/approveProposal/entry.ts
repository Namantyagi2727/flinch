// approveProposal {studyId, oasisMessageId, approve, guardMessageId?} -> {proposalId, status, cutId?}
// The human ask-first step. Reads the Editor's edit_proposal JSON straight from the Oasis creative room,
// records it as an EditProposal with Brand Guard's verdict, and on approve creates the third cut
// (origin "editor", status "approved", next version) and tells the room. Approve is refused (409)
// unless Brand Guard passed this exact proposal. Signed-in studio users only.
import { createClientFromRequest } from "npm:@base44/sdk";
import { secrets } from "base44:runtime";
import { signedInUser } from "../../shared/auth.ts";
import { byId, isId, json, readBody, where, type Rec } from "../../shared/http.ts";
import { lastJsonBlock, messageText, OasisClient, OasisError } from "../../shared/oasis.ts";

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v) => typeof v === "string" && v.trim() !== "") : []);

Deno.serve(async (req: Request) => {
  try {
    const body = await readBody(req);
    if (!body || !isId(body.studyId) || !isId(body.oasisMessageId) || typeof body.approve !== "boolean") {
      return json({ error: "studyId, oasisMessageId and approve (true or false) are required" }, 400);
    }
    const base44 = createClientFromRequest(req);
    const user = await signedInUser(base44);
    if (!user) return json({ error: "Sign in to the studio to approve or reject a cut." }, 401);

    const db = base44.asServiceRole.entities;
    const study = await byId(db.Study, body.studyId);
    if (!study) return json({ error: "study not found" }, 404);
    if (!study.creativeRoomId) return json({ error: "study has no creativeRoomId" }, 400);

    const existing = (await where(db.EditProposal, { studyId: study.id })).find((p) => p.oasisMessageId === body.oasisMessageId);
    if (existing && existing.status !== "proposed") {
      return json({ error: `this proposal was already ${existing.status}`, proposalId: existing.id, cutId: existing.resultCutId ?? null }, 409);
    }

    const apiKey = await secrets.get("OASIS_API_KEY");
    if (!apiKey) return json({ error: "OASIS_API_KEY not set" }, 500);
    const oasis = new OasisClient(apiKey);
    const messages = await oasis.listMessages(study.creativeRoomId, { limit: 50 });
    const parsed = messages.map((m) => ({ id: String(m.id ?? ""), json: lastJsonBlock(messageText(m)) }));

    const proposalMsg = parsed.find((m) => m.id === body.oasisMessageId);
    if (!proposalMsg) return json({ error: "that message is not in the creative room's latest 50 messages" }, 404);
    const p = proposalMsg.json;
    if (!p || p.type !== "edit_proposal") return json({ error: "that message has no edit_proposal block" }, 400);

    // Brand Guard's verdict on this exact proposal: the named message, else the newest guard block that references it.
    const guards = parsed.filter((m) => m.json?.type === "guard");
    const guard = isId(body.guardMessageId)
      ? guards.find((m) => m.id === body.guardMessageId)
      : guards.filter((m) => String(m.json?.proposalRef ?? "") === body.oasisMessageId).pop();
    const verdict = guard?.json?.verdict === "pass" || guard?.json?.verdict === "flag" ? (guard.json.verdict as string) : null;
    const guardNotes = typeof guard?.json?.notes === "string" ? guard.json.notes : "";

    // The Editor may name shots by id or by label; only shots of this study are accepted.
    const shots = await where(db.Shot, { studyId: study.id });
    const shotIds: string[] = [];
    const unknown: string[] = [];
    for (const ref of strings(p.shotIds)) {
      const shot = shots.find((s) => s.id === ref) ?? shots.find((s) => String(s.label ?? "").toLowerCase() === ref.toLowerCase());
      if (shot) shotIds.push(shot.id);
      else unknown.push(ref);
    }
    if (unknown.length) return json({ error: `proposal uses shots not in this study: ${unknown.join(", ")}` }, 400);
    if (shotIds.length === 0) return json({ error: "proposal has no shots" }, 400);

    if (body.approve && verdict !== "pass") {
      return json({ error: verdict === "flag" ? `Brand Guard flagged this proposal: ${guardNotes || "no notes given"}` : "Brand Guard has not checked this proposal yet" }, 409);
    }

    const fields: Rec = {
      studyId: study.id,
      oasisMessageId: body.oasisMessageId,
      basedOnFindingIds: strings(p.basedOnFindings),
      shotIds,
      caption: typeof p.caption === "string" ? p.caption : "",
      keptLocked: strings(p.keptLocked),
      reason: typeof p.reason === "string" ? p.reason : "",
      guardNotes,
      status: body.approve ? "approved" : "rejected",
    };
    if (verdict) fields.guardVerdict = verdict;
    const proposal = existing ? await db.EditProposal.update(existing.id, fields) : await db.EditProposal.create(fields);
    const proposalId = String(proposal?.id ?? existing?.id);

    const tag = `[study:${study.id}]`;
    const editor = study.oasisAgents?.editor ? [String(study.oasisAgents.editor)] : [];
    if (!body.approve) {
      await oasis.postMessage(study.creativeRoomId, `${tag} REJECTED by ${user.name}: the proposed cut will not go to viewers.`, editor, `reject-${proposalId}`);
      return json({ proposalId, status: "rejected" });
    }

    const cuts = await where(db.Cut, { studyId: study.id });
    const version = Math.max(0, ...cuts.map((c) => Number(c.version) || 0)) + 1;
    const now = new Date().toISOString();
    const cut = await db.Cut.create({
      studyId: study.id,
      origin: "editor",
      name: "Third cut",
      version,
      shotIds,
      caption: fields.caption,
      status: "approved",
      approvedBy: user.name,
      approvedAt: now,
    });
    await db.Study.update(study.id, { thirdCutId: cut.id });
    await db.EditProposal.update(proposalId, { resultCutId: cut.id });
    await oasis.postMessage(
      study.creativeRoomId,
      `${tag} APPROVED by ${user.name}: third cut v${version} is created and will be tested on fresh viewers against the original.`,
      editor,
      `approve-${proposalId}`,
    );
    return json({ proposalId, status: "approved", cutId: cut.id });
  } catch (e) {
    if (e instanceof OasisError) return json({ error: `Oasis did not respond (${e.message}). Nothing was changed if this appeared before approval.` }, 502);
    return json({ error: `approveProposal failed: ${(e as Error).message}` }, 500);
  }
});
