import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { call } from "../api.js";
import SequencePlayer, { TOTAL_SECONDS } from "../SequencePlayer.jsx";
import { createSampler, loadTracker, startCamera, stopCamera } from "./face.js";

// Tester flow: consent -> tier -> camera check -> feed (4 formats, random order) -> thanks. No questions.

const STEPS = ["consent", "tier", "camera", "feed", "thanks"];

function testerId() {
  let k = localStorage.getItem("flinch.testerId");
  if (!k) {
    k = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
    localStorage.setItem("flinch.testerId", k);
  }
  return k;
}

function Progress({ step }) {
  const at = STEPS.indexOf(step);
  return <div className="steps" aria-label={`Step ${at + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <i key={s} className={i <= at ? "on" : ""} />)}</div>;
}

export default function Tester() {
  const { briefId } = useParams();
  const [step, setStep] = useState(localStorage.getItem(`flinch.done.${briefId}`) ? "thanks" : "consent");
  const [tier, setTier] = useState("phone");
  const [cam, setCam] = useState({ state: "idle", error: "" }); // idle | starting | ready | off
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const videoEl = useRef(null);
  const stream = useRef(null);
  const sampler = useRef(null);

  useEffect(() => () => { sampler.current?.stop(); stopCamera(stream.current); }, []);

  const openCamera = async () => {
    setCam({ state: "starting", error: "" });
    try {
      stream.current = await startCamera(videoEl.current);
      const tracker = await loadTracker();
      sampler.current = createSampler(tracker, videoEl.current);
      sampler.current.start();
      setCam({ state: "ready", error: "" });
    } catch (e) {
      stopCamera(stream.current);
      stream.current = null;
      sampler.current = null;
      const denied = e?.name === "NotAllowedError" || e?.name === "SecurityError";
      setCam({ state: "off", error: denied ? "Camera permission was not given." : `Face tracking couldn't start on this phone (${e?.message || e?.name || "unknown error"}).` });
    }
  };

  const begin = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const s = await call("testerStart", { briefId, testerId: testerId(), tier, camera: cam.state === "ready" });
      if (s.completed) {
        localStorage.setItem(`flinch.done.${briefId}`, "1");
        finish();
        return;
      }
      setSession({ ...s, formats: s.formats.filter((f) => !(s.sent || []).includes(f.id)) });
      setStep("feed");
    } catch (e) {
      setError(/not open/i.test(e.message) ? "This test isn't open right now. Ask the team to open it, then try again." : /not found|not a valid record/i.test(e.message) ? "We couldn't find this test. Check the link or scan the code again." : e.message);
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    sampler.current?.stop();
    stopCamera(stream.current);
    stream.current = null;
    setStep("thanks");
  };

  return (
    <div className="viewer">
      {/* The camera feed stays on this phone. It is shown only during the camera check and is never recorded. */}
      <video ref={videoEl} className={step === "camera" && cam.state === "ready" ? "selfcheck" : "hiddencam"} muted playsInline />
      {step === "feed" && session ? (
        <Feed session={session} sampler={cam.state === "ready" ? sampler.current : null} onDone={() => { localStorage.setItem(`flinch.done.${briefId}`, "1"); finish(); }} />
      ) : (
        <div className="pane">
          <div className="brand">Flinch</div>
          <Progress step={step} />
          {step === "consent" && (
            <>
              <h1>Watch four short ads. That's all.</h1>
              <p>Four clips of six seconds each. No questions afterwards.</p>
              <ul className="list">
                <li><b>Your front camera</b>It will be used to detect whether you are looking at the screen and how your face moves. This happens on your phone.</li>
                <li><b>What is sent</b>No video or image is stored or sent. Only numbers are sent, once per second.</li>
                <li><b>Who you are</b>We don't ask for your name. A random code on this phone stops you being counted twice.</li>
              </ul>
              <div className="spacer" />
              <button className="btn hot block" onClick={() => setStep("tier")}>I agree, continue</button>
              <button className="btn ghost block" style={{ marginTop: "0.6rem" }} onClick={() => setStep("left")}>No thanks, leave</button>
              <p className="note">Nothing has been recorded.</p>
            </>
          )}
          {step === "left" && (
            <>
              <h1>No problem.</h1>
              <p>Nothing was recorded and the camera was never turned on. You can close this page.</p>
              <div className="spacer" />
              <button className="btn ghost block" onClick={() => setStep("consent")}>Go back</button>
            </>
          )}
          {step === "tier" && (
            <>
              <h1>How are you taking part?</h1>
              <button className={`choice ${tier === "phone" ? "on" : ""}`} onClick={() => setTier("phone")} aria-pressed={tier === "phone"}>
                <b>Phone only</b><span>Camera signals and watch time.</span>
              </button>
              <button className={`choice ${tier === "phone_watch" ? "on" : ""}`} onClick={() => setTier("phone_watch")} aria-pressed={tier === "phone_watch"}>
                <b>Phone and smartwatch <em>coming soon</em></b>
                <span>Would add heart rate from your watch. That needs an installed app, which isn't built yet, so today no heart rate is read and your session runs as phone only. We just record that you'd choose this.</span>
              </button>
              <div className="spacer" />
              <button className="btn hot block" onClick={() => { setStep("camera"); openCamera(); }}>Continue</button>
            </>
          )}
          {step === "camera" && (
            <>
              <h1>Camera check</h1>
              {cam.state === "starting" ? <div className="thinking"><span className="dots"><i /><i /><i /></span><span>Starting face tracking on your phone… allow the camera when asked.</span></div> : null}
              {cam.state === "ready" ? <FaceStatus sampler={sampler.current} /> : null}
              {cam.state === "off" ? (
                <div className="warnmsg">
                  {cam.error} You can still take part: we'll only record how long you watch each ad, and you'll be counted separately from camera testers.
                </div>
              ) : null}
              {error ? <div className="error" role="alert">{error}</div> : null}
              <div className="spacer" />
              {cam.state === "off" ? <button className="btn block" onClick={openCamera}>Try the camera again</button> : null}
              <button className="btn hot block" onClick={begin} disabled={busy || cam.state === "starting" || cam.state === "idle"}>
                {busy ? "Starting…" : cam.state === "off" ? "Continue without camera" : "Start watching"}
              </button>
              <p className="note">Swipe up, or tap Skip, any time you'd scroll past an ad in real life.</p>
            </>
          )}
          {step === "thanks" && (
            <>
              <h1>Thank you. That's everything.</h1>
              <p>Your camera is off again. Only numbers were sent: no video, no image, no name.</p>
              <p className="note">This phone has been counted once for this test.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function FaceStatus({ sampler }) {
  const [live, setLive] = useState({ face: false, looking: false });
  useEffect(() => {
    const t = setInterval(() => setLive(sampler.live()), 300);
    return () => clearInterval(t);
  }, [sampler]);
  return (
    <>
      <p className="note">This preview is only on your phone. It isn't recorded or sent.</p>
      <ul className="list">
        <li><b>{live.face ? "✓ We can see a face" : "✗ No face found yet"}</b>{live.face ? "The light is good enough." : "Hold the phone in front of you and face a light."}</li>
        <li><b>{live.looking ? "✓ You're looking at the screen" : "… Look at the screen"}</b>Hold the phone the way you normally would.</li>
      </ul>
    </>
  );
}

function Feed({ session, sampler, onDone }) {
  const [index, setIndex] = useState(0);
  const [gap, setGap] = useState(true); // short pause before each format
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const rows = useRef([]);
  const done = useRef(false);
  const pending = useRef([]); // payloads not yet stored
  const touchY = useRef(null);
  const started = useRef(0);
  const format = session.formats[index];
  const last = index === session.formats.length - 1;

  useEffect(() => {
    rows.current = [];
    done.current = false;
    setGap(true);
    const t = setTimeout(() => {
      sampler?.reset();
      started.current = performance.now();
      setGap(false);
    }, 900);
    return () => clearTimeout(t);
  }, [index, sampler]);

  const flush = async () => {
    setSending(true);
    setSendError("");
    try {
      while (pending.current.length) {
        await call("testerSignals", pending.current[0]);
        pending.current.shift();
      }
      return true;
    } catch (e) {
      setSendError(`Your results haven't been sent yet (${e.message}).`);
      return false;
    } finally {
      setSending(false);
    }
  };

  const close = async (finished) => {
    if (done.current) return;
    done.current = true;
    const swipedAtSec = finished ? null : Math.round(((performance.now() - started.current) / 1000) * 10) / 10;
    pending.current.push({ sessionId: session.sessionId, formatId: format.id, camera: Boolean(sampler), finished, swipedAtSec, seconds: rows.current, last });
    const ok = await flush();
    if (last) {
      if (ok) onDone();
    } else setIndex((i) => i + 1);
  };

  const onSecond = (s) => {
    const face = sampler ? sampler.sample() : { face_present: 0, looking_at_screen: 0, blink: 0, head_motion: 0, expression_change: 0 };
    rows.current.push({ s, ...face, watched: 1 });
  };

  if (sendError && done.current && last) {
    return (
      <div className="pane">
        <div className="brand">Flinch</div>
        <h1>Almost done</h1>
        <div className="error" role="alert">{sendError} Check your connection and try again; you won't need to rewatch anything.</div>
        <div className="spacer" />
        <button className="btn hot block" disabled={sending} onClick={async () => (await flush()) && onDone()}>{sending ? "Sending…" : "Send my results"}</button>
      </div>
    );
  }

  return (
    <div
      className="testfeed"
      onTouchStart={(e) => (touchY.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        if (touchY.current != null && touchY.current - e.changedTouches[0].clientY > 60 && !gap) close(false);
        touchY.current = null;
      }}
    >
      <div className="hud">
        <span className="pill">{index + 1} of {session.formats.length}</span>
        <button className="pill" onClick={() => !gap && close(false)}>Skip ↑</button>
      </div>
      {gap ? <div className="gap">Next ad…</div> : (
        <SequencePlayer key={format.id} format={format} playing onSecond={onSecond} onEnd={() => close(true)} />
      )}
      {sendError ? <div className="feednote">Connection problem. We'll retry sending at the end.</div> : null}
    </div>
  );
}
