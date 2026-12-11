import React, { useEffect, useState } from "react";
import { call, db, errorText, pct } from "../api.js";
import { userName } from "./auth.jsx";
import { ComparisonLine, useResults } from "./Compare.jsx";

// Decision: predictions unsealed next to the evidence, then the signed record of which cut ships and why.

function RoundEvidence({ title, state, cuts }) {
  const rows = state.data?.cuts || [];
  return (
    <div className="card">
      <h3>{title}</h3>
      {state.error ? <div className="error">{state.error}</div> : null}
      {state.data && rows.every((r) => r.n === 0) ? <p className="note">No viewers in this round.</p> : null}
      {rows.filter((r) => r.n > 0).length ? (
        <table className="t" style={{ margin: "0.5rem 0" }}>
          <thead><tr><th>Cut</th><th>Viewers</th><th>Main measure</th><th>Recall</th><th>Finished</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.cutId}-${r.cutVersion}`}>
                <td><b>{r.name}</b> v{r.cutVersion}</td>
                <td>{r.n}</td>
                <td>{pct(r.mainRate)} <span className="note">({pct(r.ci95Main[0])} to {pct(r.ci95Main[1])})</span></td>
                <td>{pct(r.recallRate)}</td>
                <td>{pct(r.completionRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {state.data ? <ComparisonLine comparison={state.data.comparison} cuts={cuts} /> : null}
    </div>
  );
}

export default function Decision({ study, cuts, predictions, decision, user, reload }) {
  const r1 = useResults(study.id, 1);
  const r2 = useResults(study.id, 2);
  const [findings, setFindings] = useState(null);
  const [f, setF] = useState({ chosenCutId: "", reason: "", signedBy: userName(user) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cutName = (id) => { const c = cuts.find((x) => x.id === id); return c ? `${c.name} v${c.version}` : "a removed cut"; };

  useEffect(() => {
    call("oasisRoomFeed", { studyId: study.id })
      .then((r) => setFindings((r.messages || []).filter((m) => m.json?.type === "finding").map((m) => m.json)))
      .catch(() => setFindings([]));
  }, [study.id]);

  const viewers = [...(r1.data?.cuts || []), ...(r2.data?.cuts || [])].reduce((a, r) => a + r.n, 0);
  const sealed = predictions.filter((p) => p.sealed);

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const unseal = () => {
    if (viewers === 0) return setError("Predictions stay sealed until at least one viewer's results are in.");
    run(() => Promise.all(sealed.map((p) => db.Prediction.update(p.id, { sealed: false }))));
  };

  const sign = (e) => {
    e.preventDefault();
    if (sealed.length) return setError("Unseal the predictions first, so the record shows what each side expected.");
    if (!f.chosenCutId) return setError("Choose the cut that ships.");
    if (!f.reason.trim()) return setError("Write the reason. This is the record people will read later.");
    if (!f.signedBy.trim()) return setError("Add the name of the person signing off.");
    run(async () => {
      await db.Decision.create({ studyId: study.id, chosenCutId: f.chosenCutId, reason: f.reason.trim(), signedBy: f.signedBy.trim(), signedAt: new Date().toISOString() });
      await db.Study.update(study.id, { phase: "decided" });
    });
  };

  return (
    <>
      {decision ? (
        <div className="card" style={{ borderColor: "var(--ink)", borderWidth: "2.5px" }}>
          <span className="tag ok">Decision on record</span>
          <h1 style={{ margin: "0.5rem 0" }}>{cutName(decision.chosenCutId)} ships.</h1>
          <p style={{ fontFamily: "var(--serif)", fontSize: "1.15rem" }}>{decision.reason}</p>
          <p className="note" style={{ marginTop: "0.6rem" }}>Signed by {decision.signedBy}, {new Date(decision.signedAt).toLocaleString()}</p>
        </div>
      ) : null}

      <div className="card">
        <div className="spread">
          <h2>What each side predicted</h2>
          {sealed.length ? <button className="btn small" disabled={busy} onClick={unseal}>Unseal predictions</button> : null}
        </div>
        {predictions.length === 0 ? <p className="warnmsg">No predictions were sealed for this study (Brief page).</p> : null}
        <div className="grid2" style={{ marginTop: "0.7rem" }}>
          {predictions.map((p) => p.sealed ? (
            <div className="sealed" key={p.id}><b style={{ textTransform: "capitalize" }}>{p.author}</b> · sealed<div className="note">Hidden until unsealed.</div></div>
          ) : (
            <div className="card" key={p.id} style={{ margin: 0 }}>
              <span className="tag muted">{p.author} predicted</span>
              <h3 style={{ margin: "0.4rem 0" }}>{cutName(p.favouredCutId)}</h3>
              <p>{p.claim}</p>
              {decision ? <p style={{ marginTop: "0.5rem" }}><span className={`tag ${decision.chosenCutId === p.favouredCutId ? "ok" : "hot"}`}>{decision.chosenCutId === p.favouredCutId ? "Their cut shipped" : "A different cut shipped"}</span></p> : null}
            </div>
          ))}
        </div>
      </div>

      <RoundEvidence title="Evidence: round 1" state={r1} cuts={cuts} />
      <RoundEvidence title="Evidence: retest" state={r2} cuts={cuts} />

      <div className="card">
        <h3>Evidence: what viewers said (Audience findings from the room)</h3>
        {findings === null ? <p className="note">Loading…</p> : null}
        {findings?.length === 0 ? <p className="note">No findings have been posted in the room.</p> : null}
        {(findings || []).map((j, i) => (
          <div key={i} style={{ marginTop: "0.7rem" }}>
            <b>{j.claim}</b>
            {(j.quotes || []).map((q, k) => <div className="quote" key={k}>"{q}"</div>)}
          </div>
        ))}
      </div>

      {!decision ? (
        <form className="card" onSubmit={sign}>
          <h2>Record the decision</h2>
          <div className="grid2" style={{ marginTop: "0.7rem" }}>
            <div>
              <label className="field">
                <span>Cut that ships</span>
                <select value={f.chosenCutId} onChange={(e) => setF({ ...f, chosenCutId: e.target.value })}>
                  <option value="">Choose…</option>
                  {cuts.map((c) => <option key={c.id} value={c.id}>{c.name} v{c.version}</option>)}
                </select>
              </label>
              <label className="field"><span>Signed by</span><input type="text" value={f.signedBy} onChange={(e) => setF({ ...f, signedBy: e.target.value })} /></label>
            </div>
            <label className="field"><span>Why</span><textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="What the evidence showed, and what we're still unsure of." /></label>
          </div>
          {error ? <div className="error" role="alert">{error}</div> : null}
          <button className="btn hot" disabled={busy}>{busy ? "Saving…" : "Sign off"}</button>
        </form>
      ) : error ? <div className="error" role="alert">{error}</div> : null}
    </>
  );
}
