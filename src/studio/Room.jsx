import React, { useEffect, useRef, useState } from "react";
import { call } from "../api.js";
import { clock, prose, roleOf, ROLE_NAMES, ROLE_ORDER } from "./roomUtil.js";

// Research room: a live window onto the Oasis room. Six AI teammates hand work to each other; a person approves.

export default function Room({ brief, formats, reload }) {
  const [messages, setMessages] = useState(null);
  const [feedError, setFeedError] = useState("");
  const [actionError, setActionError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState("");
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState([]);
  const [manual, setManual] = useState({ formatName: "", text: "", changes: "", links: "" });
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

  return (
    <div className="grid2" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(270px, 1fr)", alignItems: "start" }}>
      <div className="card">
        <div className="spread">
          <h2>Research room</h2>
          <span className={`tag ${feedError ? "hot" : "ok"}`}>{feedError ? "Not connected" : "Live from Oasis"}</span>
        </div>
        <p className="note">Signal Analyst → Scene Reader → Researcher → Format Strategist → Brand Guard → Scorer → a person approves.</p>
        {feedError ? <div className="error" role="alert">{feedError} Trying again every few seconds.</div> : null}
        {messages === null && !feedError ? <p className="note">Connecting to the room…</p> : null}
        {messages?.length === 0 ? <p className="note" style={{ margin: "0.8rem 0" }}>Nothing in the room for this brief yet. Send the engagement table to start the research.</p> : null}
        <div style={{ marginTop: "1rem" }}>
          {(messages || []).map((m) => {
            const role = roleOf(m);
            const isRec = role === "scorer" && !m.ack && (m.json?.type === "recommendation" || (m.text.length > 200 && /recommend/i.test(m.text)));
            return (
              <div className={`msg ${role || "human"}`} key={m.id}>
                <span className="who">{role ? ROLE_NAMES[role] : m.from && !/^(human|user|api)$/i.test(m.from) ? m.from : "Flinch app / team"}</span>
                <span className="when">{clock(m.createdAt)}</span>
                <div className="text">{prose(m.text) || "(structured block only)"}</div>
                {m.json ? <details><summary className="note" style={{ cursor: "pointer" }}>Structured block: {String(m.json.type || "data")}</summary><pre className="mono" style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(m.json, null, 2)}</pre></details> : null}
                {(m.links || []).length && role ? <p className="note">Sources: {m.links.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>{new URL(u).hostname}</a>)}</p> : null}
                {isRec ? (
                  <div className="block">
                    <span className="tag ok">Recommendation{m.json?.format ? `: ${m.json.format}` : ""}</span>
                    <div className="row" style={{ marginTop: "0.6rem" }}>
                      <button className="btn hot small" disabled={Boolean(busy)} onClick={() => decide(m, true)}>{busy === `approve-${m.id}` ? "Approving…" : "Approve"}</button>
                      <button className="btn ghost small" disabled={Boolean(busy)} onClick={() => decide(m, false)}>{busy === `reject-${m.id}` ? "Rejecting…" : "Reject"}</button>
                    </div>
                    <p className="note" style={{ marginTop: "0.4rem" }}>Nothing counts as the recommendation until a person approves it here.</p>
                  </div>
                ) : null}
              </div>
            );
          })}
          <div ref={bottom} />
        </div>
      </div>

      <div style={{ position: "sticky", top: "1rem" }}>
        {actionError ? <div className="error" role="alert">{actionError}</div> : null}
        {ok ? <div className="okmsg" role="status">{ok}</div> : null}
        <div className="card">
          <h3>1. Send the results to the room</h3>
          <p className="note" style={{ margin: "0.3rem 0 0.6rem" }}>Posts engagement per second, flinch moments, scores and each format's shots, and hands it to the Signal Analyst.</p>
          <button className="btn small" disabled={Boolean(busy)} onClick={() => act("table", () => call("roomPostEngagement", { briefId: brief.id }), "Engagement table sent. The Signal Analyst starts the chain.")}>{busy === "table" ? "Sending…" : "Send engagement table"}</button>
        </div>
        <div className="card">
          <h3>2. Keep the chain moving</h3>
          <p className="note" style={{ margin: "0.3rem 0 0.6rem" }}>Teammates hand off to each other. If one doesn't pick up, hand it over yourself.</p>
          <div className="row">
            {ROLE_ORDER.map((r) => (
              <button key={r} className={`btn small ${r === next ? "" : "ghost"}`} disabled={Boolean(busy)} onClick={() => act(`nudge-${r}`, () => call("roomSay", { briefId: brief.id, text: `${ROLE_NAMES[r]}, it's your turn. Work from the messages above and hand to the next teammate when you're done.`, mentions: [r] }), `Handed to ${ROLE_NAMES[r]}.`)}>
                {busy === `nudge-${r}` ? "…" : `${spoken.has(r) ? "✓ " : working.has(r) ? "… " : ""}${ROLE_NAMES[r]}`}
              </button>
            ))}
          </div>
        </div>
        <form className="card" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return setActionError("Type a message first."); act("say", async () => { await call("roomSay", { briefId: brief.id, text: text.trim(), mentions }); setText(""); }, "Sent to the room."); }}>
          <h3>Say something</h3>
          <div className="row" style={{ margin: "0.5rem 0", gap: "0.3rem 0.8rem" }}>
            {ROLE_ORDER.map((r) => <label key={r} className="row" style={{ gap: "0.25rem", fontSize: "0.85rem" }}><input type="checkbox" checked={mentions.includes(r)} onChange={(e) => setMentions(e.target.checked ? [...mentions, r] : mentions.filter((q) => q !== r))} />{ROLE_NAMES[r]}</label>)}
          </div>
          <textarea value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="Researcher, what explains the drop at second 2 of Logo-first?" />
          <button className="btn small" style={{ marginTop: "0.5rem" }} disabled={Boolean(busy)}>{busy === "say" ? "Sending…" : "Send to room"}</button>
        </form>
        <details className="card">
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>If the connection to Oasis is down</summary>
          <p className="note" style={{ margin: "0.5rem 0" }}>Paste the Scorer's recommendation from the Oasis room. It is stored and shown as "transferred by hand".</p>
          <label className="field"><span>Recommended format</span><select value={manual.formatName} onChange={(e) => setManual({ ...manual, formatName: e.target.value })}><option value="">Choose…</option>{formats.map((f) => <option key={f.id} value={f.name}>{f.name}</option>)}</select></label>
          <label className="field"><span>Scorer's message</span><textarea value={manual.text} onChange={(e) => setManual({ ...manual, text: e.target.value })} /></label>
          <label className="field"><span>Proposed changes (one per line)</span><textarea value={manual.changes} onChange={(e) => setManual({ ...manual, changes: e.target.value })} /></label>
          <label className="field"><span>Research links (one per line)</span><textarea value={manual.links} onChange={(e) => setManual({ ...manual, links: e.target.value })} /></label>
          <div className="row"><button type="button" className="btn hot small" disabled={Boolean(busy)} onClick={() => byHand(true)}>Approve</button><button type="button" className="btn ghost small" disabled={Boolean(busy)} onClick={() => byHand(false)}>Reject</button></div>
        </details>
      </div>
    </div>
  );
}
