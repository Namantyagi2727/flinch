import React, { useCallback, useEffect, useState } from "react";
import { call } from "../api.js";

// Answers: a person applies the recall rule to each viewer's words. The cut each viewer saw is not sent to this page.

function YesNo({ label, value, onChange, disabled }) {
  return (
    <div className="row" style={{ gap: "0.35rem" }}>
      <span className="note" style={{ minWidth: "8.5rem" }}>{label}</span>
      {[[1, "Yes"], [0, "No"]].map(([v, text]) => (
        <button key={v} type="button" disabled={disabled} className={`btn small ${value === v ? "" : "ghost"}`} aria-pressed={value === v} onClick={() => onChange(value === v ? null : v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export default function Answers({ study }) {
  const [round, setRound] = useState(study.phase === "retest" || study.phase === "decided" ? 2 : 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await call("listAnswers", { studyId: study.id, round }));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [study.id, round]);

  useEffect(() => {
    setData(null);
    load();
    const t = setInterval(load, 8000); // new viewers keep arriving
    return () => clearInterval(t);
  }, [load]);

  const score = async (a, patch) => {
    if (saving) return;
    const next = { recallScore: a.recallScore, mainMeasureScore: a.mainMeasureScore, ...patch };
    setSaving(a.sessionId);
    setError("");
    try {
      await call("scoreSession", { sessionId: a.sessionId, ...next });
      setData((d) => ({ ...d, answers: d.answers.map((x) => (x.sessionId === a.sessionId ? { ...x, ...next } : x)) }));
    } catch (e) {
      setError(`That score wasn't saved: ${e.message}`);
    } finally {
      setSaving("");
    }
  };

  const answers = data?.answers || [];
  const done = answers.filter((a) => a.recallScore !== null && a.mainMeasureScore !== null).length;

  return (
    <>
      <div className="card">
        <div className="spread">
          <h2>Score the answers</h2>
          <select value={round} onChange={(e) => setRound(Number(e.target.value))} style={{ width: "auto" }}>
            <option value={1}>Round 1</option>
            <option value={2}>Retest</option>
          </select>
        </div>
        <p className="note" style={{ margin: "0.3rem 0 0.8rem" }}>
          You can't see which cut each viewer watched. That's deliberate: the rule below was written before any answers came in, and it's applied blind.
        </p>
        <dl className="kv">
          <dt>Recall rule</dt><dd>{data?.recallRule || study.recallRule || <span className="note">Not written yet (Brief page).</span>}</dd>
          <dt>Main measure</dt><dd>{data?.mainMeasure || study.mainMeasure || <span className="note">Not written yet (Brief page).</span>}</dd>
          <dt>Progress</dt><dd>{data ? `${done} of ${answers.length} answers scored · ${data.total} viewers assigned this round` : "…"}</dd>
        </dl>
        {error ? <div className="error" role="alert">{error}</div> : null}
      </div>

      {data === null && !error ? <p className="note" style={{ marginTop: "1rem" }}>Loading answers…</p> : null}
      {data && answers.length === 0 ? <div className="warnmsg">No viewer has answered in this round yet. This page refreshes on its own.</div> : null}

      {answers.map((a, i) => (
        <div className="card" key={a.sessionId}>
          <div className="spread">
            <span className="note">Viewer {i + 1}</span>
            {a.recallScore !== null && a.mainMeasureScore !== null ? <span className="tag ok">Scored</span> : <span className="tag warn">To score</span>}
          </div>
          <div className="grid2" style={{ marginTop: "0.5rem" }}>
            <div>
              <p className="note">What do you remember seeing?</p>
              <div className="quote">{a.recallAnswer}</div>
              <p className="note" style={{ marginTop: "0.6rem" }}>What does the product do?</p>
              <div className="quote">{a.productAnswer}</div>
              {a.followupQuestion ? (
                <>
                  <p className="note" style={{ marginTop: "0.6rem" }}>Audience asked: {a.followupQuestion}</p>
                  <div className="quote">{a.followupAnswer || <span className="note">No reply.</span>}</div>
                </>
              ) : null}
            </div>
            <div style={{ display: "grid", gap: "0.6rem", alignContent: "start" }}>
              <YesNo label="Meets recall rule" value={a.recallScore} disabled={saving === a.sessionId} onChange={(v) => score(a, { recallScore: v })} />
              <YesNo label="Meets main measure" value={a.mainMeasureScore} disabled={saving === a.sessionId} onChange={(v) => score(a, { mainMeasureScore: v })} />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
