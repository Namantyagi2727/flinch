import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { call } from "../api.js";
import SequencePlayer, { TOTAL_SECONDS } from "../SequencePlayer.jsx";
import "./tester.css";
import { createSampler, loadTracker, startCamera, stopCamera } from "./face.js";

// Tester flow: consent -> tier -> camera check -> feed (4 formats, random order) -> thanks. No questions.

const STEPS = ["consent", "camera", "watch", "done"];

function testerId() {
  let k = localStorage.getItem("flinch.testerId");
  if (!k) {
    k = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
    localStorage.setItem("flinch.testerId", k);
  }
  return k;
}

function Progress({ step }) {
  const at = STEPS.indexOf(step === "feed" ? "watch" : step === "thanks" ? "done" : step);
  return <div className="tx-steps" role="img" aria-label={`Step ${at + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <i key={s} className={i <= at ? "on" : ""} />)}</div>;
}

export default function Tester() {
  const { briefId } = useParams();
  const [step, setStep] = useState(localStorage.getItem(`flinch.done.${briefId}`) ? "thanks" : "consent");
  const [again, setAgain] = useState(false); // this phone asked to take the test another time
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
      const s = await call("testerStart", { briefId, testerId: testerId(), tier, camera: cam.state === "ready", again });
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

  // Taking it again keeps the SAME flinch.testerId on purpose. A fresh id would make one person look
  // like a new tester, and the headline number on the dashboard would quietly climb on re-tests.
  // Same person, another pass, counted as a pass.
  const testAgain = () => {
    localStorage.removeItem(`flinch.done.${briefId}`);
    sampler.current?.stop();
    stopCamera(stream.current);
    stream.current = null;
    sampler.current = null;
    setSession(null);
    setError("");
    setCam({ state: "idle", error: "" });
    setAgain(true);
    setStep("consent");
  };

  const camStep = step === "camera";
  const frameOn = camStep && cam.state === "ready";
  const Wordmark = () => <div className="tx-brand">flinch<span>.</span></div>;
  return (
    <div className="tx-root">
      {/* The camera feed stays on this phone. It is shown only during the camera check and is never recorded. */}
      <div className={frameOn ? "tx-frame" : "tx-frame tx-frame-off"}>
        <video ref={videoEl} muted playsInline />
        {frameOn ? <div className="tx-guide" aria-hidden="true" /> : null}
      </div>
      {step === "feed" && session ? (
        <Feed session={session} sampler={cam.state === "ready" ? sampler.current : null} onDone={() => { localStorage.setItem(`flinch.done.${briefId}`, "1"); finish(); }} />
      ) : camStep ? (
        <>
          <div className="tx-pane tx-head">
            <Wordmark />
            <Progress step={step} />
            <h1>Camera check</h1>
            <p className="tx-lede">Hold your phone the way you normally would and face a light. Keep your face inside the outline.</p>
          </div>
          <div className="tx-pane tx-mid">
            {cam.state === "starting" || cam.state === "idle" ? (
              <div className="tx-loading" role="status"><span className="tx-spin" aria-hidden="true" /><span>Starting face tracking on your phone. Allow the camera when asked.</span></div>
            ) : null}
            {cam.state === "ready" ? <FaceStatus sampler={sampler.current} /> : null}
            {cam.state === "off" ? (
              <div className="tx-alert tx-warn" role="alert">
                <b>{/permission/i.test(cam.error) ? "Camera access was denied" : "Camera unavailable"}</b>
                {cam.error} You can still take part: we'll only record how long you watch each ad, and you'll be counted separately from camera testers.
              </div>
            ) : null}
            {error ? <div className="tx-alert tx-bad" role="alert">{error}</div> : null}
          </div>
          <div className="tx-pane tx-foot">
            {cam.state === "off" ? <button className="tx-btn tx-secondary" onClick={openCamera}>Try the camera again</button> : null}
            <button className="tx-btn tx-primary" onClick={begin} disabled={busy || cam.state === "starting" || cam.state === "idle"}>
              {busy ? "Starting…" : cam.state === "off" ? "Continue without camera" : "Start watching"}
            </button>
            <p className="tx-note">Swipe up, or tap Skip, any time you'd scroll past an ad in real life.</p>
          </div>
        </>
      ) : (
        <div className="tx-pane tx-page">
          <Wordmark />
          {step !== "left" ? <Progress step={step} /> : null}
          {step === "consent" && (
            <>
              <h1>Your attention matters.</h1>
              <p className="tx-lede">You'll watch four short ads, six seconds each. No questions afterwards.</p>
              <ul className="tx-list">
                <li><b>Your front camera</b>It will be used to detect whether you are looking at the screen and how your face moves. This happens on your phone.</li>
                <li><b>What is sent</b>No video or image is stored or sent. Only numbers are sent, once per second.</li>
                <li><b>Who you are</b>We don't ask for your name. A random code on this phone stops you being counted twice.</li>
              </ul>
              <div className="tx-spacer" />
              <button className="tx-btn tx-primary" onClick={() => { setStep("camera"); openCamera(); }}>I agree, continue</button>
              <button className="tx-btn tx-ghost" onClick={() => setStep("left")}>No thanks, leave</button>
              <p className="tx-note">Nothing has been recorded. Phone only for now. Smartwatch testing is coming soon.</p>
            </>
          )}
          {step === "left" && (
            <>
              <h1>No problem.</h1>
              <p className="tx-lede">Nothing was recorded and the camera was never turned on. You can close this page.</p>
              <div className="tx-spacer" />
              <button className="tx-btn tx-secondary" onClick={() => setStep("consent")}>Go back</button>
            </>
          )}
          {step === "thanks" && (
            <>
              <div className="tx-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
              <h1>Thank you. That's everything.</h1>
              <p className="tx-lede">Your results were sent. Your camera is off again. Only numbers were sent: no video, no image, no name.</p>
              <p className="tx-note">Your pass has been counted. You can watch the ads again if you like: the order is reshuffled, and it counts as another pass by the same phone, not as a new person.</p>
              <button type="button" className="tx-btn tx-secondary" onClick={testAgain}>Take the test again</button>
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
      <p className="tx-note">This preview is only on your phone. It isn't recorded or sent.</p>
      <ul className="tx-status">
        <li className={live.face ? "ok" : "wait"}><b>{live.face ? "We can see a face" : "No face found yet"}</b><span>{live.face ? "The light is good enough." : "Hold the phone in front of you and face a light."}</span></li>
        <li className={live.looking ? "ok" : "wait"}><b>{live.looking ? "You're looking at the screen" : "Look at the screen"}</b><span>Hold the phone the way you normally would.</span></li>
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

  if (sending && done.current && last && !sendError) {
    return (
      <div className="tx-pane tx-page tx-sending" role="status" aria-live="polite">
        <div className="tx-brand">flinch<span>.</span></div>
        <div className="tx-spacer" />
        <span className="tx-spin" aria-hidden="true" />
        <h1>Sending your results…</h1>
        <p className="tx-lede">Keep this page open for a moment.</p>
        <div className="tx-spacer" />
      </div>
    );
  }

  if (sendError && done.current && last) {
    return (
      <div className="tx-pane tx-page">
        <div className="tx-brand">flinch<span>.</span></div>
        <h1>Almost done</h1>
        <div className="tx-alert tx-bad" role="alert"><b>Results not sent</b>{sendError} Check your connection and try again; you won't need to rewatch anything.</div>
        <div className="tx-spacer" />
        <button className="tx-btn tx-primary" disabled={sending} onClick={async () => (await flush()) && onDone()}>{sending ? "Sending…" : "Send my results"}</button>
      </div>
    );
  }

  return (
    <div
      className="tx-feed"
      onTouchStart={(e) => (touchY.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        if (touchY.current != null && touchY.current - e.changedTouches[0].clientY > 60 && !gap) close(false);
        touchY.current = null;
      }}
    >
      <div className="tx-hud">
        <div className="tx-segs" role="img" aria-label={`Ad ${index + 1} of ${session.formats.length}`}>{session.formats.map((f, i) => <i key={f.id} className={i < index ? "done" : i === index ? "cur" : ""} />)}</div>
        <span className="tx-count">{index + 1} of {session.formats.length}</span>
        <button className="tx-skip" onClick={() => !gap && close(false)}>Skip</button>
      </div>
      {gap ? <div className="tx-gap">Next ad</div> : (
        <SequencePlayer key={format.id} format={format} playing onSecond={onSecond} onEnd={() => close(true)} />
      )}
      {sendError ? <div className="tx-feednote" role="status">Connection problem. We'll retry sending at the end.</div> : null}
    </div>
  );
}
