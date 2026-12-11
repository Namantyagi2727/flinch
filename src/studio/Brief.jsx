import React, { useState } from "react";
import { base44, db, errorText } from "../api.js";
import VeedFirstPerson from "./VeedFirstPerson.jsx";

// Brief: the question, the rules written before any answers, the shots, the competing cuts and the sealed predictions.

const lines = (text) => text.split("\n").map((s) => s.trim()).filter(Boolean);

export default function Brief({ study, shots, cuts, predictions, reload }) {
  return (
    <>
      <StudyForm study={study} cuts={cuts} reload={reload} />
      <Shots study={study} shots={shots} reload={reload} />
      <Cuts study={study} shots={shots} cuts={cuts} reload={reload} />
      <VeedFirstPerson cut={(cuts || []).find((c) => /first.?person/i.test(c.name || ""))} reload={reload} />
      <Predictions study={study} cuts={cuts} predictions={predictions} reload={reload} />
    </>
  );
}

function useSaver(reload) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const run = async (fn, done = "Saved.") => {
    if (busy) return;
    setBusy(true);
    setError("");
    setOk("");
    try {
      await fn();
      await reload();
      setOk(done);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const status = (
    <>
      {error ? <div className="error" role="alert">{error}</div> : null}
      {ok ? <div className="okmsg" role="status">{ok}</div> : null}
    </>
  );
  return { busy, run, status, setError };
}

function StudyForm({ study, cuts, reload }) {
  const locked = study.phase && study.phase !== "setup"; // rules are fixed once viewers can answer
  const [f, setF] = useState({
    title: study.title || "",
    brand: study.brand || "",
    question: study.question || "",
    mainMeasure: study.mainMeasure || "",
    secondaryMeasure: study.secondaryMeasure || "completion",
    recallRule: study.recallRule || "",
    lockedElements: (study.lockedElements || []).join("\n"),
    creativeRoomId: study.creativeRoomId || "",
    followupRoomId: study.followupRoomId || "",
    audience: study.oasisAgents?.audience || "",
    editor: study.oasisAgents?.editor || "",
    guard: study.oasisAgents?.guard || "",
    originalCutId: study.originalCutId || "",
  });
  const { busy, run, status, setError } = useSaver(reload);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = (e) => {
    e.preventDefault();
    if (!f.title.trim()) return setError("The study needs a title.");
    const patch = {
      title: f.title.trim(),
      brand: f.brand.trim(),
      question: f.question.trim(),
      secondaryMeasure: f.secondaryMeasure.trim(),
      lockedElements: lines(f.lockedElements),
      creativeRoomId: f.creativeRoomId.trim(),
      followupRoomId: f.followupRoomId.trim(),
      oasisAgents: { audience: f.audience.trim(), editor: f.editor.trim(), guard: f.guard.trim() },
      originalCutId: f.originalCutId,
    };
    if (!locked) Object.assign(patch, { mainMeasure: f.mainMeasure.trim(), recallRule: f.recallRule.trim() });
    run(() => db.Study.update(study.id, patch));
  };

  return (
    <form className="card" onSubmit={save}>
      <h2>Decision brief</h2>
      <div className="grid2" style={{ marginTop: "0.8rem" }}>
        <div>
          <label className="field"><span>Title</span><input type="text" value={f.title} onChange={set("title")} /></label>
          <label className="field"><span>Brand</span><input type="text" value={f.brand} onChange={set("brand")} /></label>
          <label className="field"><span>The question we're settling</span><textarea value={f.question} onChange={set("question")} placeholder="Does opening on the story or on the product make people understand what it does?" /></label>
          <label className="field">
            <span>Locked elements (one per line)</span>
            <textarea value={f.lockedElements} onChange={set("lockedElements")} placeholder={"Logo end card\nThe line \"hands-free\""} />
          </label>
          <label className="field">
            <span>Cut that ships if we do nothing</span>
            <select value={f.originalCutId} onChange={set("originalCutId")}>
              <option value="">Choose after adding cuts…</option>
              {cuts.filter((c) => c.origin !== "editor").map((c) => <option key={c.id} value={c.id}>{c.name} v{c.version}</option>)}
            </select>
          </label>
        </div>
        <div>
          <label className="field">
            <span>Main measure {locked ? "(fixed: viewers have started)" : "(fix this before any viewer answers)"}</span>
            <input type="text" value={f.mainMeasure} onChange={set("mainMeasure")} disabled={locked} placeholder="Explains the hands-free benefit unaided" />
          </label>
          <label className="field">
            <span>Recall rule {locked ? "(fixed)" : "(what counts as a yes, written before reading answers)"}</span>
            <textarea value={f.recallRule} onChange={set("recallRule")} disabled={locked} placeholder="Yes if the answer names the product or what it looks like without being prompted." />
          </label>
          <label className="field"><span>Secondary measure</span><input type="text" value={f.secondaryMeasure} onChange={set("secondaryMeasure")} /></label>
          <details>
            <summary className="note" style={{ cursor: "pointer", marginBottom: "0.6rem" }}>Oasis room and teammates</summary>
            <label className="field"><span>Creative room id</span><input type="text" value={f.creativeRoomId} onChange={set("creativeRoomId")} /></label>
            <label className="field"><span>Private follow-up room id</span><input type="text" value={f.followupRoomId} onChange={set("followupRoomId")} /></label>
            <label className="field"><span>Audience teammate id</span><input type="text" value={f.audience} onChange={set("audience")} /></label>
            <label className="field"><span>Editor teammate id</span><input type="text" value={f.editor} onChange={set("editor")} /></label>
            <label className="field"><span>Brand Guard teammate id</span><input type="text" value={f.guard} onChange={set("guard")} /></label>
          </details>
        </div>
      </div>
      {status}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save brief"}</button>
    </form>
  );
}

function Shots({ study, shots, reload }) {
  const [f, setF] = useState({ label: "", videoUrl: "", durationSec: "", transcript: "", locked: false });
  const [file, setFile] = useState(null);
  const { busy, run, status, setError } = useSaver(reload);

  const add = (e) => {
    e.preventDefault();
    if (!f.label.trim()) return setError("Give the shot a label.");
    if (!file && !f.videoUrl.trim()) return setError("Choose a video file or paste a video URL for the shot.");
    if (file && !file.type.startsWith("video/")) return setError("That file isn't a video.");
    run(async () => {
      let videoUrl = f.videoUrl.trim();
      let durationSec = Number(f.durationSec) || 0;
      if (file) {
        const up = await base44.integrations.Core.UploadFile({ file });
        videoUrl = up.file_url;
        if (!durationSec) durationSec = await fileDuration(file);
      }
      await db.Shot.create({ studyId: study.id, label: f.label.trim(), videoUrl, durationSec, transcript: f.transcript.trim(), locked: f.locked });
      setF({ label: "", videoUrl: "", durationSec: "", transcript: "", locked: false });
      setFile(null);
    }, "Shot added.");
  };

  return (
    <div className="card">
      <h2>Shots</h2>
      <p className="note">The approved footage. Every cut, including the Editor's third cut, is built only from these.</p>
      {shots.length ? (
        <table className="t" style={{ margin: "0.6rem 0" }}>
          <thead><tr><th>Label</th><th>Seconds</th><th>What's said</th><th>Id (for the Editor)</th><th /></tr></thead>
          <tbody>
            {shots.map((s) => (
              <tr key={s.id}>
                <td><a href={s.videoUrl} target="_blank" rel="noreferrer"><b>{s.label}</b></a> {s.locked ? <span className="tag hot">Locked</span> : null}</td>
                <td>{s.durationSec ? Number(s.durationSec).toFixed(1) : "–"}</td>
                <td>{s.transcript}</td>
                <td className="mono">{s.id}</td>
                <td><button className="btn ghost small" disabled={busy} onClick={() => window.confirm(`Remove shot "${s.label}"?`) && run(() => db.Shot.delete(s.id), "Shot removed.")}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="warnmsg">No shots yet. Add at least the shots both openings use.</p>}
      <form onSubmit={add} className="grid2">
        <div>
          <label className="field"><span>Label</span><input type="text" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Hook: spilled coffee" /></label>
          <label className="field"><span>Video file</span><input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
          <label className="field"><span>…or video URL</span><input type="url" value={f.videoUrl} onChange={(e) => setF({ ...f, videoUrl: e.target.value })} /></label>
        </div>
        <div>
          <label className="field"><span>What's said in the shot</span><textarea value={f.transcript} onChange={(e) => setF({ ...f, transcript: e.target.value })} /></label>
          <label className="row" style={{ marginBottom: "0.9rem" }}>
            <input type="checkbox" checked={f.locked} onChange={(e) => setF({ ...f, locked: e.target.checked })} /> Locked: must stay in every cut, unchanged
          </label>
          <button className="btn" disabled={busy}>{busy ? "Uploading…" : "Add shot"}</button>
        </div>
      </form>
      {status}
    </div>
  );
}

function fileDuration(file) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(Number.isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : 0);
    };
    v.onerror = () => resolve(0);
    v.src = URL.createObjectURL(file);
  });
}

function Cuts({ study, shots, cuts, reload }) {
  const [f, setF] = useState({ name: "", origin: "creator", caption: "", shotIds: [] });
  const { busy, run, status, setError } = useSaver(reload);
  const label = (id) => shots.find((s) => s.id === id)?.label || "missing shot";
  const started = study.phase && study.phase !== "setup";

  const add = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setError("Name the cut, for example \"Story open\".");
    if (f.shotIds.length === 0) return setError("Pick the shots for this cut, in play order.");
    const missingLocked = shots.filter((s) => s.locked && !f.shotIds.includes(s.id));
    if (missingLocked.length) return setError(`This cut leaves out locked shots: ${missingLocked.map((s) => s.label).join(", ")}.`);
    run(async () => {
      await db.Cut.create({ studyId: study.id, name: f.name.trim(), version: 1, shotIds: f.shotIds, caption: f.caption.trim(), origin: f.origin, status: "live" });
      setF({ name: "", origin: f.origin === "creator" ? "client" : "creator", caption: "", shotIds: [] });
    }, "Cut added.");
  };

  return (
    <div className="card">
      <h2>Cuts</h2>
      <p className="note">The two competing openings. The Editor's third cut appears here after a person approves it in the Room.</p>
      {cuts.length ? (
        <table className="t" style={{ margin: "0.6rem 0" }}>
          <thead><tr><th>Cut</th><th>From</th><th>Shots in order</th><th>Caption</th><th /></tr></thead>
          <tbody>
            {cuts.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b> v{c.version} {study.originalCutId === c.id ? <span className="tag muted">Ships otherwise</span> : null} {study.thirdCutId === c.id ? <span className="tag ok">Third cut</span> : null}</td>
                <td>{c.origin}{c.approvedBy ? <div className="note">approved by {c.approvedBy}</div> : null}</td>
                <td>{(c.shotIds || []).map(label).join(" → ")}</td>
                <td>{c.caption}</td>
                <td>{!started && c.origin !== "editor" ? <button className="btn ghost small" disabled={busy} onClick={() => window.confirm(`Remove cut "${c.name}"?`) && run(() => db.Cut.delete(c.id), "Cut removed.")}>Remove</button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {started ? <p className="note">Viewers have started, so the competing cuts are fixed.</p> : (
        <form onSubmit={add}>
          <div className="grid2">
            <div>
              <label className="field"><span>Name</span><input type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Story open" /></label>
              <label className="field">
                <span>Whose cut</span>
                <select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })}>
                  <option value="creator">Creator's</option>
                  <option value="client">Client's</option>
                </select>
              </label>
              <label className="field"><span>Caption on screen</span><input type="text" value={f.caption} onChange={(e) => setF({ ...f, caption: e.target.value })} /></label>
            </div>
            <div>
              <label className="field"><span>Shots, in play order (click to add)</span></label>
              <div className="row">
                {shots.map((s) => <button type="button" key={s.id} className="btn ghost small" onClick={() => setF({ ...f, shotIds: [...f.shotIds, s.id] })}>+ {s.label}</button>)}
                {shots.length === 0 ? <span className="note">Add shots first.</span> : null}
              </div>
              <p style={{ margin: "0.7rem 0" }}>{f.shotIds.length ? f.shotIds.map(label).join(" → ") : <span className="note">No shots picked.</span>}</p>
              {f.shotIds.length ? <button type="button" className="btn ghost small" onClick={() => setF({ ...f, shotIds: f.shotIds.slice(0, -1) })}>Undo last shot</button> : null}
            </div>
          </div>
          <button className="btn" disabled={busy} style={{ marginTop: "0.6rem" }}>{busy ? "Saving…" : "Add cut"}</button>
        </form>
      )}
      {status}
    </div>
  );
}

function Predictions({ study, cuts, predictions, reload }) {
  const [f, setF] = useState({ author: "creator", favouredCutId: "", claim: "" });
  const { busy, run, status, setError } = useSaver(reload);
  const taken = (a) => predictions.some((p) => p.author === a);

  const add = (e) => {
    e.preventDefault();
    if (taken(f.author)) return setError(`The ${f.author} already sealed a prediction. It can't be changed.`);
    if (!f.favouredCutId) return setError("Pick the cut you expect to win.");
    if (!f.claim.trim()) return setError("Write what you expect to happen and why.");
    run(async () => {
      await db.Prediction.create({ studyId: study.id, author: f.author, favouredCutId: f.favouredCutId, claim: f.claim.trim(), sealed: true, createdAt: new Date().toISOString() });
      setF({ author: f.author === "creator" ? "client" : "creator", favouredCutId: "", claim: "" });
    }, "Prediction sealed. It stays hidden until the Decision page unseals it.");
  };

  return (
    <div className="card">
      <h2>Private predictions</h2>
      <p className="note">Each side writes down which cut they'd ship and why, before any viewer sees anything. Sealed until the results are in.</p>
      <div className="grid2" style={{ margin: "0.7rem 0" }}>
        {predictions.map((p) => (
          <div className="sealed" key={p.id}>
            <b style={{ textTransform: "capitalize" }}>{p.author}</b> · {p.sealed ? "sealed" : "unsealed"} {p.createdAt ? new Date(p.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
            <div className="note">{p.sealed ? "Hidden until the Decision page." : `${cuts.find((c) => c.id === p.favouredCutId)?.name || "A cut"}: ${p.claim}`}</div>
          </div>
        ))}
      </div>
      {taken("creator") && taken("client") ? <p className="note">Both sides have sealed their prediction.</p> : (
        <form onSubmit={add} className="grid2">
          <div>
            <label className="field">
              <span>Who is predicting</span>
              <select value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })}>
                <option value="creator">Creator</option>
                <option value="client">Client</option>
              </select>
            </label>
            <label className="field">
              <span>Cut they'd ship</span>
              <select value={f.favouredCutId} onChange={(e) => setF({ ...f, favouredCutId: e.target.value })}>
                <option value="">Choose…</option>
                {cuts.filter((c) => c.origin !== "editor").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
          <div>
            <label className="field"><span>What they expect, and why</span><textarea value={f.claim} onChange={(e) => setF({ ...f, claim: e.target.value })} /></label>
            <button className="btn" disabled={busy}>{busy ? "Sealing…" : "Seal prediction"}</button>
          </div>
        </form>
      )}
      {status}
    </div>
  );
}
