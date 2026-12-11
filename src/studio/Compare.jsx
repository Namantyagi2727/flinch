import React, { useEffect, useState } from "react";
import { call, pct } from "../api.js";
import CutPlayer from "../CutPlayer.jsx";

// Compare: each exact cut version, playable, with its counts and uncertainty. All numbers come from the `results` function.

export function useResults(studyId, round) {
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    let stop = false;
    let timer;
    setState({ data: null, error: "" });
    const tick = async () => {
      try {
        const data = await call("results", { studyId, round });
        if (!stop) setState({ data, error: "" });
      } catch (e) {
        if (!stop) setState((s) => ({ ...s, error: e.message }));
      }
      timer = setTimeout(tick, 6000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [studyId, round]);
  return state;
}

export function PlayableCut({ cut, shots }) {
  const [playing, setPlaying] = useState(false);
  if (!cut) return <div className="error">This cut no longer exists.</div>;
  const shotUrls = (cut.shotIds || []).map((id) => shots.find((s) => s.id === id)?.videoUrl).filter(Boolean);
  return (
    <div>
      <div className="player">
        <CutPlayer videoUrl={cut.videoUrl} shotUrls={shotUrls} caption={cut.caption} active={playing} muted={false} loop={false} onComplete={() => setPlaying(false)} />
      </div>
      <div className="row" style={{ justifyContent: "center", marginTop: "0.5rem" }}>
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play this cut"}</button>
        <span className="note">{cut.videoUrl ? "Rendered file" : `${shotUrls.length} shots played in order`}</span>
      </div>
    </div>
  );
}

function Interval({ rate, lo, hi }) {
  return (
    <div className="bar" title={`95% interval ${pct(lo)} to ${pct(hi)}`}>
      <span className="ci" style={{ left: `${lo * 100}%`, width: `${Math.max(1, (hi - lo) * 100)}%` }} />
      <span className="pt" style={{ left: `${rate * 100}%` }} />
    </div>
  );
}

export function ComparisonLine({ comparison, cuts }) {
  if (!comparison) return null;
  const name = (id) => cuts.find((c) => c.id === id)?.name || "cut";
  const pts = (x) => `${x > 0 ? "+" : ""}${Math.round(x * 100)} points`;
  return comparison.separable ? (
    <div className="okmsg">
      <b>{name(comparison.diff > 0 ? comparison.a : comparison.b)} is ahead on the main measure.</b> {name(comparison.a)} minus {name(comparison.b)}: {pts(comparison.diff)} (95% interval {pts(comparison.lo)} to {pts(comparison.hi)}).
    </div>
  ) : (
    <div className="warnmsg">
      <b>We can't separate these.</b> {name(comparison.a)} minus {name(comparison.b)}: {pts(comparison.diff)}, but the 95% interval runs from {pts(comparison.lo)} to {pts(comparison.hi)}, which includes zero. More viewers would narrow it.
    </div>
  );
}

export default function Compare({ study, shots, cuts }) {
  const [round, setRound] = useState(study.phase === "retest" || study.phase === "decided" ? 2 : 1);
  const { data, error } = useResults(study.id, round);
  const rows = data?.cuts || [];

  return (
    <>
      <div className="card">
        <div className="spread">
          <h2>{round === 1 ? "Round 1: the two openings" : "Retest: third cut against the original"}</h2>
          <select value={round} onChange={(e) => setRound(Number(e.target.value))} style={{ width: "auto" }}>
            <option value={1}>Round 1</option>
            <option value={2}>Retest</option>
          </select>
        </div>
        <dl className="kv" style={{ marginTop: "0.6rem" }}>
          <dt>Main measure</dt><dd>{study.mainMeasure || <span className="note">Not written yet.</span>}</dd>
          <dt>Recall rule</dt><dd>{study.recallRule || <span className="note">Not written yet.</span>}</dd>
        </dl>
        {error ? <div className="error" role="alert">Can't load results: {error}</div> : null}
        {data === null && !error ? <p className="note">Counting…</p> : null}
        {data && rows.length === 0 ? <div className="warnmsg">No cuts are set up for this round yet{round === 2 ? ": the retest needs an approved third cut" : ""}.</div> : null}
        {data ? <ComparisonLine comparison={data.comparison} cuts={cuts} /> : null}
        {data && rows.some((r) => r.n > 0) && rows.every((r) => r.ci95Main[0] === 0 && r.ci95Main[1] === 0) ? (
          <div className="warnmsg">Viewers have answered but nothing is scored yet. Score them on the Answers page.</div>
        ) : null}
      </div>

      <div className="grid2" style={{ marginTop: "1rem" }}>
        {rows.map((r) => {
          const cut = cuts.find((c) => c.id === r.cutId);
          return (
            <div className="card" key={`${r.cutId}-${r.cutVersion}`}>
              <div className="spread">
                <h2>{r.name || cut?.name} <span className="note">v{r.cutVersion}</span></h2>
                <span>
                  {study.originalCutId === r.cutId ? <span className="tag muted">Original</span> : null}
                  {study.thirdCutId === r.cutId ? <span className="tag ok">Third cut</span> : null}
                </span>
              </div>
              <div style={{ margin: "0.8rem 0" }}><PlayableCut cut={cut} shots={shots} /></div>
              <div className="stat">{r.n}<small>viewer{r.n === 1 ? "" : "s"}</small></div>
              {r.n === 0 ? <p className="note" style={{ marginTop: "0.4rem" }}>No one has seen this version yet.</p> : (
                <>
                  <p style={{ marginTop: "0.8rem" }}><b>{pct(r.mainRate)}</b> met the main measure <span className="note">(95% interval {pct(r.ci95Main[0])} to {pct(r.ci95Main[1])})</span></p>
                  <Interval rate={r.mainRate} lo={r.ci95Main[0]} hi={r.ci95Main[1]} />
                  <dl className="kv" style={{ marginTop: "0.7rem" }}>
                    <dt>Unaided recall</dt><dd>{pct(r.recallRate)}</dd>
                    <dt>Watched to the end</dt><dd>{r.completed} of {r.n} ({pct(r.completionRate)})</dd>
                  </dl>
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
