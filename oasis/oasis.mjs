// Oasis workspace setup and smoke test for Flinch (final spec, docs/SPEC-FINAL.md section 8).
// One room, six teammates, one human approver.
// Needs OASIS_API_KEY in the environment. The key is never printed or written to disk.
//   node oasis/oasis.mjs setup [roomName]  create or adopt the six teammates and the room
//   node oasis/oasis.mjs sync              push oasis/prompts/*.md to the existing teammates
//   node oasis/oasis.mjs smoke             every teammate answers a message sent via REST
//   node oasis/oasis.mjs post <file.json>  post an engagement table and mention Signal Analyst
//   node oasis/oasis.mjs read [n]          print the last n room messages
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = "https://api.joinoasis.com/api/v1";

// The key comes from the environment, or from .env at the repo root (gitignored).
// It is never printed, logged or written anywhere else.
function keyFromEnvFile() {
  const file = join(here, "..", ".env");
  if (!existsSync(file)) return undefined;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*OASIS_API_KEY\s*=\s*(.*)\s*$/.exec(line);
    if (m) return m[1].replace(/^['"]|['"]$/g, "").trim();
  }
  return undefined;
}
const KEY = process.env.OASIS_API_KEY || keyFromEnvFile();
if (!KEY) {
  console.error("No Oasis key. Put OASIS_API_KEY in .env at the repo root, or in this shell.");
  process.exit(1);
}
const IDS = join(here, "ids.json"); // room id and teammate UUIDs, not secret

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

// Order matters: this is the hand-off order in the room.
const TEAM = [
  { key: "signal", name: "Signal Analyst", role: "Finds the flinch moments", file: "signal-analyst.md" },
  { key: "scene", name: "Scene Reader", role: "Says what was playing at that second", file: "scene-reader.md" },
  { key: "researcher", name: "Researcher", role: "Finds research that could explain it", file: "researcher.md" },
  { key: "strategist", name: "Format Strategist", role: "Proposes format changes", file: "format-strategist.md" },
  { key: "guard", name: "Brand Guard", role: "Checks changes against the brand rules", file: "brand-guard.md" },
  { key: "scorer", name: "Scorer", role: "Ranks formats and recommends one", file: "scorer.md" },
];

// Safe to re-run whoever made the workspace: anything already there by name is adopted.
async function setup(roomName = "Flinch study room") {
  const org = (await api("GET", "/me/organization")).org_id;
  const existing = await api("GET", `/organizations/${org}/agents`);
  const agentList = existing.agents ?? existing;
  const agents = {};

  for (const t of TEAM) {
    const found = agentList.find((a) => (a.name ?? "").trim().toLowerCase() === t.name.toLowerCase());
    const body = {
      name: t.name,
      agent_role: t.role,
      system_prompt: prompt(t.file),
      response_style: "direct",
      composio_require_approval: true,
      enable_memory_recall: true,
    };
    if (found) {
      await api("PUT", `/agents/${found.agent_id}`, body);
      agents[t.key] = found.agent_id;
      console.error(`adopted ${t.name}`);
    } else {
      const made = await api("POST", `/organizations/${org}/agents`, { ...body, composio_toolkits: [] });
      agents[t.key] = made.agent_id;
      console.error(`created ${t.name}`);
    }
  }

  const rooms = await api("GET", `/organizations/${org}/rooms`);
  const roomList = rooms.rooms ?? rooms;
  const found = roomList.find((r) => (r.name ?? "").trim().toLowerCase() === roomName.toLowerCase());
  let roomId;
  if (found) {
    roomId = found.id;
    console.error(`adopted room ${roomName}`);
    // There is no REST endpoint to add a teammate to a room after it exists.
    const missing = Object.entries(agents).filter(([, id]) => !(found.agent_participants ?? []).includes(id));
    if (missing.length) {
      console.error(`  WARNING: add these to "${roomName}" in the Oasis UI: ${missing.map(([k]) => k).join(", ")}`);
    }
  } else {
    const made = await api("POST", `/organizations/${org}/rooms`, {
      name: roomName,
      description: "Flinch: six teammates study every flinch moment and recommend a format. A person approves.",
      agent_participants: Object.values(agents),
      visibility: "private",
    });
    roomId = made.id;
    console.error(`created room ${roomName}`);
  }

  const ids = { orgId: org, roomId, agents };
  writeFileSync(IDS, JSON.stringify(ids, null, 2) + "\n");
  console.log(JSON.stringify(ids, null, 2));
}

async function sync() {
  const ids = JSON.parse(readFileSync(IDS, "utf8"));
  for (const t of TEAM) {
    await api("PUT", `/agents/${ids.agents[t.key]}`, { system_prompt: prompt(t.file) });
    console.log("updated", t.name);
  }
}

// There is no "after" cursor on the messages endpoint. Do NOT compare timestamps against the
// POST response: its date field is not guaranteed, and one undefined makes every comparison
// false, so replies arrive and are never seen. Snapshot the message ids first and look for an
// agent message that is not in that set.
// A teammate usually answers twice: a one-line acknowledgement within seconds ("Pulling that
// one now"), then the real answer up to a couple of minutes later. Teammates also answer out
// of order, so a message that lands while we wait may belong to someone asked earlier. Match
// on sender_id, and keep waiting through the acknowledgement for a substantive answer.
const isAck = (text) => text.length < 140 && !text.includes("```");

async function ask(roomId, agentId, content, waitSec = 240) {
  const before = await api("GET", `/rooms/${roomId}/messages?limit=50`);
  const seen = new Set((before.messages ?? before).map((m) => m.id));

  await api("POST", `/rooms/${roomId}/messages`, {
    content,
    mentions: [agentId],
    idempotency_key: `flinch-${Date.now()}-${agentId.slice(0, 8)}`,
  });

  const t0 = Date.now();
  let ack = null;
  while (Date.now() - t0 < waitSec * 1000) {
    await sleep(4000);
    let page;
    try {
      page = await api("GET", `/rooms/${roomId}/messages?limit=50`);
    } catch (e) {
      // The API returns the odd 502; a hiccup is not an answer.
      console.error(`  (retrying after ${String(e.message ?? e).slice(0, 60)})`);
      continue;
    }
    const mine = (page.messages ?? page).filter(
      (m) => !seen.has(m.id) && m.sender_type === "agent" && m.sender_id === agentId
        && (m.content ?? "").trim(),
    );
    const real = mine.find((m) => !isAck(m.content.trim()));
    if (real) return { sec: Math.round((Date.now() - t0) / 1000), reply: real, ack };
    if (mine.length) ack = mine[0];
  }
  return { sec: waitSec, reply: null, ack };
}

const SAMPLE = {
  study: "smoke",
  testers: 3,
  formats: [
    { format: "Logo-first", finishRate: 0.33, engagementPerSecond: [62, 58, 40, 22, 20, 18] },
    { format: "Problem-first", finishRate: 1.0, engagementPerSecond: [70, 74, 76, 55, 72, 71] },
  ],
};

async function smoke() {
  const ids = JSON.parse(readFileSync(IDS, "utf8"));
  const tests = [
    ["Signal Analyst", ids.agents.signal,
      "[study:smoke] Smoke test, three testers only. Engagement table follows; list the flinch moments.\n```json\n" + JSON.stringify(SAMPLE) + "\n```"],
    ["Scene Reader", ids.agents.scene,
      '[study:smoke] Smoke test. Moment: Problem-first, second 3, direction down, size 21, testers 3. Say what was on screen.'],
    ["Researcher", ids.agents.researcher,
      '[study:smoke] Smoke test. Moment: Problem-first, second 3, attention dropped on the cut into the middle shot. Find research that could explain it, with links, or say you found none.'],
    ["Format Strategist", ids.agents.strategist,
      '[study:smoke] Smoke test. Using that moment, propose a change to Problem-first in the required format.'],
    ["Brand Guard", ids.agents.guard,
      '[study:smoke] Smoke test. Check this proposed line for Problem-first shot 3: "the only bottle that never leaks". Reply in the required format.'],
    ["Scorer", ids.agents.scorer,
      "[study:smoke] Smoke test, three testers. Rank these and recommend one.\n```json\n" + JSON.stringify(SAMPLE) + "\n```"],
  ];
  let ok = true;
  for (const [label, agent, text] of tests) {
    if (!agent) { ok = false; console.log(`FAIL ${label}: no agent id in ids.json`); continue; }
    const { sec, reply, ack } = await ask(ids.roomId, agent, text);
    if (!reply) {
      ok = false;
      console.log(ack
        ? `FAIL ${label}: acknowledged ("${ack.content.trim().slice(0, 60)}") but no answer in ${sec}s\n`
        : `FAIL ${label}: no reply at all in ${sec}s\n`);
      continue;
    }
    console.log(`OK   ${label}: ${sec}s\n${(reply.content ?? "").slice(0, 700)}\n`);
  }
  console.log(ok ? "all six answered" : "some teammates did not answer");
  process.exit(ok ? 0 : 1);
}

// Post a real engagement table (the file the backend produces) and start the room.
async function post(file) {
  const ids = JSON.parse(readFileSync(IDS, "utf8"));
  const table = JSON.parse(readFileSync(file, "utf8"));
  const sent = await api("POST", `/rooms/${ids.roomId}/messages`, {
    content: `[study:${table.study ?? "flinch"}] Engagement per second by format, ${table.testers ?? "?"} testers. Signal Analyst, list the flinch moments.\n\`\`\`json\n${JSON.stringify(table)}\n\`\`\``,
    mentions: [ids.agents.signal],
    idempotency_key: `table-${table.study ?? "flinch"}-${Date.now()}`,
  });
  console.log(JSON.stringify({ posted: sent.id, roomId: ids.roomId }, null, 2));
}

async function read(n = "20") {
  const ids = JSON.parse(readFileSync(IDS, "utf8"));
  const page = await api("GET", `/rooms/${ids.roomId}/messages?limit=${Number(n)}`);
  const msgs = (page.messages ?? page).slice().reverse();
  for (const m of msgs) {
    console.log(`--- ${m.sender_type} ${m.sent_at}\n${(m.content ?? "").slice(0, 1500)}\n`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
const run = {
  setup: () => setup(rest.join(" ") || undefined),
  sync,
  smoke,
  post: () => post(rest[0]),
  read: () => read(rest[0]),
}[cmd];
if (!run) {
  console.error("usage: node oasis/oasis.mjs setup [roomName] | sync | smoke | post <table.json> | read [n]");
  process.exit(1);
}
run().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
