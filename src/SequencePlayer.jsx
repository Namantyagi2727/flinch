import React, { useEffect, useRef, useState } from "react";

export const SHOT_SECONDS = 2;
export const TOTAL_SECONDS = 6;

/**
 * Plays one format: 3 shots of 2 seconds, one on-screen line per shot, the call to action on the last shot.
 * Nothing is rendered to a video file; the format is structured data played in order.
 * props: format {shots:[{assetUrl, assetKind, line}], cta}, playing, runKey (change to restart),
 *        onSecond(s) at the end of each second 0..5, onEnd()
 */
export default function SequencePlayer({ format, playing, runKey = 0, onSecond, onEnd, showClock = false }) {
  const [elapsed, setElapsed] = useState(0);
  const cb = useRef({ onSecond, onEnd });
  cb.current = { onSecond, onEnd };

  useEffect(() => {
    setElapsed(0);
  }, [runKey, format]);

  useEffect(() => {
    if (!playing) return;
    const started = performance.now() - elapsed * 1000;
    let lastSecond = Math.floor(elapsed);
    let raf;
    const loop = () => {
      const t = Math.min(TOTAL_SECONDS, (performance.now() - started) / 1000);
      while (lastSecond < Math.floor(t) && lastSecond < TOTAL_SECONDS) {
        cb.current.onSecond?.(lastSecond);
        lastSecond += 1;
      }
      setElapsed(t);
      if (t >= TOTAL_SECONDS) return cb.current.onEnd?.();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, runKey, format]);

  const shots = format?.shots || [];
  const idx = Math.min(shots.length - 1, Math.floor(elapsed / SHOT_SECONDS));
  return (
    <div className="seq">
      {shots.map((s, i) => (
        <Shot key={`${runKey}-${i}`} shot={s} active={i === idx} playing={playing && i === idx} />
      ))}
      {shots[idx] ? <div className="seq-line">{shots[idx].line}</div> : null}
      {idx === shots.length - 1 && format?.cta ? <div className="seq-cta">{format.cta}</div> : null}
      <div className="seq-bar"><i style={{ width: `${(elapsed / TOTAL_SECONDS) * 100}%` }} /></div>
      {showClock ? <div className="seq-clock">{elapsed.toFixed(1)}s</div> : null}
    </div>
  );
}

// First-frame still for a video asset, served from this site: stills/<file name without the upload hash>.jpg
const stillFor = (url) => {
  const name = String(url || "").split("/").pop().split("?")[0].replace(/^[0-9a-f]{16,}_/i, "").replace(/\.[a-z0-9]+$/i, "");
  return name ? `/stills/${name}.jpg` : undefined;
};

function Shot({ shot, active, playing }) {
  const v = useRef(null);
  const [failed, setFailed] = useState(false); // the phone refused to play this clip: show its still instead
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    // iOS only autoplays a video that is muted and inline as real attributes, not just React props.
    el.muted = true;
    el.defaultMuted = true;
    el.setAttribute("muted", "");
    el.setAttribute("playsinline", "");
    el.setAttribute("webkit-playsinline", "");
    if (playing) {
      try { el.currentTime = 0; } catch { /* not loaded yet */ }
      const p = el.play();
      if (p && p.catch) p.catch(() => setFailed(true));
    } else el.pause();
  }, [playing]);
  const style = { opacity: active ? 1 : 0 };
  if (shot.assetKind !== "video") return <img src={shot.assetUrl} alt="" style={style} />;
  const poster = stillFor(shot.assetUrl);
  if (failed) return <img src={poster} alt="" style={style} />;
  return <video ref={v} src={shot.assetUrl} poster={poster} muted playsInline preload="auto" style={style} onError={() => setFailed(true)} />;
}
