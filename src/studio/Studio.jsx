import React, { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { base44, db, errorText } from "../api.js";
import { StudioGate, userName } from "./auth.jsx";
import Brief from "./Brief.jsx";
import Room from "./Room.jsx";
import Dashboard from "./Dashboard.jsx";
import About from "./About.jsx";
import ReviseFormat from "./ReviseFormat.jsx";

const ico = (d) => <svg className="navico" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const ICONS = {
  "Campaigns": ico(<><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M3.5 9h17M9 9v11" /></>),
  "Creative Brief": ico(<><path d="M6 3.5h8l4 4V20.5H6z" /><path d="M14 3.5v4h4M9 12h6M9 16h6" /></>),
  "Ad Formats": ico(<><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>),
  "Audience Lab": ico(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  "Research Room": ico(<><path d="M4 5.5h16v10H10l-4 3.5v-3.5H4z" /></>),
  "About the score": ico(<><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.01" /></>),
};
const TABS = [["brief", "Brief & formats"], ["dashboard", "Dashboard"], ["room", "Research room"], ["about", "About the score"]];

export default function Studio() {
  return <StudioGate>{(user) => <Inner user={user} />}</StudioGate>;
}

function Inner({ user }) {
  const { briefId, tab } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const [briefs, formats] = await Promise.all([db.Brief.filter({ id: briefId }), db.Format.filter({ briefId })]);
      if (!briefs[0]) return setError("This brief doesn't exist, or you don't have access to it.");
      // Newest version of each format: a revision replaces only the format it rewrites.
      const newest = new Map();
      for (const f of formats) { const cur = newest.get(f.key); if (!cur || (Number(f.version) || 0) > (Number(cur.version) || 0)) newest.set(f.key, f); }
      setData({ brief: briefs[0], formats: [...newest.values()] });
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }, [briefId]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (error && !data) return <div className="studio"><div className="error" role="alert">{error}</div><Link to="/">Back to briefs</Link></div>;
  if (!data) return <div className="studio"><p className="note">Loading the brief…</p></div>;
  const props = { ...data, user, reload };

  const status = data.brief.status === "testing" ? "Open to testers" : data.brief.status || "draft";
  const base = `/studio/${briefId}`;
  const NAV = [["Campaigns", "/", true], ["Creative Brief", `${base}/brief`], ["Ad Formats", `${base}/brief`, false, "formats"], ["Audience Lab", `${base}/dashboard`], ["Research Room", `${base}/room`], ["About the score", `${base}/about`]];
  const goFormats = (anchor) => (e) => {
    if (!anchor) return;
    setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" }), 60);
  };
  const isOn = (label, to) => {
    if (label === "Campaigns") return false;
    if (label === "Ad Formats") return false;
    return tab === to.split("/").pop();
  };
  const links = (cls) => NAV.map(([label, to, end, anchor]) => (
    <NavLink key={label} to={to} end={end} onClick={goFormats(anchor)} className={isOn(label, to) ? "on" : ""}>{ICONS[label]}<span>{label}</span></NavLink>
  ));

  return (
    <div className="shell">
      <aside className="sidebar">
        <div>
          <Link className="wordmark" to="/">flinch<span>.</span></Link>
          <div className="descriptor">Creative Intelligence</div>
        </div>
        <nav className="sidenav" aria-label="Studio">{links()}</nav>
        <div className="sidecampaign">
          <div className="label">Current campaign</div>
          <div className="name">{data.brief.product}</div>
          <span className={`tag ${data.brief.status === "testing" ? "ok" : "muted"}`}>{status}</span>
        </div>
        <div className="sideacct">
          <div className="label">Signed in</div>
          <div className="who">{userName(user)}</div>
          <button className="btn ghost small" onClick={() => base44.auth.logout()}>Sign out</button>
        </div>
      </aside>
      <header className="topbar">
        <div className="bar1">
          <Link className="wordmark" to="/">flinch<span>.</span></Link>
          <span className="cur">{data.brief.product} · {status}</span>
        </div>
        <nav aria-label="Studio">{links()}</nav>
      </header>
      <main className="main">
        {error ? <div className="error" role="alert">{error}</div> : null}
        {tab === "brief" && <Brief {...props} />}
        {tab === "dashboard" && <><Dashboard {...props} /><ReviseFormat brief={props.brief} /></>}
        {tab === "room" && <Room {...props} />}
        {tab === "about" && <About />}
        {!TABS.some(([id]) => id === tab) && <div className="error">No such page.</div>}
      </main>
    </div>
  );
}
