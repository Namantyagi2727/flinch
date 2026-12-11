import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44, db, errorText } from "../api.js";
import { StudioGate, userName } from "./auth.jsx";
import { OASIS_ROOM } from "../oasisRoom.js";

export default function StudioHome() {
  return <StudioGate>{(user) => <Home user={user} />}</StudioGate>;
}

function Home({ user }) {
  const [briefs, setBriefs] = useState(null);
  const [product, setProduct] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nav = useNavigate();

  useEffect(() => {
    db.Brief.list().then(setBriefs).catch((e) => setError(errorText(e)));
  }, []);

  const create = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!product.trim()) return setError("Name the product first.");
    setBusy(true);
    setError("");
    try {
      const b = await db.Brief.create({ product: product.trim(), status: "draft", brandRules: [], assets: [], ...OASIS_ROOM });
      nav(`/studio/${b.id}/brief`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="studio">
      <header className="masthead">
        <span className="logo">Flinch<span>.</span></span>
        <span className="row note">{userName(user)}<button className="btn ghost small" onClick={() => base44.auth.logout()}>Sign out</button></span>
      </header>
      <h1 style={{ margin: "1.5rem 0 0.4rem", maxWidth: "46rem" }}>Flinch makes the ad formats, watches real people watch them, and tells you which one to run and why.</h1>
      <p className="note" style={{ maxWidth: "44rem" }}>
        Give it a product, brand rules and a few assets. It generates four 6-second openings, testers watch them on their phones while the front camera reads attention and facial response on the device, and a research room of AI teammates in Oasis studies every flinch moment and recommends one format for a person to approve.
      </p>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="grid2" style={{ marginTop: "1.2rem" }}>
        <div className="card">
          <h2>Briefs</h2>
          {briefs === null && !error ? <p className="note">Loading…</p> : null}
          {briefs?.length === 0 ? <p className="note" style={{ marginTop: "0.5rem" }}>No briefs yet. Start one on the right.</p> : null}
          <table className="t" style={{ marginTop: "0.5rem" }}>
            <tbody>
              {(briefs || []).map((b) => (
                <tr key={b.id}>
                  <td><Link to={`/studio/${b.id}/brief`}><b>{b.product}</b></Link><div className="note">{b.benefit}</div></td>
                  <td><span className="tag muted">{b.status || "draft"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="card" onSubmit={create}>
          <h2>New brief</h2>
          <label className="field" style={{ marginTop: "0.7rem" }}><span>Product name</span><input type="text" value={product} onChange={(e) => setProduct(e.target.value)} /></label>
          <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create brief"}</button>
        </form>
      </div>
    </div>
  );
}
