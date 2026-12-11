import React, { useEffect, useRef, useState } from "react";
import { call } from "../api.js";

// Room: a live window onto the Oasis creative room. Teammates' JSON blocks become cards; people can challenge,
// talk, post the round summary, and approve or reject a proposed cut.

const ROLE_LABEL = { audience: "Audience", editor: "Editor", guard: "Brand Guard", human: "Team" };

function roleOf(m) {
  const t = m.json?.type;
  if (t === "finding") return "audience";
  if (t === "edit_proposal") return "editor";
  if (t === "guard") return "guard";
  const from = String(m.from || "").toLowerCase();
  if (from.includes("audience")) return "audience";
  if (from.includes("editor")) return "editor";
  if (from.includes("guard")) return "guard";
  return "human";
}

const prose = (text) => String(text || "").replace(/```(?:json)?[ \t]*\r?\n[\s\S]*?```/gi, "").trim();
const time = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export default function Room({ study, shots, reload }) {
  const [messages, setMessages] = useState(null);
  const [feedError, setFeedError] = useState("");
  const [actionError, setActionError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState("");
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState(["audience"]);
  const [round, setRound] = useState(study.phase === "retest" || study.phase === "decided" ? 2 : 1);
  const bottom = useRef(null);
  const count = useRef(0);

  // Poll the room every 4 s. Oasis has no webhooks, so the app asks.
  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const r = await call("oasisRoomFeed", { studyId: study.id });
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
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [study.id]);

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

  const say = (e) => {
    e.preventDefault();
    if (!text.trim()) return setActionError("Type a message first.");
    act("say", async () => {
      await call("oasisSay", { studyId: study.id, text: text.trim(), mentions });
      setText("");
    }, "Sent to the room.");
  };

  const challenge = (m) =>
    act(`why-${m.id}`, () =>
      call("oasisSay", {
        studyId: study.id,
        text: `Why do you think that? Show the viewers' own words and how many said it, for: "${m.json?.claim || prose(m.text).slice(0, 200)}"`,
        mentions: ["audience"],
      }), "Challenge sent. Audience will answer in the room.");

  const guardFor = (id) => (messages || []).filter((m) => m.json?.type === "guard" && String(m.json.proposalRef || "") === id).pop();

  const decide = (m, approve) => {
    if (!approve && !window.confirm("Reject this proposed cut?")) return;
    act(`${approve ? "approve" : "reject"}-${m.id}`, async () => {
      const guard = guardFor(m.id);
      await call("approveProposal", { studyId: study.id, oasisMessageId: m.id, approve, ...(guard ? { guardMessageId: guard.id } : {}) });
      await reload();
    }, approve ? "Approved. The third cut is created; switch the study to \"Retest live\" when you're ready for fresh viewers." : "Rejected. The room has been told.");
  };

  const shotLabel = (ref) => shots.find((s) => s.id === ref || String(s.label || "").toLowerCase() === String(ref).toLowerCase())?.label || `unknown shot (${ref})`;
  const missingSetup = !study.creativeRoomId;

  return (
    <div className="grid2" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)", alignItems: "start" }}>
      <div className="card">
        <div className="spread">
          <h2>Creative room</h2>
          <span className={`tag ${feedError ? "hot" : "ok"}`}>{feedError ? "Not connected" : "Live from Oasis"}</span>
        </div>
        {missingSetup ? <div className="warnmsg">This study has no creative room id yet. Add it on the Brief page under "Oasis room and teammates".</div> : null}
        {feedError && !missingSetup ? <div className="error" role="alert">Can't read the room: {feedError}. Trying again every few seconds.</div> : null}
        {messages === null && !feedError ? <p className="note">Connecting to the room…</p> : null}
        {messages?.length === 0 ? <p className="note" style={{ margin: "0.8rem 0" }}>The room is quiet. Post the round summary to get Audience started.</p> : null}
        <div style={{ marginTop: "1rem" }}>
          {(messages || []).map((m) => {
            const role = roleOf(m);
            const j = m.json;
            const guard = j?.type === "edit_proposal" ? guardFor(m.id) : null;
            return (
              <div className={`msg ${role}`} key={m.id}>
                <span className="who">{role === "human" ? m.from || "Team" : ROLE_LABEL[role]}</span>
                <span className="when">{time(m.createdAt)}</span>
                {prose(m.text) ? <div className="text">{prose(m.text)}</div> : null}

                {j?.type === "finding" && (
                  <div className="block">
                    <span className="tag" style={{ color: "#2f6fd6" }}>Finding</span>
                    <h3 style={{ margin: "0.4rem 0" }}>{j.claim}</h3>
                    {(j.quotes || []).map((q, i) => <div className="quote" key={i}>"{q}"</div>)}
                    <p className="note">
                      {(j.sessionIds || []).length} viewer{(j.sessionIds || []).length === 1 ? "" : "s"}
                      {typeof j.momentSec === "number" ? ` · at ${j.momentSec}s` : ""}
                    </p>
                    <button className="btn ghost small" style={{ marginTop: "0.5rem" }} disabled={Boolean(busy)} onClick={() => challenge(m)}>
                      {busy === `why-${m.id}` ? "Asking…" : "Why do you think that?"}
                    </button>
                  </div>
                )}

                {j?.type === "edit_proposal" && (
                  <div className="block">
                    <span className="tag" style={{ color: "#8a45c9" }}>Proposed third cut</span>
                    <p style={{ margin: "0.5rem 0" }}><b>{(j.shotIds || []).map(shotLabel).join(" → ") || "No shots listed"}</b></p>
                    {j.caption ? <p>Caption: "{j.caption}"</p> : null}
                    {j.reason ? <p className="note" style={{ margin: "0.3rem 0" }}>{j.reason}</p> : null}
                    {(j.keptLocked || []).length ? <p className="note">Locked elements kept: {j.keptLocked.join(", ")}</p> : null}
                    <p style={{ margin: "0.6rem 0" }}>
                      {guard?.json?.verdict === "pass" ? <span className="tag ok">Brand Guard passed</span> : guard?.json?.verdict === "flag" ? <span className="tag hot">Brand Guard flagged</span> : <span className="tag warn">Waiting for Brand Guard</span>}
                      {guard?.json?.notes ? <span className="note"> {guard.json.notes}</span> : null}
                    </p>
                    <div className="row">
                      <button className="btn hot small" disabled={Boolean(busy)} onClick={() => decide(m, true)}>
                        {busy === `approve-${m.id}` ? "Approving…" : "Approve for viewers"}
                      </button>
                      <button className="btn ghost small" disabled={Boolean(busy)} onClick={() => decide(m, false)}>
                        {busy === `reject-${m.id}` ? "Rejecting…" : "Reject"}
                      </button>
                    </div>
                    <p className="note" style={{ marginTop: "0.4rem" }}>Nothing reaches viewers until a person approves it here.</p>
                  </div>
                )}

                {j?.type === "guard" && (
                  <div className="block">
                    <span className={`tag ${j.verdict === "pass" ? "ok" : "hot"}`}>Brand check: {j.verdict === "pass" ? "pass" : "flag"}</span>
                    {j.notes ? <p style={{ marginTop: "0.4rem" }}>{j.notes}</p> : null}
                  </div>
                )}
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
          <h3>Tell the room what viewers did</h3>
          <p className="note" style={{ margin: "0.3rem 0 0.6rem" }}>Posts the counts and every viewer's answers for a round. Audience reads them and reports findings.</p>
          <div className="row">
            <select value={round} onChange={(e) => setRound(Number(e.target.value))} style={{ width: "auto" }}>
              <option value={1}>Round 1</option>
              <option value={2}>Retest</option>
            </select>
            <button className="btn small" disabled={Boolean(busy)} onClick={() => act("summary", () => call("oasisPostSummary", { studyId: study.id, round }), "Summary posted to the room.")}>
              {busy === "summary" ? "Posting…" : "Post summary"}
            </button>
          </div>
        </div>
        <form className="card" onSubmit={say}>
          <h3>Say something</h3>
          <div className="row" style={{ margin: "0.5rem 0" }}>
            {["audience", "editor", "guard"].map((r) => (
              <label key={r} className="row" style={{ gap: "0.3rem" }}>
                <input type="checkbox" checked={mentions.includes(r)} onChange={(e) => setMentions(e.target.checked ? [...mentions, r] : mentions.filter((x) => x !== r))} />
                @{ROLE_LABEL[r]}
              </label>
            ))}
          </div>
          <textarea value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="Editor, propose a third cut that fixes what Audience found. Keep the locked elements." />
          <button className="btn small" style={{ marginTop: "0.5rem" }} disabled={Boolean(busy)}>{busy === "say" ? "Sending…" : "Send to room"}</button>
        </form>
      </div>
    </div>
  );
}
