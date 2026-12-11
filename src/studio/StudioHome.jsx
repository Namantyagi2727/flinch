import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44, db, errorText } from "../api.js";
import { StudioGate, userName } from "./auth.jsx";

export default function StudioHome() {
  return <StudioGate>{(user) => <Home user={user} />}</StudioGate>;
}

function Home({ user }) {
  const [studies, setStudies] = useState(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nav = useNavigate();

  useEffect(() => {
    db.Study.list().then(setStudies).catch((e) => setError(errorText(e)));
  }, []);

  const create = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!title.trim()) return setError("Give the study a title first.");
    setBusy(true);
    setError("");
    try {
      const s = await db.Study.create({ title: title.trim(), phase: "setup", secondaryMeasure: "completion", lockedElements: [] });
      nav(`/studio/${s.id}/brief`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="studio">
      <header className="masthead">
        <span className="logo">Flinch<span>.</span></span>
        <span className="row note">
          {userName(user)}
          <button className="btn ghost small" onClick={() => base44.auth.logout()}>Sign out</button>
        </span>
      </header>
      <h1 style={{ margin: "1.5rem 0 0.4rem" }}>Which opening do real viewers actually get?</h1>
      <p className="note" style={{ maxWidth: "44rem" }}>
        Put two competing openings in front of fresh viewers, let an AI researcher ask each one a follow-up, and let the room propose a third cut you can test fairly.
      </p>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="grid2" style={{ marginTop: "1.2rem" }}>
        <div className="card">
          <h2>Studies</h2>
          {studies === null && !error ? <p className="note">Loading…</p> : null}
          {studies?.length === 0 ? <p className="note" style={{ marginTop: "0.5rem" }}>No studies yet. Start one on the right.</p> : null}
          <table className="t" style={{ marginTop: "0.5rem" }}>
            <tbody>
              {(studies || []).map((s) => (
                <tr key={s.id}>
                  <td><Link to={`/studio/${s.id}/brief`}><b>{s.title}</b></Link><div className="note">{s.brand}</div></td>
                  <td><span className="tag muted">{s.phase || "setup"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="card" onSubmit={create}>
          <h2>New study</h2>
          <label className="field" style={{ marginTop: "0.7rem" }}>
            <span>Title</span>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Story open vs product open" />
          </label>
          <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create study"}</button>
        </form>
      </div>
    </div>
  );
}
