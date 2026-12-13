import React, { useEffect, useRef, useState } from "react";
import { call } from "../api.js";
import "./research.css";
import { clock, prose, roleOf, ROLE_NAMES, ROLE_ORDER } from "./roomUtil.js";

const links = (m) => (m.links || []).map((u) => { try { const url = new URL(u); const seg = url.pathname.split("/").filter(Boolean)[0] || ""; return { u, host: url.hostname.replace(/^www\./, ""), hint: seg ? `/${seg.length > 22 ? `${seg.slice(0, 22)}…` : seg}` : "" }; } catch { return null; } }).filter(Boolean);
// Defined at module level so open/expanded state survives the feed refresh.
const Sources = ({ m }) => (links(m).length ? <ul className="rr-sources">{links(m).map(({ u, host, hint }) => <li key={u}><a href={u} title={u} target="_blank" rel="noreferrer">{host}<span className="rr-linkhint">{hint}</span></a></li>)}</ul> : null);
const Raw = ({ m }) => (
  <details className="rr-raw">
    <summary>{m.json ? `Structured block: ${String(m.json.type || "data")}` : "Full message"}</summary>
    <pre className="mono">{m.json ? JSON.stringify(m.json, null, 2) : m.text}</pre>
  </details>
);
// Long findings are clamped to about six lines until opened.
const Prose = ({ text }) => {
  const [open, setOpen] = useState(false);
  const long = text.length > 420 || text.split("\n").length > 6;
  return (
    <>
      <p className={`rr-prose ${long && !open ? "is-clamped" : ""}`}>{text}</p>
      {long ? <button type="button" className="rr-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show more"}</button> : null}
    </>
  );
};

// Research room: a live window onto the Oasis room. Six AI teammates hand work to each other; a person approves.

// A hand-over used to say "work from the messages above". That is a pointer, not the facts, and it is why the
// Scorer kept answering "I lost track of this one and couldn't finish it" - it could not rebuild the thread it
// was pointed at, and the last step of the chain was the one that failed in front of people. A teammate given
// the whole picture in the message it is woken by answers first time, so the hand-over now carries the numbers,
// the shot lists and the rules, and says in as many words that nothing earlier is needed.
const fmt1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const shotLine = (s, i) => `  shot ${i + 1}: "${s.line}" over ${s.assetLabel || s.assetKind || "the logo"}`;

function handoverBrief(brief, data, role) {
  const formats = (data?.formats || []).filter((f) => f.testers > 0);
  const lines = [];
  lines.push(`[brief:${brief.id}] ${ROLE_NAMES[role]}, it is your turn.`);
  lines.push("");
  lines.push("EVERYTHING YOU NEED IS IN THIS MESSAGE. You do not need anything from earlier in the room, and you should not wait for it. If something you need is genuinely missing, say exactly what is missing and answer with what you do have.");
  lines.push("");
  lines.push(`PRODUCT: ${brief.product || "unnamed"}. BENEFIT: ${brief.benefit || "not given"}. AUDIENCE: ${brief.audience || "not given"}. CALL TO ACTION: ${brief.cta || "not given"}.`);
  const rules = (brief.brandRules || []).filter(Boolean);
  if (rules.length) lines.push(`BRAND RULES, which every line you propose must obey: ${rules.join(" | ")}`);
  lines.push("");
  if (!formats.length) {
    lines.push("MEASURED RESULTS: none yet. No tester has finished with a camera, so there is nothing to read. Say that plainly rather than guessing.");
  } else {
    lines.push(`MEASURED RESULTS, ${data.testers?.completed ?? formats[0]?.testers ?? 0} testers completed. Format score = average engagement across the six seconds x share who watched to the end. These come from the backend: do not recompute them.`);
    formats.forEach((f, i) => {
      lines.push(`${i + 1}. ${f.name}: score ${fmt1(f.score)}, average engagement ${fmt1(f.avgEngagement)}, finished ${Math.round((f.finishedShare || 0) * 100)}%, ${f.testers} testers with camera, flinch moments ${f.moments?.length ? f.moments.map((m) => `${m.second}s`).join(" ") : "none"}`);
      (f.shots || []).forEach((s, j) => lines.push(shotLine(s, j)));
    });
    const moments = formats.flatMap((f) => (f.moments || []).map((m) => ({ f, m })));
    if (moments.length) {
      lines.push("");
      lines.push("FLINCH MOMENTS IN DETAIL:");
      moments.forEach(({ f, m }) => {
        const p = (f.perSecond || []).find((x) => x.second === m.second);
        lines.push(`  ${f.name} at ${m.second}s: engagement ${p ? fmt1(p.engagement) : "not given"}${p?.awayShare != null ? `, ${Math.round(p.awayShare * 100)}% looked away or swiped` : ""}.`);
      });
    }
  }
  lines.push("");
  lines.push("Post your FULL answer as a message in the main room, in reply to this one. Do not leave the substance in a thread: the Flinch app reads the main room, so a pointer shows the person nothing. Then hand to the next teammate.");
  return lines.join("\n");
}

