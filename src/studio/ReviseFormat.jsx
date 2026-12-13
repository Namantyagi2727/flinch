// The step after approval. The room recommends a format and changes to it; a person approves; this
// applies them and writes a new version of that format. Until this existed the approved changes
// were only words in a record - the formats never changed. Nothing here renders video: a format is
// a shot list, and a revision is a new shot list that the sequence player can play immediately.
import { useEffect, useState } from "react";
import { call } from "../api.js";
import "./research.css";
import "./revise.css";

export default function ReviseFormat({ brief, onRevised }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [rec, setRec] = useState(null);

  // The approval lives on the Recommendation, so read it there. This used to key off the Brief's
  // status instead, which was wrong twice over: a brief reopened for more testers is back to
  // "testing", so a real approval left this button dead, and the only way to light it up was to
  // close the test and stop the QR code. The same engagement call the dashboard makes carries the
  // newest recommendation, so asking for it costs nothing new.
  useEffect(() => {
    let stop = false;
    const read = async () => {
      try {
        const d = await call("engagement", { briefId: brief.id });
        if (!stop) setRec(d.recommendation ?? null);
      } catch {
        /* the dashboard above shows the reason; the button simply stays off */
      }
    };
    read();
    const timer = setInterval(read, 5000);
    return () => { stop = true; clearInterval(timer); };
  }, [brief.id]);

  const changes = rec?.status === "approved" ? (rec.proposedChanges || []) : [];
  const approved = changes.length > 0;

  const run = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const out = await call("reviseFormat", { briefId: brief.id });
      setResult(out);
      if (onRevised) onRevised(out);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rr-card rr-revise">
      <h3>Apply the approved changes</h3>
      <p className="rr-sub">
        Rewrites the recommended format with the changes a person approved, through the same brand
        rules as the first draft. Saved as a new version. No video is rendered.
      </p>

      {!approved && (
        <p className="rr-empty">
          {rec?.status === "approved"
            ? `The approved recommendation names ${rec.formatName || "a format"} but proposes no changes to it, so there is nothing to rewrite. The Scorer lists the changes it wants in its recommendation; ask it again for one that carries them.`
            : "Nothing to apply yet. A person approves the Scorer's recommendation above first."}
        </p>
      )}

      {approved && (
        <>
          <h4>What will be applied to {rec.formatName}</h4>
          <ul className="rr-applied">
            {changes.map((c, i) => <li key={i}>{c}</li>)}
          </ul>
        </>
      )}

      <button className="rr-btn" onClick={run} disabled={busy || !approved}>
        {busy ? "Rewriting inside the brand rules…" : "Apply the approved changes"}
      </button>

      {error && <p className="rr-err">{error}</p>}

      {result && (
        <div className="rr-revised">
          <p className="rr-decision ok">
            {result.format.name} v{result.version} written from v{result.fromVersion}.
          </p>
          <ol className="rr-shots">
            {result.format.shots.map((s, i) => (
              <li key={i}>
                <span className="rr-shot-line">{s.line}</span>
                <span className="rr-shot-asset">{s.assetLabel || s.assetKind}</span>
              </li>
            ))}
          </ol>
          {result.appliedChanges?.length > 0 && (
            <>
              <h4>What it did with each change</h4>
              <ul className="rr-applied">
                {result.appliedChanges.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </>
          )}
          {result.rejectedLines?.length > 0 && (
            <p className="rr-rejected">
              {result.rejectedLines.length} line{result.rejectedLines.length === 1 ? "" : "s"} rejected
              by the brand rules on the way, and rewritten.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
