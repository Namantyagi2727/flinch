import React, { useEffect, useState } from "react";
import { base44, errorText } from "../api.js";

/** Studio pages need a Base44 login; tester pages never use this. */
export function StudioGate({ children }) {
  const [state, setState] = useState({ loading: true, user: null });
  const check = async () => {
    try {
      const ok = await base44.auth.isAuthenticated();
      setState({ loading: false, user: ok ? await base44.auth.me() : null });
    } catch {
      setState({ loading: false, user: null });
    }
  };
  useEffect(() => {
    check();
  }, []);

  if (state.loading) return <div className="studio"><p className="note">Checking your sign-in…</p></div>;
  if (!state.user) return <SignIn onDone={check} />;
  return children(state.user);
}

function SignIn({ onDone }) {
  const [mode, setMode] = useState("signin"); // signin | register | verify
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      const status = e?.response?.status ?? e?.status;
      const detail = e?.response?.data?.detail ?? e?.response?.data?.message ?? e?.data?.detail ?? e?.data?.message;
      setError(typeof detail === "string" && detail ? detail : status === 401 ? "That email and password don't match an account." : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (!email.trim() || (mode !== "verify" && !password)) return setError("Enter your email and password.");
    if (mode === "register" && password.length < 8) return setError("Use a password of at least 8 characters.");
    if (mode === "verify" && !code.trim()) return setError("Enter the code from the email.");
    run(async () => {
      if (mode === "signin") {
        await base44.auth.loginViaEmailPassword(email.trim(), password);
        await onDone();
      } else if (mode === "register") {
        await base44.auth.register({ email: email.trim(), password });
        setNote(`We sent a code to ${email.trim()}. Enter it below.`);
        setMode("verify");
      } else {
        await base44.auth.verifyOtp({ email: email.trim(), otpCode: code.trim() });
        await base44.auth.loginViaEmailPassword(email.trim(), password);
        await onDone();
      }
    });
  };

  return (
    <div className="studio">
      <header className="masthead"><span className="logo">flinch<span>.</span></span></header>
      <div className="card" style={{ maxWidth: "26rem", margin: "2rem auto 0" }}>
        <h2>The studio is for the brand team</h2>
        <p className="note" style={{ margin: "0.5rem 0 1rem" }}>
          Briefs, generated formats and reaction data sit behind a sign-in. Testers never need one: they use the link or QR code for their brief.
        </p>
        <button className="btn block" disabled={busy} onClick={() => base44.auth.loginWithProvider("google", `${window.location.origin}${window.location.pathname}`)}>Continue with Google</button>
        <p className="note" style={{ textAlign: "center", margin: "0.8rem 0" }}>or</p>
        <form onSubmit={submit}>
          <label className="field"><span>Email</span><input type="text" inputMode="email" autoComplete="email" value={email} disabled={mode === "verify"} onChange={(e) => setEmail(e.target.value)} /></label>
          {mode !== "verify" ? <label className="field"><span>Password</span><input className="pw" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label> : null}
          {mode === "verify" ? <label className="field"><span>Code from the email</span><input type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} /></label> : null}
          {note ? <div className="okmsg" role="status">{note}</div> : null}
          {error ? <div className="error" role="alert">{error}</div> : null}
          <button className="btn hot block" disabled={busy}>{busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "register" ? "Create account" : "Verify and sign in"}</button>
        </form>
        <p className="note" style={{ marginTop: "0.9rem", textAlign: "center" }}>
          {mode === "signin" ? <>New here? <button className="linkbtn" onClick={() => { setMode("register"); setError(""); }}>Create an account</button></> : <>Have an account? <button className="linkbtn" onClick={() => { setMode("signin"); setError(""); setNote(""); }}>Sign in</button></>}
          {mode === "verify" ? <> · <button className="linkbtn" onClick={() => run(async () => { await base44.auth.resendOtp(email.trim()); setNote("A new code is on its way."); })}>Resend code</button></> : null}
        </p>
      </div>
    </div>
  );
}

export const userName = (u) => u?.full_name || u?.email || "Signed-in user";
