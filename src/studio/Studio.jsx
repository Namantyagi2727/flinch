import React, { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { db, errorText } from "../api.js";
import { StudioGate, userName } from "./auth.jsx";
import Brief from "./Brief.jsx";
import Room from "./Room.jsx";
import Dashboard from "./Dashboard.jsx";
import About from "./About.jsx";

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
      const latest = Math.max(0, ...formats.map((f) => Number(f.version) || 0));
      setData({ brief: briefs[0], formats: formats.filter((f) => (Number(f.version) || 0) === latest) });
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

  return (
    <div className="studio">
      <header className="masthead">
        <span>
          <Link className="logo" to="/">Flinch<span>.</span></Link>
          <span style={{ marginLeft: "0.9rem", fontFamily: "var(--serif)", fontSize: "1.15rem" }}>{data.brief.product}</span>
        </span>
        <span className="row">
          <span className={`tag ${data.brief.status === "testing" ? "ok" : "muted"}`}>{data.brief.status === "testing" ? "Open to testers" : data.brief.status || "draft"}</span>
          <span className="note">{userName(user)}</span>
        </span>
      </header>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <nav className="tabs">
        {TABS.map(([id, label]) => <NavLink key={id} to={`/studio/${briefId}/${id}`} className={({ isActive }) => (isActive ? "on" : "")}>{label}</NavLink>)}
      </nav>
      {tab === "brief" && <Brief {...props} />}
      {tab === "dashboard" && <Dashboard {...props} />}
      {tab === "room" && <Room {...props} />}
      {tab === "about" && <About />}
      {!TABS.some(([id]) => id === tab) && <div className="error">No such page.</div>}
    </div>
  );
}
