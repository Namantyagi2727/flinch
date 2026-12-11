import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44, db, errorText } from "../api.js";
import { StudioGate, userName } from "./auth.jsx";
import { OASIS_ROOM } from "../oasisRoom.js";

function thumbOf(b) {
  const a = (b.assets || []).find((x) => x && x.url && (x.kind === "image" || x.kind === "video"));
  if (a?.kind === "video") return <video className="thumb" src={a.url} muted playsInline preload="metadata" aria-hidden="true" />;
  const src = a?.url || b.logoUrl;
  return src ? <img className="thumb" src={src} alt="" loading="lazy" /> : null;
}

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
    <div className="home">
      <header className="homebar">
        <span><span className="wordmark">flinch<span>.</span></span><div className="descriptor">Creative Intelligence</div></span>
        <span className="who">{userName(user)}<button className="btn ghost small" onClick={() => base44.auth.logout()}>Sign out</button></span>
      </header>
      <section className="hero">
        <h1>Your campaigns.</h1>
        <p>Brief a product, test four 6-second openings on real viewers, and get one format to run, with the evidence behind it.</p>
        {error ? <div className="error" role="alert">{error}</div> : null}
        <form className="newcampaign" onSubmit={create}>
          <label className="field"><span>New campaign: product name</span><input type="text" value={product} onChange={(e) => setProduct(e.target.value)} /></label>
          <button className="btn hot" disabled={busy}>{busy ? "Creating…" : "Create campaign"}</button>
        </form>
      </section>
      <div className="sectionlabel">{briefs?.length ? `${briefs.length} campaign${briefs.length === 1 ? "" : "s"}` : "Campaigns"}</div>
      {briefs === null && !error ? <p className="note" style={{ marginTop: "0.75rem" }}>Loading…</p> : null}
      {briefs?.length === 0 ? (
        <div className="emptystate">
          <h2>No campaigns yet.</h2>
          <p className="note">Name a product above to start your first brief. It will appear here with its status.</p>
        </div>
      ) : null}
      {briefs?.length ? (
        <ul className="campaigns">
          {briefs.map((b) => (
            <li key={b.id}>
              <Link to={`/studio/${b.id}/brief`}>
                <span className="row">{thumbOf(b)}<div><div className="name">{b.product}</div>{b.benefit ? <div className="benefit">{b.benefit}</div> : null}</div></span>
                <span className={`tag ${b.status === "testing" ? "ok" : "muted"}`}>{b.status === "testing" ? "Open to testers" : b.status || "draft"}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
