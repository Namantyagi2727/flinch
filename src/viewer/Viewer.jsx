import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { call } from "../api.js";
import { FILLERS } from "../fillers.js";
import CutPlayer from "../CutPlayer.jsx";

// Viewer flow: welcome -> feed -> questions -> followup -> thanks.
// Progress is kept per study in localStorage so a refresh resumes the same step with the same cut.

const STEPS = ["welcome", "feed", "questions", "followup", "thanks"];

function deviceKey() {
  let k = localStorage.getItem("flinch.deviceKey");
  if (!k) {
    k = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/-/g, "");
    localStorage.setItem("flinch.deviceKey", k);
  }
  return k;
}

function useSaved(studyId) {
  const storageKey = `flinch.viewer.${studyId}`;
  const [saved, setSaved] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || {};
    } catch {
      return {};
    }
  });
  const save = useCallback(
    (patch) =>
      setSaved((old) => {
        const next = { ...old, ...patch };
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      }),
    [storageKey],
  );
  return [saved, save];
}

function Progress({ step }) {
  const at = STEPS.indexOf(step);
  return (
    <div className="steps" aria-label={`Step ${at + 1} of ${STEPS.length}`}>
      {STEPS.map((s, i) => (
        <i key={s} className={i <= at ? "on" : ""} />
      ))}
    </div>
  );
}