export default function Room({ brief, formats, reload }) {
  const [messages, setMessages] = useState(null);
  const [feedError, setFeedError] = useState("");
  const [connected, setConnected] = useState(false); // true only after a roomFeed call has succeeded
  const [actionError, setActionError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState("");
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState([]);
  const [manual, setManual] = useState({ formatName: "", text: "", changes: "", links: "" });
  const [decided, setDecided] = useState(null);
  const bottom = useRef(null);
  const count = useRef(0);

  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const r = await call("roomFeed", { briefId: brief.id });
        if (stop) return;
        setMessages(r.messages || []);
        setConnected(true);
        setFeedError("");
      } catch (e) {
        if (stop) return;
        setFeedError(e.message);
      }
      timer = setTimeout(tick, 4000);
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [brief.id]);

  useEffect(() => {
    if (messages && messages.length > count.current) bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    count.current = messages?.length || 0;
  }, [messages]);

  const act = async (key, fn, done) => {
    if (busy) return;
    setBusy(key);
    setActionError("");
    setOk("");
    try {
      await fn();
      setOk(done);
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy("");
    }
  };

  const spoken = new Set((messages || []).filter((m) => !m.ack).map(roleOf).filter(Boolean));
  const working = new Set((messages || []).filter((m) => m.ack).map(roleOf).filter((r) => r && !spoken.has(r)));
  const next = ROLE_ORDER.find((r) => !spoken.has(r));
  const decide = (m, approve) => {
    if (!approve && !window.confirm("Reject this recommendation?")) return;
    act(`${approve ? "approve" : "reject"}-${m.id}`, async () => {
      await call("recommend", { briefId: brief.id, approve, oasisMessageId: m.id });
      setDecided({ id: m.id, approve, at: new Date().toISOString() });
      await reload();
    }, approve ? "Approved. The recommendation is on the dashboard and the room has been told." : "Rejected. The room has been told.");
  };
  const byHand = (approve) => {
    if (!manual.formatName) return setActionError("Choose the format the Scorer recommended.");
    if (!manual.text.trim()) return setActionError("Paste the Scorer's recommendation text.");
    act("manual", async () => {
      await call("recommend", { briefId: brief.id, approve, manual: { formatName: manual.formatName, text: manual.text.trim(), changes: manual.changes.split("\n").map((s) => s.trim()).filter(Boolean), links: manual.links.split(/\s+/).filter((s) => /^https?:\/\//.test(s)) } });
      await reload();
    }, "Saved. It is labelled \"transferred by hand\" on the dashboard.");
  };

  const isRecMsg = (m) => roleOf(m) === "scorer" && !m.ack && (m.json?.type === "recommendation" || (m.text.length > 200 && /recommend/i.test(m.text)));
  const recMsg = [...(messages || [])].reverse().find(isRecMsg);
  const briefRec = brief?.recommendation && brief.recommendation.status ? brief.recommendation : null;
  const decision = briefRec ? { approve: briefRec.status === "approved", who: briefRec.approver, at: briefRec.approvedAt } : decided && recMsg && decided.id === recMsg.id ? { approve: decided.approve, who: "", at: decided.at } : brief?.status === "approved" ? { approve: true, who: "", at: "" } : null;
  // A teammate whose latest message says it could not finish is shown as failed, not as working.
  const gaveUp = (m) => /couldn'?t finish|lost track|send it again/i.test(m.text || "");
  const failed = new Set(ROLE_ORDER.filter((r) => { const last = [...(messages || [])].reverse().find((m) => roleOf(m) === r); return last && !spoken.has(r) && gaveUp(last); }));
  const stageStatus = (r) => (spoken.has(r) ? "Answered" : failed.has(r) ? "Could not finish (Oasis error)" : working.has(r) ? "Acknowledged, working" : "Waiting");
  const stageCls = (r) => (spoken.has(r) ? "done" : failed.has(r) ? "rej" : working.has(r) ? "work" : "wait");
  const humanName = (m) => (m.from && !/^(human|user|api)$/i.test(m.from) ? m.from : "Flinch app / team");
  const recJson = recMsg?.json || {};
  const recChanges = Array.isArray(recJson.changes) ? recJson.changes : Array.isArray(recJson.proposed_changes) ? recJson.proposed_changes : [];
  const recWhy = recJson.rationale || recJson.reason || recJson.why || "";

  return (
    <div className="rr">
      <header className="rr-head">
        <div>
          <h2 className="rr-title">Research room</h2>
          <p className="rr-sub">Six AI teammates in Oasis hand work to each other. A person approves.</p>
        </div>
        <div className="rr-headact">
          <span className={`rr-conn ${feedError ? "bad" : connected ? "good" : ""}`} role="status">{feedError ? (connected ? "Connection lost · retrying" : "Not connected") : connected ? "Live from Oasis · refreshing" : "Connecting…"}</span>
          <button className="btn hot" disabled={Boolean(busy)} onClick={() => act("table", () => call("roomPostEngagement", { briefId: brief.id }), "Engagement table sent. The Signal Analyst starts the chain.")}>{busy === "table" ? "Sending…" : "Send engagement table"}</button>
        </div>
      </header>
      <p className="rr-hint">Posts engagement per second, flinch moments, scores and each format's shots, and hands it to the Signal Analyst.</p>
      {actionError ? <div className="error" role="alert">{actionError}</div> : null}
      {ok ? <div className="okmsg" role="status">{ok}</div> : null}
      {feedError ? <div className="error" role="alert">{feedError} Trying again every few seconds.</div> : null}

      <ol className="rr-pipe" aria-label="Research pipeline">
        {ROLE_ORDER.map((r, i) => (
          <li key={r} className={`rr-stage ${stageCls(r)} ${r === next ? "next" : ""}`}>
            <span className="rr-num">{i + 1}</span>
            <span className="rr-sname">{ROLE_NAMES[r]}</span>
            <span className="rr-sstat">{stageStatus(r)}</span>
            <button className="btn ghost small" disabled={Boolean(busy)} onClick={() => act(`nudge-${r}`, async () => {
              // Read the numbers at the moment of the hand-over rather than polling for them: the dashboard
              // already polls engagement, and Base44 rate-limits entity_list per caller.
              let data = null;
              try { data = await call("engagement", { briefId: brief.id }); } catch { /* send what we have */ }
              await call("roomSay", { briefId: brief.id, text: handoverBrief(brief, data, r), mentions: [r] });
            }, `Handed to ${ROLE_NAMES[r]}, with the results in the message.`)}>
              {busy === `nudge-${r}` ? "Handing over…" : spoken.has(r) ? "Hand over again" : "Hand over"}
            </button>
          </li>
        ))}
        <li className={`rr-stage human ${decision ? (decision.approve ? "done" : "rej") : "wait"}`}>
          <span className="rr-num">7</span>
          <span className="rr-sname">Human approval</span>
          <span className="rr-sstat">{decision ? (decision.approve ? `Approved${decision.who ? ` by ${decision.who}` : ""}` : `Rejected${decision.who ? ` by ${decision.who}` : ""}`) : "Pending"}</span>
        </li>
      </ol>

      <div className="rr-cols">
        <section className="rr-main">
          <div className="rr-panel rr-rec" aria-live="polite">
            <h3 className="rr-h">Recommendation for approval</h3>
            {!recMsg ? <p className="rr-empty">No recommendation yet. The Scorer posts one after Brand Guard. Nothing counts until a person approves it here.</p> : (
              <>
                <p className="rr-recfmt"><span className="rr-label">Recommended format</span>{recJson.format || recJson.formatName || "See the Scorer's message"}</p>
                <p className="rr-prose">{recWhy || prose(recMsg.text) || "(structured block only)"}</p>
                {recChanges.length ? <><span className="rr-label">Proposed changes</span><ul className="rr-list">{recChanges.map((c, i) => <li key={i}>{typeof c === "string" ? c : JSON.stringify(c)}</li>)}</ul></> : null}
                {links(recMsg).length ? <><span className="rr-label">Sources</span><Sources m={recMsg} /></> : null}
                <Raw m={recMsg} />
                {decision ? (
                  <p className={`rr-decision ${decision.approve ? "ok" : "no"}`}>{decision.approve ? "Approved" : "Rejected"}{decision.who ? ` by ${decision.who}` : " by a person in this session"}{decision.at ? ` on ${new Date(decision.at).toLocaleString()}` : ""}.</p>
                ) : (
                  <div className="rr-actions">
                    <button className="btn hot" disabled={Boolean(busy)} onClick={() => decide(recMsg, true)}>{busy === `approve-${recMsg.id}` ? "Approving…" : "Approve"}</button>
                    <button className="btn ghost" disabled={Boolean(busy)} onClick={() => decide(recMsg, false)}>{busy === `reject-${recMsg.id}` ? "Rejecting…" : "Reject"}</button>
                  </div>
                )}
              </>
            )}
          </div>

          <h3 className="rr-h">Findings</h3>
          {messages === null && !feedError ? <p className="rr-empty">Connecting to the room…</p> : null}
          {messages?.length === 0 ? <p className="rr-empty">Nothing in the room for this brief yet. Send the engagement table to start the research.</p> : null}
          <ol className="rr-feed">
            {(messages || []).map((m) => {
              const role = roleOf(m);
              if (role && m.ack) return <li key={m.id} className="rr-ack"><span className="rr-who">{ROLE_NAMES[role]}</span> <span className="rr-when">{clock(m.createdAt)}</span> acknowledged: {prose(m.text) || "on it"}</li>;
              return (
                <li key={m.id} className={`rr-entry ${role ? "ai" : "person"}`}>
                  <div className="rr-ehead"><span className="rr-who">{role ? ROLE_NAMES[role] : humanName(m)}</span><span className="rr-kind">{role ? "Teammate" : "Person"}</span><span className="rr-when">{clock(m.createdAt)}</span></div>
                  <Prose text={prose(m.text) || "(structured block only)"} />
                  {role ? <Sources m={m} /> : null}
                  {m.json ? <Raw m={m} /> : null}
                </li>
              );
            })}
          </ol>
          <div ref={bottom} />
        </section>

        <aside className="rr-side">
          <details className="rr-adv">
            <summary>Advanced: say something to the room</summary>
            <form onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return setActionError("Type a message first."); act("say", async () => { await call("roomSay", { briefId: brief.id, text: text.trim(), mentions }); setText(""); }, "Sent to the room."); }}>
              <div className="rr-checks">
                {ROLE_ORDER.map((r) => <label key={r}><input type="checkbox" checked={mentions.includes(r)} onChange={(e) => setMentions(e.target.checked ? [...mentions, r] : mentions.filter((q) => q !== r))} />{ROLE_NAMES[r]}</label>)}
              </div>
              <textarea value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="Researcher, what explains the drop at second 2 of Logo-first?" />
              <button className="btn small" style={{ marginTop: 8 }} disabled={Boolean(busy)}>{busy === "say" ? "Sending…" : "Send to room"}</button>
            </form>
          </details>
          <details className="rr-adv">
            <summary>Advanced: if the connection to Oasis is down</summary>
            <p className="rr-hint">Paste the Scorer's recommendation from the Oasis room. It is stored and shown as "transferred by hand".</p>
            <label className="field"><span>Recommended format</span><select value={manual.formatName} onChange={(e) => setManual({ ...manual, formatName: e.target.value })}><option value="">Choose…</option>{formats.map((f) => <option key={f.id} value={f.name}>{f.name}</option>)}</select></label>
            <label className="field"><span>Scorer's message</span><textarea value={manual.text} onChange={(e) => setManual({ ...manual, text: e.target.value })} /></label>
            <label className="field"><span>Proposed changes (one per line)</span><textarea value={manual.changes} onChange={(e) => setManual({ ...manual, changes: e.target.value })} /></label>
            <label className="field"><span>Research links (one per line)</span><textarea value={manual.links} onChange={(e) => setManual({ ...manual, links: e.target.value })} /></label>
            <div className="row"><button type="button" className="btn hot small" disabled={Boolean(busy)} onClick={() => byHand(true)}>Approve</button><button type="button" className="btn ghost small" disabled={Boolean(busy)} onClick={() => byHand(false)}>Reject</button></div>
          </details>
        </aside>
      </div>
    </div>
  );
}
