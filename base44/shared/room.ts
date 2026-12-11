// Common setup for the Oasis room functions: signed-in user, brief, room id and an Oasis client.
import { secrets } from "base44:runtime";
import { signedInUser } from "./auth.ts";
import { byId, isId, json, readBody } from "./http.ts";
import { OasisClient } from "./oasis.ts";

// deno-lint-ignore no-explicit-any
export async function roomContext(req: Request, base44: any) {
  const body = await readBody(req);
  if (!body || !isId(body.briefId)) return { fail: json({ error: "briefId is required" }, 400) };
  const user = await signedInUser(base44);
  if (!user) return { fail: json({ error: "Sign in to use the room." }, 401) };
  const db = base44.asServiceRole.entities;
  const brief = await byId(db.Brief, body.briefId);
  if (!brief) return { fail: json({ error: "brief not found" }, 404) };
  if (!brief.oasisRoomId) return { fail: json({ error: "This brief has no Oasis room id yet. Add it on the Brief page." }, 400) };
  const apiKey = await secrets.get("OASIS_API_KEY");
  if (!apiKey) return { fail: json({ error: "OASIS_API_KEY is not set in Base44 secrets." }, 500) };
  return { body, user, db, brief, oasis: new OasisClient(apiKey) };
}
