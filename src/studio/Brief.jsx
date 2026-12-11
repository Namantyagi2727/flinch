import React, { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { base44, call, db, errorText, testerUrl } from "../api.js";
import SequencePlayer from "../SequencePlayer.jsx";
import { OASIS_ROOM } from "../oasisRoom.js";
import "./brief.css";

// Brief: what the company gives Flinch, the four generated formats, and the tester link.

const lines = (text) => text.split("\n").map((s) => s.trim()).filter(Boolean);
const ROLES = [["signal", "Signal Analyst"], ["scene", "Scene Reader"], ["researcher", "Researcher"], ["strategist", "Format Strategist"], ["guard", "Brand Guard"], ["scorer", "Scorer"]];

export default function Brief({ brief, formats, reload }) {
  const [f, setF] = useState({
    product: brief.product || "",
    benefit: brief.benefit || "",
    audience: brief.audience || "",
    cta: brief.cta || "",
    brandRules: (brief.brandRules || []).join("\n"),
    oasisRoomId: brief.oasisRoomId || OASIS_ROOM.oasisRoomId,
    ...Object.fromEntries(ROLES.map(([k]) => [k, brief.oasisAgents?.[k] || OASIS_ROOM.oasisAgents[k]])),
  });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [label, setLabel] = useState("");
  const assets = brief.assets || [];
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const run = async (key, fn, done) => {
    if (busy) return;
    setBusy(key);
    setError("");
    setOk("");
    try {
      await fn();
      await reload();
      setOk(done);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  };

  const patch = () => ({
    product: f.product.trim(),
    benefit: f.benefit.trim(),
    audience: f.audience.trim(),
    cta: f.cta.trim(),
    brandRules: lines(f.brandRules),
    oasisRoomId: f.oasisRoomId.trim(),
    oasisAgents: Object.fromEntries(ROLES.map(([k]) => [k, f[k].trim()])),
  });

  const save = (e) => {
    e?.preventDefault();
    if (!f.product.trim()) return setError("The brief needs a product name.");
    run("save", () => db.Brief.update(brief.id, patch()), "Brief saved.");
  };

  const upload = async (files, asLogo) => {
    const list = [...files];
    if (list.length === 0) return;
    const bad = list.find((x) => !x.type.startsWith("image/") && !x.type.startsWith("video/"));
    if (bad) return setError(`"${bad.name}" isn't an image or a video.`);
    if (!asLogo && assets.length + list.length > 9) return setError("A brief takes at most 9 assets. Remove one first.");
    run("upload", async () => {
      if (asLogo) {
        const up = await base44.integrations.Core.UploadFile({ file: list[0] });
        await db.Brief.update(brief.id, { logoUrl: up.file_url });
        return;
      }
      const added = [];
      for (const file of list) {
        const up = await base44.integrations.Core.UploadFile({ file });
        added.push({ url: up.file_url, kind: file.type.startsWith("video/") ? "video" : "image", label: (list.length === 1 && label.trim()) || file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") });
      }
      await db.Brief.update(brief.id, { assets: [...assets, ...added] });
      setLabel("");
    }, asLogo ? "Logo uploaded." : "Assets uploaded.");
  };

  const relabel = (i, value) => run("label", () => db.Brief.update(brief.id, { assets: assets.map((a, k) => (k === i ? { ...a, label: value } : a)) }), "Label saved.");
  const removeAsset = (i) => window.confirm("Remove this asset?") && run("remove", () => db.Brief.update(brief.id, { assets: assets.filter((_, k) => k !== i) }), "Asset removed.");

  const generate = () =>
    run("generate", async () => {
      await db.Brief.update(brief.id, patch()); // generate from what is on screen
      await call("generateFormats", { briefId: brief.id });
    }, "Four formats generated inside the brand rules.");

  const setStatus = (status) => {
    if (status === "testing" && formats.length === 0) return setError("Generate the formats before opening the test.");
    run("status", () => db.Brief.update(brief.id, { status }), status === "testing" ? "The test is open. Share the tester link." : "The test is closed to new testers.");
  };


  const url = testerUrl(brief.id);
  const open = brief.status === "testing";
  const [copied, setCopied] = useState("");
  const urlRef = useRef(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link copied.");
    } catch {
      urlRef.current?.select();
      try { setCopied(document.execCommand("copy") ? "Link copied." : "Press Ctrl/Cmd+C to copy."); } catch { setCopied("Press Ctrl/Cmd+C to copy."); }
    }
    setTimeout(() => setCopied(""), 2500);
  };

  return (
    <div className="bf">
      {error ? <div className="error" role="alert">{error}</div> : null}
      {ok ? <div className="okmsg" role="status">{ok}</div> : null}

      <form className="bf-editor" onSubmit={save}>
        <div className="bf-cols">
          <section className="bf-col">
            <h2 className="bf-h">Product and brand rules</h2>
            <label className="field"><span>Product name</span><input type="text" value={f.product} onChange={set("product")} /></label>
            <label className="field"><span>One-line benefit</span><input type="text" value={f.benefit} onChange={set("benefit")} placeholder="Opens with one hand" /></label>
            <label className="field"><span>Audience</span><input type="text" value={f.audience} onChange={set("audience")} placeholder="Commuters who carry too much" /></label>
            <label className="field"><span>Call to action</span><input type="text" value={f.cta} onChange={set("cta")} placeholder="Try it today" /></label>
            <label className="field">
              <span>Brand rules (one per line; put banned words in "double quotes")</span>
              <textarea style={{ minHeight: "9rem" }} value={f.brandRules} onChange={set("brandRules")} placeholder={'Never say "best" or "guaranteed"\nOnly claim the one-handed open\nNo comparisons to other brands'} />
            </label>
            <details className="bf-adv">
              <summary>Advanced: Oasis room</summary>
              <label className="field"><span>Room id</span><input type="text" value={f.oasisRoomId} onChange={set("oasisRoomId")} /></label>
              {ROLES.map(([k, name]) => <label className="field" key={k}><span>{name} id</span><input type="text" value={f[k]} onChange={set(k)} /></label>)}
            </details>
          </section>

          <section className="bf-col">
            <h2 className="bf-h">Asset library <span className="bf-count">{assets.length} of 9</span></h2>
            <p className="note">6 to 9 short clips or still images, plus a logo. The label tells the generator what each one shows, so make it descriptive.</p>
            <div className="bf-assets">
              <div className="bf-asset">
                <div className="bf-thumb">{brief.logoUrl ? <img src={brief.logoUrl} alt="Logo" /> : <span>No logo</span>}</div>
                <div className="bf-asset-body">
                  <span className="bf-kind">Logo</span>
                  <label className="btn ghost small filebtn">{brief.logoUrl ? "Replace" : "Upload logo"}<input type="file" accept="image/*" onChange={(e) => upload(e.target.files, true)} /></label>
                </div>
              </div>
              {assets.map((a, i) => (
                <div className="bf-asset" key={a.url}>
                  <div className="bf-thumb">{a.kind === "video" ? <video src={a.url} muted playsInline preload="metadata" /> : <img src={a.url} alt="" />}</div>
                  <div className="bf-asset-body">
                    <span className="bf-kind">{a.kind === "video" ? "Video" : "Image"}</span>
                    <input type="text" defaultValue={a.label} aria-label="Asset label" onBlur={(e) => e.target.value.trim() !== (a.label || "") && relabel(i, e.target.value.trim())} />
                    <button type="button" className="btn ghost small" disabled={Boolean(busy)} onClick={() => removeAsset(i)}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="row" style={{ marginTop: "0.8rem" }}>
              <label className="btn small filebtn">{busy === "upload" ? "Uploading…" : "Upload assets"}<input type="file" accept="image/*,video/*" multiple disabled={Boolean(busy)} onChange={(e) => upload(e.target.files, false)} /></label>
            </div>
          </section>
        </div>
        <div className="bf-actions">
          <button className="btn" disabled={Boolean(busy)}>{busy === "save" ? "Saving…" : "Save brief"}</button>
          <button type="button" className="btn hot" disabled={Boolean(busy)} onClick={generate}>{busy === "generate" ? "Generating…" : formats.length ? "Generate again" : "Generate 4 formats"}</button>
        </div>
      </form>

      <section id="formats" className="bf-formats">
        <h2 className="bf-h">Formats</h2>
        <p className="note bf-lede">
          Four 6-second hooks, each 3 shots of 2 seconds with one on-screen line and the call to action on the last shot. An AI model picks the asset for each shot and writes the lines inside your brand rules; a line that breaks a rule is rejected and rewritten before anyone sees it. The four format shapes are a starting library written by the team, not a trained model. No video is generated: each format is a shot list played in order.
        </p>
        {busy === "generate" ? (
          <div className="bf-loading" role="status" aria-live="polite">
            <div className="bf-bar"><i /></div>
            <b>Generating four formats. This can take up to a minute.</b>
            <span className="note">Two model passes: first it writes the shot lists and lines, then it checks every line against your brand rules.</span>
          </div>
        ) : null}
        {formats.length === 0 ? (busy === "generate" ? null : <div className="warnmsg">No formats yet.</div>) : (
          <div className="bf-grid">{formats.map((fm) => <FormatCard key={fm.id} format={fm} assets={assets} />)}</div>
        )}
      </section>

      <section className="bf-testers">
        <h2 className="bf-h">Tester recruitment <span className={`tag ${open ? "ok" : "muted"}`}>{open ? "Open to testers" : "Closed"}</span></h2>
        <div className="bf-tester-grid">
          <div className="bf-qr"><QRCodeSVG value={url} size={240} bgColor="#FFFFFF" fgColor="#000000" level="M" includeMargin /></div>
          <div className="bf-tester-info">
            <ol className="bf-steps">
              <li>Scan the code with your phone camera. No login.</li>
              <li>Consent, then watch all four formats in random order while the front camera reads attention and facial response.</li>
              <li>Only numbers are sent. No video leaves the phone.</li>
            </ol>
            <div className="bf-linkrow">
              <input ref={urlRef} className="bf-url" readOnly value={url} aria-label="Tester link" onFocus={(e) => e.target.select()} />
              <button type="button" className="btn small" onClick={copy}>Copy link</button>
              <a className="btn ghost small" href={url} target="_blank" rel="noreferrer">Open</a>
            </div>
            <span className="note" role="status">{copied}</span>
            <div className="row" style={{ marginTop: "0.6rem" }}>
              {open ? <button type="button" className="btn ghost small" disabled={Boolean(busy)} onClick={() => setStatus("reviewed")}>Close the test</button> : <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => setStatus("testing")}>Open the test to testers</button>}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function FormatCard({ format }) {
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const shots = format.shots || [];
  return (
    <article className="bf-format">
      <div className="bf-stage">
        <div className="frame">
          <SequencePlayer format={format} playing={playing} runKey={run} onEnd={() => setPlaying(false)} showClock />
        </div>
        <button type="button" className="btn small" onClick={() => { setRun(run + 1); setPlaying(true); }}>{playing ? "Restart" : "Play"}</button>
      </div>
      <div className="bf-meta">
        <h3>{format.name} <span className="bf-ver">v{format.version}</span></h3>
        <ol className="bf-story">
          {shots.map((s, i) => (
            <li key={i}>
              <div className="bf-frame">
                {s.assetKind === "video" ? <video src={s.assetUrl} muted playsInline preload="metadata" /> : <img src={s.assetUrl} alt="" />}
              </div>
              <div>
                <span className="bf-shot">Shot {i + 1} · {s.assetLabel || s.assetKind}</span>
                <p>"{s.line}"</p>
                {i === shots.length - 1 && format.cta ? <span className="bf-cta">CTA: {format.cta}</span> : null}
              </div>
            </li>
          ))}
        </ol>
        {(format.rejectedLines || []).length ? (
          <details className="bf-rej"><summary>{format.rejectedLines.length} line{format.rejectedLines.length === 1 ? "" : "s"} rejected by the brand rules</summary>
            <ul>{format.rejectedLines.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </details>
        ) : null}
      </div>
    </article>
  );
}
