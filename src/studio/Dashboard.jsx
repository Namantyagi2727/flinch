import React, { useEffect, useState } from "react";
import { base44, call } from "../api.js";
import { aboutMoment, prose, roleOf, ROLE_NAMES } from "./roomUtil.js";

// Dashboard: engagement per second for every format, flinch moments, format scores, the recommendation and its evidence.

const COLORS = ["#e8421c", "#2f6fd6", "#1f7a4d", "#8a45c9"];
const W = 720, H = 320, L = 44, R = 16, T = 16, B = 36;
const x = (s) => L + (s / 5) * (W - L - R);
const y = (v) => T + (1 - v / 100) * (H - T - B);

export default function Dashboard({ brief }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [room, setRoom] = useState([]);
  const [roomNote, setRoomNote] = useState("");
  const [picked, setPicked] = useState(null); // {formatId, second}
  const [realtime, setRealtime] = useState(false); // true once a Base44 realtime event has arrived

  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const d = await call("engagement", { briefId: brief.id });
        if (!stop) { setData(d); setError(""); }
      } catch (e) {
        if (!stop) setError(e.message);
      }
      try {
        const r = await call("roomFeed", { briefId: brief.id });
        if (!stop) { setRoom(r.messages || []); setRoomNote(""); }
      } catch (e) {
        if (!stop) setRoomNote(e.message);
      }
      timer = setTimeout(tick, 5000);
    };
    tick();
    // Base44 realtime: refresh the moment a tester's numbers, a moment or an approval lands. The 5 s check stays as the fallback.
    const unsubs = [];
    for (const name of ["Brief", "Moment", "Recommendation"]) {
      try {
        unsubs.push(base44.entities[name].subscribe((ev) => {
          if (stop || !(ev?.id === brief.id || ev?.data?.briefId === brief.id || ev?.data?.id === brief.id)) return;
          setRealtime(true);
          clearTimeout(timer);
          tick();
        }));
      } catch { /* realtime not available: the 5 s check keeps running */ }
    }
    return () => { stop = true; clearTimeout(timer); unsubs.forEach((u) => { try { u(); } catch { /* already closed */ } }); };
  }, [brief.id]);

  if (error && !data) return <div className="error" role="alert">Can't load results: {error}</div>;
  if (!data) return <p className="note">Loading results…</p>;

  const formats = data.formats;
  const color = (id) => COLORS[[...formats].sort((a, b) => a.key.localeCompare(b.key)).findIndex((f) => f.formatId === id) % COLORS.length];
  const anyCamera = formats.some((f) => f.testers > 0);
  const rec = data.recommendation;
  const pickedFormat = picked && formats.find((f) => f.formatId === picked.formatId);
  const pickedMoment = pickedFormat?.moments.find((m) => m.second === picked.second);
  const links = [...new Set([...(rec?.links || []), ...room.filter((m) => roleOf(m)).flatMap((m) => m.links || [])])];

  return (
    <>
      {error ? <div className="error" role="alert">Results are not refreshing: {error}</div> : null}
      <div className="card">
        <div className="spread">
          <h2>Neuro-Engagement Score, per second</h2>
          <span className="row">
            <span className="tag ok" title={realtime ? "Updates pushed by Base44 realtime" : "No realtime event yet; checking every 5 seconds"}><span className="livedot" />{realtime ? "Live · Base44 realtime" : "Live · checking every 5 s"}</span>
            <span className="tag muted">{data.testers.completed} tester{data.testers.completed === 1 ? "" : "s"} completed</span>
            <span className="tag muted">{data.testers.withCamera} with camera signals</span>
            <span className="tag warn">Experimental</span>
          </span>
        </div>
        <p className="note" style={{ margin: "0.3rem 0" }}>An engagement score from camera signals (looking at the screen, facial movement, steady head), 0 to 100, averaged across testers. It reads the camera, not the brain. A simple starting formula, not a validated measure. Ringed points are flinch moments; click one.</p>
        {formats.length === 0 ? <div className="warnmsg">No formats yet. Generate them on the Brief page.</div> : null}
        {formats.length > 0 && !anyCamera ? <div className="warnmsg">No camera signals yet. {data.testers.started ? "Testers so far watched without a camera, so only watch time is counted." : "Open the test and share the tester link."}</div> : null}
        <div className="legend">{formats.map((f) => <span key={f.formatId}><i style={{ background: color(f.formatId) }} />{f.name} <span className="note">({f.testers} testers)</span></span>)}</div>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Engagement per second for each format">
          {[0, 25, 50, 75, 100].map((v) => <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
          {[0, 1, 2, 3, 4, 5].map((s) => <text key={s} x={x(s)} y={H - 12} textAnchor="middle">{s}s</text>)}
          {[2, 4].map((s) => <line key={s} className="grid" strokeDasharray="4 4" x1={x(s) - (W - L - R) / 10} x2={x(s) - (W - L - R) / 10} y1={T} y2={H - B} />)}
          {formats.filter((f) => f.testers > 0).map((f) => (
            <g key={f.formatId}>
              <polyline fill="none" stroke={color(f.formatId)} strokeWidth="3" strokeLinejoin="round" points={f.perSecond.map((p) => `${x(p.second)},${y(p.engagement)}`).join(" ")} />
              {f.perSecond.map((p) => <circle key={p.second} cx={x(p.second)} cy={y(p.engagement)} r="3.5" fill={color(f.formatId)} />)}
              {f.moments.map((m) => {
                const p = f.perSecond[m.second];
                const on = picked?.formatId === f.formatId && picked?.second === m.second;
                return (
                  <g key={m.second} className="marker" tabIndex="0" role="button" aria-label={`Flinch moment, ${f.name}, second ${m.second}`} onClick={() => setPicked({ formatId: f.formatId, second: m.second })} onKeyDown={(e) => e.key === "Enter" && setPicked({ formatId: f.formatId, second: m.second })}>
                    <circle cx={x(p.second)} cy={y(p.engagement)} r="16" fill="transparent" />
                    <circle cx={x(p.second)} cy={y(p.engagement)} r={on ? 11 : 9} fill={on ? color(f.formatId) : "#fffdf8"} stroke={color(f.formatId)} strokeWidth="3" />
                    <text x={x(p.second)} y={y(p.engagement) + 4} textAnchor="middle" style={{ fill: on ? "#fff" : color(f.formatId), fontWeight: 800, fontSize: 11 }}>{m.direction === "up" ? "▲" : m.direction === "down" ? "▼" : "!"}</text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <p className="note">Dashed lines mark the shot changes at 2s and 4s.</p>
      </div>

      {pickedFormat && pickedMoment ? (
        <div className="card" style={{ borderColor: color(pickedFormat.formatId), borderWidth: "2.5px" }}>
          <div className="spread"><h2>Flinch moment: {pickedFormat.name}, second {pickedMoment.second}</h2><button className="btn ghost small" onClick={() => setPicked(null)}>Close</button></div>
          {(() => {
            const shotIndex = Math.min(2, Math.floor(pickedMoment.second / 2));
            const shot = pickedFormat.shots[shotIndex];
            const said = aboutMoment(room, pickedFormat.name, pickedMoment.second);
            return (
              <div className="grid2" style={{ marginTop: "0.6rem" }}>
                <dl className="kv">
                  <dt>What happened</dt><dd>{pickedMoment.reason}</dd>
                  <dt>Testers</dt><dd>{pickedMoment.testers}</dd>
                  <dt>On screen</dt><dd>Shot {shotIndex + 1} of 3 ({shot?.assetLabel || shot?.assetKind}), line "{shot?.line}"{shotIndex === 2 ? `, call to action "${pickedFormat.cta}"` : ""}</dd>
                </dl>
                <div>
                  <h3>What the research room said</h3>
                  {roomNote ? <p className="note">The room can't be read right now: {roomNote}</p> : null}
                  {!roomNote && said.length === 0 ? <p className="note">The teammates haven't discussed this moment yet. Send the table from the Research room page.</p> : null}
                  {said.map((m) => <div className="msg" key={m.id}><span className="who">{ROLE_NAMES[roleOf(m)]}</span><div className="text">{prose(m.text).slice(0, 700) || "(structured block only)"}</div></div>)}
                </div>
              </div>
            );
          })()}
        </div>
      ) : null}

      <div className="grid2" style={{ marginTop: "1rem" }}>
        <div className="card">
          <h2>Format scores</h2>
          <p className="note">Average engagement across the 6 seconds × share who watched to the end.</p>
          <table className="t" style={{ marginTop: "0.4rem" }}>
            <thead><tr><th>Format</th><th>Score</th><th>Testers</th><th>Finished</th><th>Flinch moments</th></tr></thead>
            <tbody>
              {formats.map((f) => (
                <tr key={f.formatId}>
                  <td><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: color(f.formatId), marginRight: 6 }} /><b>{f.name}</b></td>
                  <td>{f.testers ? f.score.toFixed(1) : "–"}</td>
                  <td>{f.testers}{f.viewers > f.testers ? <span className="note"> (+{f.viewers - f.testers} no camera)</span> : null}</td>
                  <td>{f.viewers ? `${f.finished} of ${f.viewers} (${Math.round(f.finishedShare * 100)}%)` : "–"}</td>
                  <td>{f.moments.length ? f.moments.map((m) => <button key={m.second} className="btn ghost small" style={{ marginRight: 4 }} onClick={() => setPicked({ formatId: f.formatId, second: m.second })}>{m.second}s</button>) : <span className="note">none</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.testers.completed > 0 && data.testers.completed < 10 ? <p className="warnmsg">Small sample: {data.testers.completed} testers. Treat the ranking as a signal, not a result.</p> : null}
        </div>

        <div className={`card ${rec?.status === "approved" ? "reco" : ""}`}>
          <h2>Recommendation</h2>
          {!rec ? <p className="note" style={{ marginTop: "0.4rem" }}>None yet. The Scorer recommends a format in the research room, and a person approves it there.</p> : (
            <>
              <p style={{ margin: "0.4rem 0" }}>
                <span className={`tag ${rec.status === "approved" ? "ok" : "hot"}`}>{rec.status === "approved" ? "Approved" : "Rejected"} by {rec.approver}</span>{" "}
                <span className="note">{new Date(rec.approvedAt).toLocaleString()}</span>
              </p>
              {rec.source === "transferred_by_hand" ? <p className="tag byhand" style={{ margin: "0.3rem 0" }}>Transferred by hand from the Oasis room</p> : <p className="note">Read from the Oasis room through the API.</p>}
              {rec.reportEmailedTo ? <p className="note">Report emailed to {rec.reportEmailedTo} (Base44 email).</p> : rec.reportEmailError ? <p className="note">The report email was not sent: {rec.reportEmailError}</p> : null}
              <h1 style={{ margin: "0.5rem 0" }}>Run {rec.formatName}.</h1>
              {(rec.proposedChanges || []).length ? <><h3>Changes to make</h3><ul>{rec.proposedChanges.map((c, i) => <li key={i}>{c}</li>)}</ul></> : null}
              {rec.uncertain ? <p className="note"><b>Still uncertain:</b> {rec.uncertain}</p> : null}
              <details style={{ marginTop: "0.5rem" }}><summary className="note" style={{ cursor: "pointer" }}>The Scorer's full message</summary><p style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem" }}>{prose(rec.text)}</p></details>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Evidence</h2>
        <p className="note">Research sources the teammates cited in the room. The links are theirs; read a source before quoting it.</p>
        {links.length === 0 ? <p className="note" style={{ marginTop: "0.4rem" }}>{roomNote ? `The room can't be read right now: ${roomNote}` : "No sources cited yet."}</p> : <ul>{links.map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer" className="mono">{u}</a></li>)}</ul>}
      </div>
    </>
  );
}
