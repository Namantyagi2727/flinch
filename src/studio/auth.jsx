import React, { useEffect, useState } from "react";
import { base44 } from "../api.js";

/** Studio pages need a Base44 login; viewer pages never use this. */
export function StudioGate({ children }) {
  const [state, setState] = useState({ loading: true, user: null, error: "" });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const ok = await base44.auth.isAuthenticated();
        const user = ok ? await base44.auth.me() : null;
        if (live) setState({ loading: false, user, error: "" });
      } catch (e) {
        if (live) setState({ loading: false, user: null, error: "" });
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  if (state.loading) return <div className="studio"><p className="note">Checking your sign-in…</p></div>;
  if (!state.user) {
    return (
      <div className="studio">
        <header className="masthead"><span className="logo">Flinch<span>.</span></span></header>
        <div className="card" style={{ maxWidth: "32rem", marginTop: "2rem" }}>
          <h2>The studio is for the creative team</h2>
          <p style={{ margin: "0.6rem 0 1rem" }}>
            Briefs, sealed predictions and viewer answers sit behind a sign-in. Viewers never need one: they use the link or QR code for their study.
          </p>
          <button className="btn hot" onClick={() => base44.auth.redirectToLogin(window.location.href)}>Sign in to the studio</button>
        </div>
      </div>
    );
  }
  return children(state.user);
}

export const userName = (u) => u?.full_name || u?.email || "Signed-in user";
