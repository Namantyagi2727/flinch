// Oasis workspace setup and smoke test for Flinch.
// Needs OASIS_API_KEY in the environment. The key is never printed or written to disk.
//   node oasis/oasis.mjs setup <studyName>   create 3 teammates + creative room + follow-up room
//   node oasis/oasis.mjs sync                push oasis/prompts/*.md to the existing teammates
//   node oasis/oasis.mjs smoke               each teammate answers a message sent via REST
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = "https://api.joinoasis.com/api/v1";
const KEY = process.env.OASIS_API_KEY;
if (!KEY) {
  console.error("Set OASIS_API_KEY in this shell first.");
  process.exit(1);
}
const IDS = join(here, "ids.json"); // room ids and teammate UUIDs, not secret

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "X-API-Key": KEY, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}
const prompt = (name) => readFileSync(join(here, "prompts", name), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TEAM = [
  { key: "audience", name: "Audience", agent_role: "Reports what real viewers did and said", file: "audience.md" },
  { key: "editor", name: "Editor", agent_role: "Proposes third cuts from viewer evidence", file: "editor.md" },
  { key: "guard", name: "Brand Guard", agent_role: "Checks cuts against claims and locked elements", file: "brand-guard.md" },
];

async function setup(study = "Flinch study") {
  if (existsSync(IDS)) throw new Error("oasis/ids.json exists; use sync, or delete it to start again.");
  const org = (await api("GET", "/me/organization")).org_id;
  const oasisAgents = {};
  for (const t of TEAM) {
    const a = await api("POST", `/organizations/${org}/agents`, {
      name: t.name,
      agent_role: t.agent_role,
      system_prompt: prompt(t.file),
      response_style: "direct",
      composio_toolkits: [],
      composio_require_approval: true,
      enable_memory_recall: true,
    });
    oasisAgents[t.key] = a.agent_id;
  }
  const creative = await api("POST", `/organizations/${org}/rooms`, {
    name: `${study} · creative room`,
    description: "Creator, client, Audience, Editor and Brand Guard settle the cut.",
    agent_participants: Object.values(oasisAgents),
    visibility: "private",
  });
  const followup = await api("POST", `/organizations/${org}/rooms`, {
    name: `${study} · viewer follow-ups`,
    description: "Private. Audience asks each viewer one follow-up. Editor and Brand Guard are not here.",
    agent_participants: [oasisAgents.audience],
    visibility: "private",
  });
  const ids = { orgId: org, creativeRoomId: creative.id, followupRoomId: followup.id, oasisAgents };
  writeFileSync(IDS, JSON.stringify(ids, null, 2) + "\n");
  console.log(JSON.stringify(ids, null, 2));
}

async function sync() {
  const ids = JSON.parse(readFileSync(IDS, "utf8"));
  for (const t of TEAM) {
    await api("PUT", `/agents/${ids.oasisAgents[t.key]}`, { system_prompt: prompt(t.file) });
    console.log("updated", t.name);
  }
}

async function ask(roomId, agentId, content, waitSec = 120) {
  const sent = await api("POST", `/rooms/${roomId}/messages`, {
    content,
    mentions: [agentId],
    idempotency_key: `smoke-${Date.now()}-${agentId.slice(0, 8)}`,
  });
  const t0 = Date.now();
  while (Date.now() - t0 < waitSec * 1000) {
    await sleep(4000);
    const page = await api("GET", `/rooms/${roomId}/messages?limit=20`);
    const msgs = page.messages ?? page;
    const reply = msgs.find(
      (m) => m.id !== sent.id && new Date(m.sent_at) > new Date(sent.sent_at) && m.sender_type !== "human" && (m.content ?? "").trim(),
    );
    if (reply) return { sec: Math.round((Date.now() - t0) / 1000), reply };
  }
  return { sec: waitSec, reply: null };
}

async function smoke() {
  const ids = JSON.parse(readFileSync(IDS, "utf8"));
  const a = ids.oasisAgents;
  const tests = [
    ["Audience (follow-up room)", ids.followupRoomId, a.audience,
      '[study:smoke][session:smoke1] cut=Story open v1 watched=4s completed=false recall="someone holding a kid, I think" product="not sure, maybe a baby carrier"'],
    ["Editor (creative room)", ids.creativeRoomId, a.editor,
      "[study:smoke] Smoke test, no real data. Shots available: shot_a, shot_b, shot_c. Locked: music. Reply with an edit_proposal in the required format."],
    ["Brand Guard (creative room)", ids.creativeRoomId, a.guard,
      '[study:smoke] Smoke test. Check this proposal (ref smoke-msg): shots shot_a, shot_b, caption "never bend down again", keptLocked ["music"]. Reply in the required format.'],
  ];
  let ok = true;
  for (const [label, room, agent, text] of tests) {
    const { sec, reply } = await ask(room, agent, text);
    if (!reply) { ok = false; console.log(`FAIL ${label}: no reply in ${sec}s`); continue; }
    console.log(`OK   ${label}: ${sec}s (sender_type=${reply.sender_type})\n${reply.content}\n`);
  }
  process.exit(ok ? 0 : 1);
}

const [cmd, ...rest] = process.argv.slice(2);
const run = { setup: () => setup(rest.join(" ") || undefined), sync, smoke }[cmd];
if (!run) { console.error("usage: node oasis/oasis.mjs setup <studyName> | sync | smoke"); process.exit(1); }
run().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
