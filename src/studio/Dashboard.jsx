import React, { useEffect, useRef, useState } from "react";
import { base44, call } from "../api.js";
import { aboutMoment, aboutFormat, prose, roleOf, ROLE_NAMES } from "./roomUtil.js";
import "./dashboard.css";

// Audience Lab: engagement per second for every format, flinch moments, format rankings, the recommendation and its evidence.

const COLORS = ["var(--chart-1, #E8421C)", "var(--chart-2, #427A91)", "var(--chart-3, #95836D)", "var(--chart-4, #46836B)"];
const SECONDS = [0, 1, 2, 3, 4, 5];
const fmt1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : "–");
const signed = (v) => (v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(1)}`);
const isVideo = (shot) => /video/i.test(shot?.assetKind || "") || /\.(mp4|webm|mov)(\?|$)/i.test(shot?.assetUrl || "");
const pointId = (formatId, second) => `al-pt-${formatId}-${second}`;
// Link text is the site plus a short path hint; the full URL stays in href and title.
const linkLabel = (u) => {
  try {
    const url = new URL(u);
    const host = url.hostname.replace(/^www\./, "");
    const seg = url.pathname.split("/").filter(Boolean)[0] || "";
    return { host, hint: seg ? `/${seg.length > 22 ? `${seg.slice(0, 22)}…` : seg}${url.pathname.split("/").filter(Boolean).length > 1 ? "/…" : ""}` : "" };
  } catch { return { host: u, hint: "" }; }
};
const EvLink = ({ u }) => { const { host, hint } = linkLabel(u); return <a href={u} title={u} target="_blank" rel="noreferrer">{host}{hint ? <span className="al-linkhint">{hint}</span> : null}</a>; };

export default function Dashboard({ brief }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [room, setRoom] = useState([]);
  const [roomNote, setRoomNote] = useState("");
  const [picked, setPicked] = useState(null); // {formatId, second}; survives the 5 s refresh
  const [hidden, setHidden] = useState({}); // formatId -> true; survives the 5 s refresh
  const [hover, setHover] = useState(null); // {formatId, second}
  const [legendHover, setLegendHover] = useState(null);
  const [realtime, setRealtime] = useState(false); // true once a Base44 realtime event has arrived
  const [wrap, setWrap] = useState(null);
  const [width, setWidth] = useState(720);
  const preselected = useRef(false); // the largest flinch moment is preselected once, on the first data load only

  useEffect(() => {
    if (!data || preselected.current) return;
    preselected.current = true;
    let best = null;
    for (const f of data.formats || []) for (const m of f.moments || []) {
      const size = Math.abs(Number(m.size));
      if (Number.isFinite(size) && (!best || size > best.size)) best = { formatId: f.formatId, second: m.second, size };
    }
    if (best) setPicked((p) => p || { formatId: best.formatId, second: best.second });
  }, [data]);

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

  // The chart is drawn at the container's pixel width so labels stay readable on a phone.
  useEffect(() => {
    if (!wrap) return undefined;
    const measure = () => setWidth(Math.max(280, Math.round(wrap.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [wrap]);

  if (error && !data) return <div className="error" role="alert">Can't load results: {error}</div>;
  if (!data) return <p className="note">Loading results…</p>;

  const formats = data.formats || [];
  const byKey = [...formats].sort((a, b) => a.key.localeCompare(b.key));
  const color = (id) => COLORS[Math.max(0, byKey.findIndex((f) => f.formatId === id)) % COLORS.length];
  const measured = formats.filter((f) => f.testers > 0);
  const anyCamera = measured.length > 0;
  const visible = byKey.filter((f) => f.testers > 0 && !hidden[f.formatId]);
  const rec = data.recommendation;
  const pickedFormat = picked && formats.find((f) => f.formatId === picked.formatId);
  const links = [...new Set([...(rec?.links || []), ...room.filter((m) => roleOf(m)).flatMap((m) => m.links || [])])];
  const ranked = [...formats].sort((a, b) => (b.testers > 0) - (a.testers > 0) || b.score - a.score);
  const leader = anyCamera ? ranked[0] : null;
  const momentCount = formats.reduce((n, f) => n + f.moments.length, 0);
  const isApproved = (f) => rec?.status === "approved" && String(rec.formatName || "").trim().toLowerCase() === f.name.trim().toLowerCase();
  const pointOf = (f, s) => f?.perSecond.find((p) => p.second === s);
  const deltaOf = (f, s) => { const a = pointOf(f, s), b = pointOf(f, s - 1); return a && b ? a.engagement - b.engagement : null; };

  // Chart geometry, in real pixels.
  const W = width, H = width < 520 ? 280 : 380;
  const L = 34, R = 18, T = 30, B = 34;
  const x = (s) => L + (s / 5) * (W - L - R);
  const y = (v) => T + (1 - v / 100) * (H - T - B);
  const activeId = legendHover || hover?.formatId || (pickedFormat && !hidden[pickedFormat.formatId] ? pickedFormat.formatId : null);
  const crossSecond = hover ? hover.second : picked ? picked.second : null;

  const nearest = (e) => {
    if (!visible.length) return null;
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W, py = ((e.clientY - box.top) / box.height) * H;
    const second = Math.max(0, Math.min(5, Math.round(((px - L) / (W - L - R)) * 5)));
    let best = null, bestD = Infinity;
    for (const f of visible) {
      const p = pointOf(f, second);
      if (!p) continue;
      const d = Math.abs(y(p.engagement) - py);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best ? { formatId: best.formatId, second } : null;
  };
  const focusPoint = (formatId, second) => { setPicked({ formatId, second }); setHover({ formatId, second }); requestAnimationFrame(() => document.getElementById(pointId(formatId, second))?.focus()); };
  const onPointKey = (e, f, s) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicked({ formatId: f.formatId, second: s }); return; }
    if (e.key === "Escape") { setHover(null); return; }
    const i = visible.findIndex((v) => v.formatId === f.formatId);
    if (e.key === "ArrowRight") { e.preventDefault(); focusPoint(f.formatId, Math.min(5, s + 1)); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); focusPoint(f.formatId, Math.max(0, s - 1)); }
    else if (e.key === "ArrowDown" && visible.length) { e.preventDefault(); focusPoint(visible[(i + 1) % visible.length].formatId, s); }
    else if (e.key === "ArrowUp" && visible.length) { e.preventDefault(); focusPoint(visible[(i - 1 + visible.length) % visible.length].formatId, s); }
  };

  const exportCsv = () => {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [["format", "key", "second", "audience_attention_score", "change_from_previous_second", "away_share", "testers_with_camera", "flinch_moment"]];
    for (const f of byKey) for (const p of f.perSecond) {
      const d = deltaOf(f, p.second);
      const m = f.moments.find((mm) => mm.second === p.second);
      rows.push([q(f.name), q(f.key), p.second, f.testers ? p.engagement.toFixed(2) : "", f.testers && d != null ? d.toFixed(2) : "", f.testers ? p.awayShare.toFixed(3) : "", p.testers, q(m ? m.reason : "")]);
    }
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `flinch-per-second-${brief.id}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetView = () => { setHidden({}); setPicked(null); setHover(null); setLegendHover(null); };
  const isolate = (formatId) => { setHidden(Object.fromEntries(byKey.filter((f) => f.formatId !== formatId).map((f) => [f.formatId, true]))); setLegendHover(null); };
  const viewChanged = Boolean(picked) || Object.values(hidden).some(Boolean);
  const recApproved = rec?.status === "approved";
  const recWhen = rec?.approvedAt ? new Date(rec.approvedAt).toLocaleString() : "";
  const leaderIsRec = Boolean(leader && rec && String(rec.formatName || "").trim().toLowerCase() === leader.name.trim().toLowerCase());

  const hoverFormat = hover && visible.find((f) => f.formatId === hover.formatId);
  const hoverPoint = hoverFormat && pointOf(hoverFormat, hover.second);
  const hoverMoment = hoverFormat?.moments.find((m) => m.second === hover.second);

  const recommendation = (
    <section className={`al-panel al-rec ${!rec ? "" : recApproved ? "is-approved" : "is-rejected"}`} aria-label={!rec ? "Recommendation" : recApproved ? "Human-approved recommendation" : "Rejected recommendation"}>
      <p className="al-eyebrow">{!rec ? "Recommendation" : recApproved ? "Human-approved recommendation" : "Rejected recommendation"}</p>
      {!rec ? (
        <>
          <p className="al-empty-title">No recommendation yet.</p>
          <p className="note">None yet. The Scorer recommends a format in the research room, and a person approves it there.</p>
        </>
      ) : (
        <>
          {recApproved
            ? <h2 className="al-rec-title">Run {rec.formatName}.</h2>
            : <h2 className="al-rec-title">Rejected: the room recommended {rec.formatName}</h2>}
          <p className="al-rec-meta">
            <span className={`tag ${recApproved ? "ok" : "muted"}`}>{recApproved ? "Approved" : "Rejected"}{rec.approver ? ` by ${rec.approver}` : ""}</span>{" "}
            {recWhen ? <span className="note">{recWhen}</span> : null}
          </p>
          {!recApproved ? <p className="note">A person rejected this. It is not an instruction to run the format.</p> : null}
          {leader ? <p className="al-rec-data"><span className="al-k">Highest observed score</span><span>{leader.name} · {fmt1(leader.score)}</span>{recApproved && !leaderIsRec ? <span className="note">The approved format is not the highest observed score. The score is data; the approval is a person's decision.</span> : null}</p> : null}
          {rec.source === "transferred_by_hand" ? <p className="tag byhand" style={{ margin: "0.3rem 0" }}>Transferred by hand from the Oasis room</p> : <p className="note">Read from the Oasis room through the API.</p>}
          {rec.reportEmailedTo ? <p className="note">Report emailed to {rec.reportEmailedTo} (Base44 email).</p> : rec.reportEmailError ? <p className="note">The report email was not sent: {rec.reportEmailError}</p> : null}
          {(rec.proposedChanges || []).length ? <><h3 className="al-sub">Changes to make</h3><ul className="al-list">{rec.proposedChanges.map((c, i) => <li key={i}>{c}</li>)}</ul></> : null}
          {rec.uncertain ? <p className="note"><b>Still uncertain:</b> {rec.uncertain}</p> : null}
          {(rec.links || []).length ? <><h3 className="al-sub">Evidence cited</h3><ul className="al-links">{rec.links.map((u) => <li key={u}><EvLink u={u} /></li>)}</ul></> : null}
          <details className="al-details"><summary className="note">The Scorer's full message</summary><p className="al-pre">{prose(rec.text)}</p></details>
        </>
      )}
    </section>
  );

  const inspector = pickedFormat ? (() => {
    const s = picked.second;
    const p = pointOf(pickedFormat, s);
    const d = deltaOf(pickedFormat, s);
    const moment = pickedFormat.moments.find((m) => m.second === s);
    const shotIndex = Math.min(2, Math.floor(s / 2));
    const shot = pickedFormat.shots?.[shotIndex];
    const said = aboutMoment(room, pickedFormat.name, s);
    // Two different silences used to read the same. If nothing is pinned to this second, fall back to
    // what was said about the format and label it as such, rather than claiming nobody discussed it.
    const alsoSaid = said.length === 0 ? aboutFormat(room, pickedFormat.name) : [];
    const shown = said.length > 0 ? said : alsoSaid;
    const saidLinks = [...new Set(shown.flatMap((m) => m.links || []))];
    const hasCam = pickedFormat.testers > 0 && p;
    return (
      <section className="al-panel al-inspector" aria-label="Moment inspector" aria-live="polite">
        <div className="al-insp-head">
          <p className="al-eyebrow">{moment ? "Flinch moment" : "Moment inspector"}</p>
          <button className="btn ghost small" onClick={() => setPicked(null)}>Close</button>
        </div>
        <h2 className="al-insp-title"><i className="al-dot" style={{ background: color(pickedFormat.formatId) }} />{pickedFormat.name}</h2>
        <div className="al-insp-nums">
          <div><span className="al-k">Second</span><span className="al-v">{s}s</span></div>
          <div><span className="al-k">Score</span><span className="al-v">{hasCam ? fmt1(p.engagement) : "–"}</span></div>
          <div><span className="al-k">vs {s > 0 ? `${s - 1}s` : "prev"}</span><span className={`al-v ${hasCam && d != null ? (d > 0 ? "is-up" : d < 0 ? "is-down" : "") : ""}`}>{hasCam ? (s === 0 ? "first" : signed(d)) : "–"}</span></div>
        </div>
        <div className="al-secnav" role="group" aria-label="Second">
          {SECONDS.map((n) => <button key={n} className={n === s ? "is-on" : ""} aria-pressed={n === s} onClick={() => setPicked({ formatId: pickedFormat.formatId, second: n })}>{n}s{pickedFormat.moments.some((m) => m.second === n) ? <span className="al-flag" aria-label="flinch moment" /> : null}</button>)}
        </div>
        {!hasCam ? <p className="note">No camera signals for this format yet, so there is no score for this second.</p> : null}

        <div className="al-shot">
          <div className="al-thumb">
            {shot?.assetUrl ? (isVideo(shot)
              ? <video src={shot.assetUrl} muted playsInline preload="metadata" aria-label={`Shot ${shotIndex + 1} video`} />
              : <img src={shot.assetUrl} alt={`Shot ${shotIndex + 1}: ${shot.assetLabel || shot.assetKind || "asset"}`} loading="lazy" />
            ) : <span className="note">No asset</span>}
          </div>
          <div>
            <span className="al-k">On screen · Shot {shotIndex + 1} of 3</span>
            <p className="al-line">{shot?.line ? `“${shot.line}”` : "No line for this shot."}</p>
            <p className="note">{shot?.assetLabel || shot?.assetKind || "Asset label not available"}{shotIndex === 2 && pickedFormat.cta ? ` · call to action “${pickedFormat.cta}”` : ""}</p>
          </div>
        </div>

        <dl className="al-kv">
          <dt>What happened</dt><dd>{moment ? moment.reason : "Not flagged as a flinch moment by the backend."}</dd>
          <dt>Looked away or swiped</dt><dd>{hasCam ? `${Math.round(p.awayShare * 100)}% of testers` : "–"}</dd>
          <dt>Testers counted</dt><dd>{moment ? moment.testers : p ? p.testers : 0} with camera signals</dd>
          <dt>Signal breakdown</dt><dd className="al-muted">Only the look-away share is reported per second; the other camera signals are not broken out.</dd>
        </dl>

        {visible.length > 1 ? (
          <>
            <h3 className="al-sub">Same second, other formats</h3>
            <ul className="al-compare">
              {visible.map((f) => { const q = pointOf(f, s); const on = f.formatId === pickedFormat.formatId; return (
                <li key={f.formatId}><button className={on ? "is-on" : ""} aria-pressed={on} onClick={() => setPicked({ formatId: f.formatId, second: s })}><i className="al-dot" style={{ background: color(f.formatId) }} /><span className="al-cname">{f.name}</span><span className="al-num">{q ? fmt1(q.engagement) : "–"}</span></button></li>
              ); })}
            </ul>
          </>
        ) : null}

        <h3 className="al-sub">Research findings</h3>
        {roomNote ? <p className="note">The room can't be read right now: {roomNote}</p> : null}
        {!roomNote && shown.length === 0 ? <p className="note">No research findings for this moment yet. The teammates haven't discussed this format at all; send the table from the Research room page.</p> : null}
        {!roomNote && said.length === 0 && alsoSaid.length > 0 ? <p className="note">Nothing the teammates wrote points at second {s} specifically. What they said about {pickedFormat.name}:</p> : null}
        {shown.map((m) => <div className="al-msg" key={m.id}><span className="al-who">{ROLE_NAMES[roleOf(m)]}</span><div className="al-text">{prose(m.text).slice(0, 700) || "(structured block only)"}</div></div>)}
        {saidLinks.length ? <><h3 className="al-sub">Evidence links</h3><ul className="al-links">{saidLinks.map((u) => <li key={u}><EvLink u={u} /></li>)}</ul></> : null}
      </section>
    );
  })() : null;

  return (
    <div className="al">
      {error ? <div className="error" role="alert">Results are not refreshing: {error}</div> : null}

      <header className="al-header">
        <div>
          <p className="al-eyebrow">Audience Lab</p>
          <h1 className="al-title">{brief.product || "Untitled campaign"}</h1>
        </div>
        <div className="al-header-tags">
          {brief.status ? <span className="tag muted">Study: {String(brief.status).replace(/_/g, " ")}</span> : null}
          <span className="tag ok" title={realtime ? "Updates pushed by Base44 realtime" : "No realtime event yet; checking every 5 seconds"}><span className="livedot" />{realtime ? "Live · Base44 realtime" : "Live · checking every 5 s"}</span>
          <span className="tag warn">Experimental</span>
        </div>
      </header>

      <dl className="al-strip">
        {/* People, not passes. A phone can take the test again, so the headline counts distinct testers
            and the repeat passes are named underneath rather than folded into the number. */}
        <div><dt>People tested</dt><dd>{data.testers.people ?? data.testers.completed}{data.testers.repeatPasses > 0 ? <span className="al-strip-sub"> · {data.testers.completed} passes</span> : null}</dd></div>
        <div><dt>With camera signals</dt><dd>{data.testers.peopleWithCamera ?? data.testers.withCamera}</dd></div>
        <div><dt>Highest observed score</dt><dd className="al-strip-text">{leader ? <><i className="al-dot" style={{ background: color(leader.formatId) }} />{leader.name} <span className="al-strip-sub">{fmt1(leader.score)}</span></> : <span className="al-muted">No camera data yet</span>}</dd></div>
        <div><dt>Flinch moments</dt><dd>{momentCount}</dd></div>
      </dl>
      {(() => {
        // The warning is about how many PEOPLE were watched, which is what limits the claim. Repeat
        // passes add data but not independence, so they are said out loud rather than counted as testers.
        const people = data.testers.people ?? data.testers.completed;
        if (people === 0) return null;
        const repeats = data.testers.repeatPasses || 0;
        const tail = repeats > 0 ? ` ${data.testers.completed} passes in all: a repeat pass by the same phone is more data, not another opinion.` : "";
        return people < 10
          ? <p className="warnmsg">Small sample: {people} {people === 1 ? "person" : "people"}. Treat the ranking as a signal, not a result.{tail}</p>
          : repeats > 0 ? <p className="warnmsg">{people} people,{tail}</p> : null;
      })()}

      <div className="al-main">
        <section className="al-panel al-chartpanel" aria-label="Audience Attention Score per second">
          <div className="al-chart-head">
            <h2 className="al-h2">Audience Attention Score, per second</h2>
            <div className="al-chart-actions">
              <button className="btn ghost small" onClick={resetView} disabled={!viewChanged} title="Show all formats and clear the selection">Reset view</button>
              <button className="btn ghost small" onClick={exportCsv} disabled={!formats.length}>Export CSV</button>
            </div>
          </div>
          <p className="note al-chart-note">From camera signals (looking at the screen, facial movement, steady head), 0 to 100, averaged across testers. It reads the camera, not the brain. A simple starting formula, not a validated measure. Ringed points are flinch moments; click any point.</p>
          {formats.length === 0 ? <div className="warnmsg">No formats yet. Generate them on the Brief page.</div> : null}
          {formats.length > 0 && !anyCamera ? <div className="warnmsg">No camera signals yet. {data.testers.started ? "Testers so far watched without a camera, so only watch time is counted." : "Open the test and share the tester link."}</div> : null}

          <div className="al-legend" role="group" aria-label="Show or hide formats">
            {byKey.map((f) => {
              const off = !!hidden[f.formatId];
              return (
                <span key={f.formatId} className="al-legend-item">
                <button className={`al-toggle ${off ? "is-off" : ""}`} aria-pressed={!off} title={off ? "Show on chart" : "Hide from chart. Double-click to show only this format."}
                  onDoubleClick={() => isolate(f.formatId)}
                  onClick={() => setHidden((h) => ({ ...h, [f.formatId]: !h[f.formatId] }))}
                  onMouseEnter={() => !off && setLegendHover(f.formatId)} onMouseLeave={() => setLegendHover(null)} onFocus={() => !off && setLegendHover(f.formatId)} onBlur={() => setLegendHover(null)}>
                  <i className="al-swatch" style={{ background: off ? "transparent" : color(f.formatId), borderColor: color(f.formatId) }} />
                  {f.name} <span className="al-muted">({f.testers} tester{f.testers === 1 ? "" : "s"})</span>
                </button>
                {byKey.length > 1 ? <button className="al-only" onClick={() => isolate(f.formatId)} aria-label={`Show only ${f.name}`} title="Show only this format">Only</button> : null}
                </span>
              );
            })}
          </div>

          <div className="al-chartwrap" ref={setWrap}>
            <svg className="al-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Audience Attention Score at each measured second, 0 to 5, for each format. Use arrow keys on a point to move between seconds and formats."
              onPointerMove={(e) => setHover(nearest(e))} onPointerDown={(e) => setHover(nearest(e))} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
              onClick={(e) => { const n = nearest(e); if (n) setPicked(n); }}>
              <rect className="al-shotband" x={x(2)} y={T} width={x(4) - x(2)} height={H - T - B} />
              {[0, 25, 50, 75, 100].map((v) => <g key={v}><line className="al-grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text className="al-axis" x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
              {SECONDS.map((s) => <text key={s} className={`al-axis ${crossSecond === s ? "is-on" : ""}`} x={x(s)} y={H - 12} textAnchor="middle">{s}s</text>)}
              {[2, 4].map((s) => <line key={s} className="al-shotline" x1={x(s)} x2={x(s)} y1={T - 14} y2={H - B} />)}
              {[0, 2, 4].map((s, i) => <text key={s} className="al-shotlabel" x={x(s) + (s === 0 ? 0 : 6)} y={T - 12}>Shot {i + 1}</text>)}
              {crossSecond != null ? <line className="al-cross" x1={x(crossSecond)} x2={x(crossSecond)} y1={T} y2={H - B} /> : null}
              {visible.map((f) => {
                const dim = activeId && activeId !== f.formatId;
                return (
                  <g key={f.formatId} className="al-series" opacity={dim ? 0.22 : 1}>
                    <polyline fill="none" stroke={color(f.formatId)} strokeWidth={activeId === f.formatId ? 2.5 : 1.5} strokeLinejoin="round" strokeLinecap="round" points={f.perSecond.map((p) => `${x(p.second)},${y(p.engagement)}`).join(" ")} />
                    {f.perSecond.map((p) => {
                      const m = f.moments.find((mm) => mm.second === p.second);
                      const on = picked?.formatId === f.formatId && picked?.second === p.second;
                      const d = deltaOf(f, p.second);
                      const cx = x(p.second), cy = y(p.engagement);
                      return (
                        <g key={p.second} id={pointId(f.formatId, p.second)} className={`al-point ${on ? "is-on" : ""}`} tabIndex="0" role="button" aria-pressed={on}
                          aria-label={`${f.name}, second ${p.second}, score ${fmt1(p.engagement)}${d != null ? `, ${signed(d)} from the previous second` : ""}${m ? `, flinch moment: ${m.reason}` : ""}`}
                          onFocus={() => setHover({ formatId: f.formatId, second: p.second })} onBlur={() => setHover(null)} onKeyDown={(e) => onPointKey(e, f, p.second)}>
                          <circle cx={cx} cy={cy} r="14" fill="transparent" />
                          {m ? <circle cx={cx} cy={cy} r={on ? 11 : 9} fill="var(--surface, #fff)" stroke={color(f.formatId)} strokeWidth="2" /> : null}
                          {on && !m ? <circle cx={cx} cy={cy} r="8" fill="none" stroke={color(f.formatId)} strokeWidth="1.5" /> : null}
                          <circle cx={cx} cy={cy} r={m ? 4 : on ? 5 : 4} fill={color(f.formatId)} stroke="var(--surface, #fff)" strokeWidth="1" />
                          {m ? <text className="al-glyph" x={cx} y={cy - 14} textAnchor="middle" style={{ fill: color(f.formatId) }}>{m.direction === "up" ? "▲" : m.direction === "down" ? "▼" : "!"}</text> : null}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
            {hoverPoint ? (() => {
              const d = deltaOf(hoverFormat, hover.second);
              const px = x(hover.second), py = y(hoverPoint.engagement);
              const tipW = Math.min(230, W - 8); // fixed width, so the left edge can be clamped inside the chart
              const left = Math.max(4, Math.min(W - tipW - 4, px - tipW / 2));
              return (
                <div className={`al-tip ${py < 140 ? "is-below" : ""}`} style={{ left, top: py, width: tipW }} role="status">
                  <span className="al-tip-name"><i className="al-dot" style={{ background: color(hoverFormat.formatId) }} />{hoverFormat.name}</span>
                  <span className="al-tip-row"><span>Second {hover.second} · Shot {Math.min(3, Math.floor(hover.second / 2) + 1)}</span><b>{fmt1(hoverPoint.engagement)}</b></span>
                  <span className="al-tip-row al-tip-sub"><span>vs previous second</span><span>{hover.second === 0 ? "first second" : signed(d)}</span></span>
                  {hoverMoment ? <span className="al-tip-flag">Flinch: {hoverMoment.reason}</span> : null}
                </div>
              );
            })() : null}
          </div>
          <p className="note">Points are the 6 measured seconds (0–5); the lines only join them. Shading and dashed lines mark the three shots (0–2s, 2–4s, 4s on). {anyCamera && visible.length === 0 ? "All formats are hidden; switch one on above." : ""}</p>
        </section>

        <aside className="al-side">{inspector || recommendation}</aside>
      </div>

      <div className={`al-lower ${inspector ? "has-rec" : ""}`}>
        <section className="al-panel" aria-label="Creative rankings">
          <h2 className="al-h2">Creative rankings</h2>
          <p className="note">Score = average engagement across the 6 seconds × share who watched to the end. Observed in this test only; it does not prove which format will perform.</p>
          {formats.length === 0 ? <p className="note">No formats yet.</p> : null}
          <ol className="al-rank">
            {ranked.map((f, i) => (
              <li key={f.formatId}>
                <div className="al-rank-top">
                  <span className="al-rank-name"><span className="al-rank-n">{f.testers ? i + 1 : "–"}</span><i className="al-dot" style={{ background: color(f.formatId) }} />{f.name}
                    {leader && leader.formatId === f.formatId ? <span className="al-badge">Highest observed score</span> : null}
                    {isApproved(f) ? <span className="al-badge is-approved">Human-approved recommendation</span> : null}
                    {/* After an approved change is applied, the live cut is a new version that nobody has
                        watched yet. Saying so is the honest version of what used to happen silently: the
                        format dropped to 0.0 and fell to the bottom as though the change had ruined it. */}
                    {f.measuredVersion !== f.version ? <span className="al-badge">v{f.version} live · measured on v{f.measuredVersion}</span> : f.version > 1 ? <span className="al-badge">v{f.version}</span> : null}
                  </span>
                  <span className="al-rank-score">{f.testers ? fmt1(f.score) : "–"}</span>
                </div>
                <div className="al-bar" role="img" aria-label={f.testers ? `Score ${fmt1(f.score)} of 100` : "No score yet"}><span style={{ width: `${f.testers ? Math.max(0, Math.min(100, f.score)) : 0}%`, background: color(f.formatId) }} /></div>
                <div className="al-rank-meta">
                  <span>Avg engagement <b>{f.testers ? fmt1(f.avgEngagement) : "–"}</b></span>
                  <span>Finished <b>{f.viewers ? `${f.finished} of ${f.viewers} (${Math.round(f.finishedShare * 100)}%)` : "–"}</b></span>
                  <span>Testers <b>{f.testers}</b>{f.viewers > f.testers ? ` (+${f.viewers - f.testers} no camera)` : ""}</span>
                  <span>Flinch moments {f.moments.length ? f.moments.map((m) => <button key={m.second} className="al-chip" onClick={() => setPicked({ formatId: f.formatId, second: m.second })}>{m.second}s</button>) : <b>none</b>}</span>
                </div>
              </li>
            ))}
          </ol>
          {(() => {
            // The point of the whole loop: change the cut, test it again, see whether the change helped.
            // Only formats actually watched at two versions can say anything, so only those appear.
            const compared = ranked.filter((f) => (f.history || []).length >= 2);
            if (compared.length === 0) {
              const waiting = ranked.filter((f) => f.measuredVersion !== f.version);
              return waiting.length === 0 ? null : (
                <p className="note">{waiting.map((f) => `${f.name} v${f.version}`).join(", ")} {waiting.length === 1 ? "is" : "are"} live but not yet watched. Reopen the test and the before-and-after appears here once fresh passes arrive.</p>
              );
            }
            return (
              <div className="al-cmp">
                <h3 className="al-sub">Before and after the change</h3>
                <p className="note">Each row is the same format at two versions, measured the same way. A revision is only worth keeping if the number moved.</p>
                <ul className="al-cmp-list">
                  {compared.map((f) => {
                    const h = [...f.history].sort((a, b) => a.version - b.version);
                    const from = h[0], to = h[h.length - 1];
                    const d = to.score - from.score;
                    return (
                      <li key={f.key}>
                        <span className="al-cmp-name"><i className="al-dot" style={{ background: color(f.formatId) }} />{f.name}</span>
                        <span className="al-cmp-nums">v{from.version} {fmt1(from.score)} <span aria-hidden="true">&rarr;</span> v{to.version} {fmt1(to.score)}</span>
                        <span className={d > 0 ? "al-cmp-up" : d < 0 ? "al-cmp-down" : "al-cmp-flat"}>{d > 0 ? "+" : ""}{fmt1(d)}</span>
                        <span className="al-cmp-n">{from.testers} then {to.testers} testers with camera</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="note">Two small samples differ by chance as well as by the change. Treat a move as a signal to test further, not proof the edit worked.</p>
              </div>
            );
          })()}
        </section>
        {inspector ? recommendation : null}
      </div>

      <section className="al-panel" aria-label="Evidence">
        <h2 className="al-h2">Evidence</h2>
        <p className="note">Research sources the teammates cited in the room. The links are theirs; read a source before quoting it.</p>
        {links.length === 0 ? <p className="note" style={{ marginTop: "0.4rem" }}>{roomNote ? `The room can't be read right now: ${roomNote}` : "No sources cited yet."}</p> : <ul className="al-links">{links.map((u) => <li key={u}><EvLink u={u} /></li>)}</ul>}
      </section>
    </div>
  );
}
