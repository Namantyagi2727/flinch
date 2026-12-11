import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";

/**
 * Plays one cut: the rendered file when the cut has one, otherwise its shots back to back with the caption on top.
 * Reports viewing behaviour through callbacks; it keeps no study logic.
 *
 * props: videoUrl, shotUrls, caption, active (play/pause), muted, loop, controls,
 *        onWatch(deltaSec), onComplete(), onReplay(), onError(message)
 * ref:   position() -> seconds into the cut right now
 */
const CutPlayer = forwardRef(function CutPlayer(
  { videoUrl, shotUrls = [], caption = "", active = true, muted = true, loop = true, controls = false, onWatch, onComplete, onReplay, onError },
  ref,
) {
  const sources = videoUrl ? [videoUrl] : shotUrls.filter(Boolean);
  const key = sources.join("|");
  const [idx, setIdx] = useState(0);
  const [blocked, setBlocked] = useState(false); // autoplay refused: show a tap target
  const [failed, setFailed] = useState("");
  const video = useRef(null);
  const last = useRef(0);
  const durations = useRef([]);
  const finishedOnce = useRef(false);

  useEffect(() => {
    setIdx(0);
    setFailed("");
    durations.current = [];
    finishedOnce.current = false;
  }, [key]);

  useImperativeHandle(ref, () => ({
    position() {
      const before = durations.current.slice(0, idx).reduce((a, b) => a + (b || 0), 0);
      return before + (video.current?.currentTime || 0);
    },
  }));

  const tryPlay = () => {
    const v = video.current;
    if (!v) return;
    const p = v.play();
    if (p && typeof p.catch === "function") {
      p.then(() => setBlocked(false)).catch(() => {
        // Browsers refuse sound without a tap: fall back to muted, then to a tap target.
        if (!v.muted) {
          v.muted = true;
          v.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
        } else setBlocked(true);
      });
    }
  };

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = muted;
    if (active) tryPlay();
    else v.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, idx, key, muted]);

  if (sources.length === 0) return <div className="error">This cut has no video to play.</div>;
  if (failed) return <div className="error">{failed}</div>;

  const onEnded = () => {
    if (idx < sources.length - 1) {
      setIdx(idx + 1);
      return;
    }
    if (!finishedOnce.current) {
      finishedOnce.current = true;
      onComplete?.();
    }
    if (loop) {
      onReplay?.();
      if (sources.length === 1) {
        video.current.currentTime = 0;
        tryPlay();
      } else setIdx(0);
    }
  };

  return (
    <>
      <video
        ref={video}
        src={sources[idx]}
        playsInline
        preload="auto"
        controls={controls}
        onLoadedMetadata={(e) => {
          durations.current[idx] = e.currentTarget.duration;
          last.current = 0;
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          const d = t - last.current;
          if (d > 0 && d < 1.5) onWatch?.(d);
          last.current = t;
        }}
        onEnded={onEnded}
        onError={() => {
          const m = "This video could not be loaded.";
          setFailed(m);
          onError?.(m);
        }}
      />
      {!videoUrl && caption ? <div className="caption">{caption}</div> : null}
      {blocked && active ? (
        <button className="tapplay" onClick={tryPlay}>
          Tap to play
        </button>
      ) : null}
    </>
  );
});

export default CutPlayer;
