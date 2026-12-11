import React, { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { db, errorText, viewerUrl } from "../api.js";
import { StudioGate, userName } from "./auth.jsx";
import Brief from "./Brief.jsx";
import Room from "./Room.jsx";
import Answers from "./Answers.jsx";
import Compare from "./Compare.jsx";
import Decision from "./Decision.jsx";

const TABS = [
  ["brief", "Brief"],
  ["room", "Room"],
  ["answers", "Answers"],
  ["compare", "Compare"],
  ["decision", "Decision"],
];
const PHASES = [
  ["setup", "Setup"],
  ["round1", "Round 1 live"],
  ["review", "Review"],
  ["retest", "Retest live"],
  ["decided", "Decided"],
];

export default function Studio() {
  return <StudioGate>{(user) => <Inner user={user} />}</StudioGate>;
}

/** Why the study can't enter a phase yet; empty when it can. */
export function phaseBlockers(phase, study, cuts) {
  const out = [];
  if (phase === "round1") {
    const openers = cuts.filter((c) => c.origin === "creator" || c.origin === "client");
    if (openers.length < 2) out.push("add two competing cuts (one from the creator, one from the client)");
    if (!study.originalCutId) out.push("mark which cut would ship otherwise");
    if (!String(study.recallRule || "").trim()) out.push("write the recall rule");
    if (!String(study.mainMeasure || "").trim()) out.push("write the main measure");
  }
  if (phase === "retest") {
    if (!study.thirdCutId) out.push("approve a third cut in the Room");
    if (!study.originalCutId) out.push("mark which cut would ship otherwise");
  }
  return out;
}

function Inner({ user }) {
  const { studyId, tab } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    try {
      const [studies, shots, cuts, predictions, decisions] = await Promise.all([
        db.Study.filter({ id: studyId }),
        db.Shot.filter({ studyId }),
        db.Cut.filter({ studyId }),
        db.Prediction.filter({ studyId }),
        db.Decision.filter({ studyId }),
      ]);
      if (!studies[0]) return setError("This study doesn't exist, or you don't have access to it.");
      setData({ study: studies[0], shots, cuts, predictions, decision: decisions[0] || null });
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }, [studyId]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (error && !data) return <div className="studio"><div className="error" role="alert">{error}</div><Link to="/">Back to studies</Link></div>;
  if (!data) return <div className="studio"><p className="note">Loading the study…</p></div>;

  const { study, cuts } = data;
  const setPhase = async (phase) => {
    setNotice("");
    const why = phaseBlockers(phase, study, cuts);
    if (why.length) return setNotice(`Can't move to "${phase}" yet: ${why.join("; ")}.`);
    try {
      await db.Study.update(study.id, { phase });
      await reload();
    } catch (e) {
      setNotice(errorText(e));
    }
  };
  const collecting = study.phase === "round1" || study.phase === "retest";
  const props = { ...data, user, reload };

  return (
    <div className="studio">
      <header className="masthead">
        <span>
          <Link className="logo" to="/">Flinch<span>.</span></Link>
          <span style={{ marginLeft: "0.9rem", fontFamily: "var(--serif)", fontSize: "1.15rem" }}>{study.title}</span>
        </span>
        <span className="note">{userName(user)}</span>
      </header>

      <div className="spread" style={{ marginTop: "0.9rem" }}>
        <div className="phase" aria-label="Study phase">
          {PHASES.map(([id, label]) => (
            <button key={id} className={study.phase === id ? "on" : ""} onClick={() => setPhase(id)} aria-pressed={study.phase === id}>
              {label}
            </button>
          ))}
        </div>
        <span className={`tag ${collecting ? "ok" : "muted"}`}>{collecting ? "Taking viewers" : "Not taking viewers"}</span>
      </div>
      {notice ? <div className="warnmsg" role="alert">{notice}</div> : null}
      {error ? <div className="error" role="alert">{error}</div> : null}

      <nav className="tabs">
        {TABS.map(([id, label]) => (
          <NavLink key={id} to={`/studio/${studyId}/${id}`} className={({ isActive }) => (isActive ? "on" : "")}>
            {label}
          </NavLink>
        ))}
      </nav>

      {tab === "brief" && (
        <>
          <ViewerLink study={study} collecting={collecting} />
          <Brief {...props} />
        </>
      )}
      {tab === "room" && <Room {...props} />}
      {tab === "answers" && <Answers {...props} />}
      {tab === "compare" && <Compare {...props} />}
      {tab === "decision" && <Decision {...props} />}
      {!TABS.some(([id]) => id === tab) && <div className="error">No such page.</div>}
    </div>
  );
}

function ViewerLink({ study, collecting }) {
  const url = viewerUrl(study.id);
  return (
    <div className="card" style={{ marginBottom: "1rem" }}>
      <div className="row" style={{ alignItems: "flex-start", gap: "1.2rem" }}>
        <div className="qr"><QRCodeSVG value={url} size={132} /></div>
        <div style={{ flex: 1, minWidth: "14rem" }}>
          <h2>Viewer link</h2>
          <p className="note" style={{ margin: "0.3rem 0 0.5rem" }}>
            Viewers scan this on their phone. No login. Each phone gets one cut at random and keeps it on refresh.
          </p>
          <a className="mono" href={url} target="_blank" rel="noreferrer">{url}</a>
          {!collecting ? (
            <div className="warnmsg">The study isn't taking viewers in this phase. Switch to "Round 1 live" or "Retest live" above to open it.</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
