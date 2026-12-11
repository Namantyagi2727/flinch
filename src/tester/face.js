// On-device face signals. The camera frames are read by MediaPipe Face Landmarker inside this page and reduced to
// six numbers per second. No frame, image or video is stored or sent anywhere: only the numbers leave this module.
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

const base = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "")}mp`;
const EXPRESSION = (name) => !/^eyeLook|^eyeBlink|^_neutral/.test(name); // facial movement, not gaze or blinks
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export async function startCamera(videoEl) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't open the camera.");
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 360 } }, audio: false });
  videoEl.srcObject = stream;
  videoEl.muted = true;
  videoEl.playsInline = true;
  await videoEl.play();
  return stream;
}

export async function loadTracker() {
  const files = await FilesetResolver.forVisionTasks(base);
  const make = (delegate) =>
    FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${base}/face_landmarker.task`, delegate },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
  try {
    return await make("GPU");
  } catch {
    return await make("CPU");
  }
}

/** Reads one frame. Returns null when no face is in view. */
function readFrame(tracker, videoEl, t) {
  const r = tracker.detectForVideo(videoEl, t);
  const shapes = r.faceBlendshapes?.[0]?.categories;
  const lm = r.faceLandmarks?.[0];
  if (!shapes || !lm) return null;
  const b = {};
  for (const c of shapes) b[c.categoryName] = c.score;
  // Head direction from the rotation part of the face transform (column-major 4x4).
  const m = r.facialTransformationMatrixes?.[0]?.data;
  let yaw = 0, pitch = 0;
  if (m) {
    yaw = Math.atan2(m[8], m[10]) * (180 / Math.PI);
    pitch = Math.asin(Math.max(-1, Math.min(1, -m[9]))) * (180 / Math.PI);
  }
  const eyesOff = Math.max(b.eyeLookOutLeft || 0, b.eyeLookOutRight || 0, b.eyeLookInLeft || 0, b.eyeLookInRight || 0, b.eyeLookUpLeft || 0, b.eyeLookUpRight || 0);
  const looking = Math.abs(yaw) < 22 && Math.abs(pitch) < 22 && eyesOff < 0.7;
  const blink = (b.eyeBlinkLeft || 0) > 0.5 && (b.eyeBlinkRight || 0) > 0.5;
  const expr = shapes.filter((c) => EXPRESSION(c.categoryName)).map((c) => c.score);
  return { looking, blink, nose: [lm[1].x, lm[1].y], expr, yaw, pitch };
}

/**
 * Runs the tracker about 8 times a second and hands back one summary per elapsed second through sample().
 * sample() returns {face_present, looking_at_screen, blink, head_motion, expression_change} for the frames since
 * the last call, each 0..1.
 */
export function createSampler(tracker, videoEl) {
  let frames = [];
  let prevExpr = null; // mean expression vector of the previous second
  let timer = null;
  let live = { face: false, looking: false };
  const tick = () => {
    try {
      if (videoEl.readyState >= 2) {
        const f = readFrame(tracker, videoEl, performance.now());
        frames.push(f);
        live = { face: Boolean(f), looking: Boolean(f?.looking) };
      }
    } catch {
      frames.push(null);
    }
  };
  return {
    start() {
      if (!timer) timer = setInterval(tick, 125);
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
    live: () => live,
    reset() {
      frames = [];
      prevExpr = null;
    },
    sample() {
      const all = frames;
      frames = [];
      const seen = all.filter(Boolean);
      if (all.length === 0 || seen.length === 0) {
        prevExpr = null;
        return { face_present: 0, looking_at_screen: 0, blink: 0, head_motion: 0, expression_change: 0 };
      }
      let move = 0;
      for (let i = 1; i < seen.length; i++) move += Math.hypot(seen[i].nose[0] - seen[i - 1].nose[0], seen[i].nose[1] - seen[i - 1].nose[1]);
      const mean = seen[0].expr.map((_, k) => seen.reduce((a, f) => a + f.expr[k], 0) / seen.length);
      let change = 0;
      if (prevExpr) change = mean.reduce((a, v, k) => a + Math.abs(v - prevExpr[k]), 0) / mean.length;
      prevExpr = mean;
      return {
        face_present: clamp01(seen.length / all.length),
        looking_at_screen: clamp01(seen.filter((f) => f.looking).length / seen.length),
        blink: seen.some((f) => f.blink) ? 1 : 0,
        head_motion: clamp01(move / 0.12), // 0.12 of the frame width travelled in a second counts as fully unsteady
        expression_change: clamp01(change / 0.06), // mean blendshape shift of 0.06 counts as a full change
      };
    },
  };
}

export function stopCamera(stream) {
  stream?.getTracks().forEach((t) => t.stop());
}