export default function Viewer() {
  const { studyId } = useParams();
  const [saved, save] = useSaved(studyId);
  const [step, setStep] = useState(saved.step && saved.step !== "welcome" ? "resume" : "welcome");
  const [assignment, setAssignment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const go = (next) => {
    save({ step: next });
    setStep(next);
  };

  // Ask the backend which cut this device sees. Same answer every time for the same device.
  const assign = async () => {
    setBusy(true);
    setError("");
    try {
      const a = await call("assignCut", { studyId, deviceKey: deviceKey() });
      setAssignment(a);
      save({ sessionId: a.sessionId });
      return a;
    } catch (e) {
      setError(
        /not collecting/i.test(e.message)
          ? "This study isn't taking viewers right now. Ask the team to open it, then try again."
          : /not found|not a valid record/i.test(e.message)
            ? "We couldn't find this study. Check the link or scan the code again."
            : e.message,
      );
      return null;
    } finally {
      setBusy(false);
    }
  };

  // Refresh mid-flow: fetch the same assignment and return to the saved step.
  useEffect(() => {
    if (step !== "resume") return;
    (async () => {
      const a = await assign();
      if (!a) return setStep("welcome");
      if (saved.step === "thanks") return setStep("thanks");
      if (a.alreadyAnswered) return setStep(saved.step === "followup" ? "followup" : "thanks");
      setStep(saved.step === "questions" ? "questions" : "feed");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async () => {
    const a = await assign();
    if (!a) return;
    if (a.alreadyAnswered) return go(saved.step === "followup" ? "followup" : "thanks");
    go("feed");
  };

  if (step === "resume") {
    return (
      <div className="viewer">
        <div className="pane">
          <div className="brand">Flinch</div>
          <p>Picking up where you left off…</p>
        </div>
      </div>
    );
  }

  if (step === "feed" && assignment) {
    return <Feed assignment={assignment} saved={saved} save={save} onDone={() => go("questions")} />;
  }

  return (
    <div className="viewer">
      <div className="pane">
        <div className="brand">Flinch</div>
        <Progress step={step} />
        {step === "welcome" && <Welcome busy={busy} error={error} onStart={start} />}
        {step === "questions" && <Questions saved={saved} save={save} onDone={() => go("followup")} />}
        {step === "followup" && <Followup saved={saved} save={save} onDone={() => go("thanks")} />}
        {step === "thanks" && <Thanks />}
        {step === "feed" && !assignment && (
          <>
            {error ? <div className="error">{error}</div> : <p>Loading your feed…</p>}
            <button className="btn" onClick={start} disabled={busy}>
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Welcome({ busy, error, onStart }) {
  return (
    <>
      <h1>Watch a short feed. Answer two questions.</h1>
      <p>It takes about two minutes. You're helping a creative team choose between versions of a video.</p>
      <ul className="list">
        <li>
          <b>What we record</b>
          How long you watch each video, when you swipe, whether you replay, and what you type in the answers.
        </li>
        <li>
          <b>What we don't</b>
          Your camera and microphone stay off. We don't ask for your name, email or phone number.
        </li>
        <li>
          <b>How you're counted</b>
          A random code saved on this phone, so a refresh doesn't count you twice.
        </li>
      </ul>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="spacer" />
      <button className="btn hot block" onClick={onStart} disabled={busy}>
        {busy ? "Starting…" : "I agree, start the feed"}
      </button>
      <p className="note">Swipe up to move through the feed, like any video app.</p>
    </>
  );
}

function Feed({ assignment, saved, save, onDone }) {
  // The assigned cut sits second in the feed, between filler clips.
  const [deadFillers, setDeadFillers] = useState([]);
  const items = useMemo(() => {
    const fillers = FILLERS.filter((f) => !deadFillers.includes(f.id)).map((f) => ({ ...f, kind: "filler" }));
    const list = [...fillers];
    list.splice(Math.min(1, list.length), 0, { id: "ad", kind: "ad" });
    return [...list, { id: "end", kind: "end" }];
  }, [deadFillers]);

  const [activeId, setActiveId] = useState(items[0].id);
  const [muted, setMuted] = useState(false);
  const [adError, setAdError] = useState("");
  const scroller = useRef(null);
  const player = useRef(null);
  const m = useRef({
    secondsWatched: saved.secondsWatched || 0,
    completed: Boolean(saved.completed),
    swipedAtSec: saved.swipedAtSec ?? null,
    replays: saved.replays || 0,
    seenAd: Boolean(saved.seenAd),
  });
  const [seenAd, setSeenAd] = useState(m.current.seenAd);
  const persist = () => save({ ...m.current });

  // Which item fills the screen.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= 0.6) setActiveId(e.target.dataset.id);
      },
      { root, threshold: [0.6] },
    );
    root.querySelectorAll("[data-id]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  // Leaving the ad: note where in the cut the viewer swiped (first time only). Coming back counts as a replay.
  const prev = useRef(activeId);
  useEffect(() => {
    const was = prev.current;
    prev.current = activeId;
    if (was === "ad" && activeId !== "ad") {
      if (m.current.swipedAtSec == null) m.current.swipedAtSec = Math.round((player.current?.position() || 0) * 10) / 10;
      persist();
    }
    if (activeId === "ad") {
      if (m.current.seenAd && was !== "ad") m.current.replays += 1;
      m.current.seenAd = true;
      setSeenAd(true);
      persist();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // Save progress every few seconds so a refresh keeps the numbers.
  useEffect(() => {
    const t = setInterval(persist, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (m.current.swipedAtSec == null && activeId === "ad") {
      m.current.swipedAtSec = Math.round((player.current?.position() || 0) * 10) / 10;
    }
    persist();
    onDone();
  };

  return (
    <div className="feed" ref={scroller}>
      <div className="hud">
        <span className="pill">Flinch feed</span>
        <button className="pill" onClick={() => setMuted(!muted)} aria-pressed={!muted}>
          {muted ? "Sound off" : "Sound on"}
        </button>
      </div>
      {items.map((it, i) => (
        <section className={`item ${it.kind === "end" ? "end" : ""}`} key={it.id} data-id={it.id}>
          {it.kind === "ad" &&
            (adError ? (
              <div className="error" style={{ margin: "1rem" }}>
                {adError} Pull down to refresh, or tell the team.
              </div>
            ) : (
              <CutPlayer
                ref={player}
                videoUrl={assignment.videoUrl}
                shotUrls={assignment.shotUrls}
                caption={assignment.caption}
                active={activeId === "ad"}
                muted={muted}
                onWatch={(d) => (m.current.secondsWatched += d)}
                onComplete={() => {
                  m.current.completed = true;
                  persist();
                }}
                onReplay={() => {
                  m.current.replays += 1;
                  persist();
                }}
                onError={setAdError}
              />
            ))}
          {it.kind === "filler" && (
            <FillerClip url={it.url} active={activeId === it.id} muted={muted} onDead={() => setDeadFillers((d) => [...d, it.id])} />
          )}
          {it.kind === "end" && (
            <>
              <h2>That's the feed.</h2>
              <p>Two quick questions next.</p>
            </>
          )}
          {i === 0 && it.kind !== "end" ? <div className="hint">Swipe up for the next video</div> : null}
        </section>
      ))}
      {seenAd && activeId !== "ad" ? (
        <div className="done">
          <button className="btn hot block" onClick={finish}>
            I'm done watching
          </button>
        </div>
      ) : null}
      {seenAd && activeId === "ad" && items.length <= 2 ? (
        <div className="done">
          <button className="btn hot block" onClick={finish}>
            I'm done watching
          </button>
        </div>
      ) : null}
    </div>
  );
}

function FillerClip({ url, active, muted, onDead }) {
  const v = useRef(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.muted = muted;
    if (active) el.play().catch(() => { el.muted = true; el.play().catch(() => {}); });
    else el.pause();
  }, [active, muted]);
  return <video ref={v} src={url} playsInline loop preload="metadata" onError={onDead} />;
}

function Questions({ saved, save, onDone }) {
  const [recall, setRecall] = useState(saved.recallAnswer || "");
  const [product, setProduct] = useState(saved.productAnswer || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sent = useRef(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || sent.current) return; // double tap
    if (!recall.trim() || !product.trim()) {
      setError("Please answer both questions. A few words is fine, and \"I don't remember\" is a real answer.");
      return;
    }
    if (!saved.sessionId) {
      setError("We lost track of your session. Refresh the page and you'll get the same video back.");
      return;
    }
    setBusy(true);
    setError("");
    sent.current = true;
    try {
      await call("recordSession", {
        sessionId: saved.sessionId,
        secondsWatched: Math.round((saved.secondsWatched || 0) * 10) / 10,
        completed: Boolean(saved.completed),
        swipedAtSec: saved.swipedAtSec ?? null,
        replays: saved.replays || 0,
        recallAnswer: recall.trim(),
        productAnswer: product.trim(),
      });
      onDone();
    } catch (err) {
      if (err.status === 409 || /already answered/i.test(err.message)) return onDone(); // saved earlier: carry on
      sent.current = false;
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <h1>Two questions</h1>
      <p className="note">From memory. There are no right answers, and you can't go back to the video.</p>
      <label className="field">
        <span>What do you remember seeing?</span>
        <textarea
          value={recall}
          maxLength={1000}
          onChange={(e) => {
            setRecall(e.target.value);
            save({ recallAnswer: e.target.value });
          }}
        />
      </label>
      <label className="field">
        <span>What does the product do?</span>
        <textarea
          value={product}
          maxLength={1000}
          onChange={(e) => {
            setProduct(e.target.value);
            save({ productAnswer: e.target.value });
          }}
        />
      </label>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="spacer" />
      <button className="btn hot block" disabled={busy}>
        {busy ? "Saving…" : "Send my answers"}
      </button>
    </form>
  );
}

function Followup({ saved, save, onDone }) {
  // phase: sending -> waiting -> ready | timeout | failed -> saved
  const [phase, setPhase] = useState(saved.followupQuestion ? "ready" : "sending");
  const [question, setQuestion] = useState(saved.followupQuestion || "");
  const [answer, setAnswer] = useState(saved.followupAnswer || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [waited, setWaited] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const sessionId = saved.sessionId;

  // Send the answers to the Audience teammate once, then ask every 3 s whether a question has come back.
  useEffect(() => {
    if (phase !== "sending" && phase !== "waiting") return;
    let stop = false;
    let timer;
    const poll = async () => {
      if (stop) return;
      try {
        const r = await call("oasisGetFollowup", { sessionId });
        if (stop) return;
        if (r.status === "ready" && r.question) {
          setQuestion(r.question);
          save({ followupQuestion: r.question });
          return setPhase("ready");
        }
        if (r.status === "timeout") return setPhase("timeout");
      } catch (e) {
        if (stop) return;
        setError(e.message);
        return setPhase("failed");
      }
      timer = setTimeout(poll, 3000);
    };
    (async () => {
      try {
        if (!sessionId) throw new Error("We lost track of your session. Refresh the page to pick it up again.");
        await call("oasisSendViewerAnswer", { sessionId });
        if (stop) return;
        setPhase("waiting");
        poll();
      } catch (e) {
        if (stop) return;
        setError(e.message);
        setPhase("failed");
      }
    })();
    const tick = setInterval(() => setWaited((w) => w + 1), 1000);
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!answer.trim()) return setError("Type a short answer, or skip the question.");
    setBusy(true);
    setError("");
    try {
      await call("saveFollowupAnswer", { sessionId, followupAnswer: answer.trim() });
      onDone();
    } catch (err) {
      if (err.status === 409) return onDone();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (phase === "sending" || phase === "waiting") {
    return (
      <>
        <h1>One follow-up, just for you</h1>
        <div className="thinking" role="status">
          <span className="dots"><i /><i /><i /></span>
          <span>
            {phase === "sending" ? "Sending your answers to the team's AI researcher…" : "The AI researcher is reading your answers…"}
          </span>
        </div>
        <p className="note">
          It writes one question based on what you said. This usually takes under a minute ({waited}s so far).
        </p>
        <div className="spacer" />
        <button className="btn ghost block" onClick={onDone}>
          Skip and finish
        </button>
      </>
    );
  }

  if (phase === "timeout" || phase === "failed") {
    return (
      <>
        <h1>{phase === "timeout" ? "No follow-up this time" : "The follow-up didn't load"}</h1>
        <div className={phase === "timeout" ? "warnmsg" : "error"} role="alert">
          {phase === "timeout"
            ? "The AI researcher took too long to reply. Your two answers are saved, and you can finish here."
            : `Your two answers are saved, but the follow-up step hit a problem: ${error}`}
        </div>
        <div className="spacer" />
        <button
          className="btn block"
          onClick={() => {
            setError("");
            setWaited(0);
            setPhase("sending");
            setAttempt((a) => a + 1);
          }}
        >
          Try once more
        </button>
        <button className="btn hot block" onClick={onDone}>
          Finish
        </button>
      </>
    );
  }

  return (
    <form onSubmit={send} style={{ display: "contents" }}>
      <h1>One follow-up, just for you</h1>
      <div className="bubble">
        <small>AI researcher</small>
        {question}
      </div>
      <label className="field">
        <span className="note">Your answer</span>
        <textarea
          value={answer}
          maxLength={1000}
          onChange={(e) => {
            setAnswer(e.target.value);
            save({ followupAnswer: e.target.value });
          }}
        />
      </label>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="spacer" />
      <button className="btn hot block" disabled={busy}>
        {busy ? "Saving…" : "Send and finish"}
      </button>
      <button type="button" className="btn ghost block" onClick={onDone}>
        Skip this question
      </button>
    </form>
  );
}

function Thanks() {
  return (
    <>
      <h1>Thank you. That's everything.</h1>
      <p>Your answers go to the creative team, without your name. You can close this page.</p>
      <p className="note">This phone has been counted once for this study, so opening the link again won't start a new feed.</p>
    </>
  );
}
