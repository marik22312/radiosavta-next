// One Web Audio analyser for the live stream, shared by every equalizer on
// the page (hero, dock). An <audio> element can only ever have one
// MediaElementSource, so this lives at module level rather than per component.
//
// Analysis is opt-in and fails safe:
// - The stream has to answer CORS requests. If it doesn't, the analyser reads
//   silence and routing the element through Web Audio mutes it, so the
//   element only gets crossOrigin="anonymous" once a probe request has proved
//   the server sends Access-Control-Allow-Origin, and only a load that started
//   in CORS mode is ever routed.
// - iOS suspends Web Audio when the screen locks, which would stop the radio
//   in the background, so it's skipped there.
// Wherever analysis isn't running, the equalizers keep their CSS animation.

export const BAR_COUNT = 4;

type Listener = (levels: ArrayLike<number>) => void;
type AvailabilityListener = (available: boolean) => void;

const REST = 0.3;
// Per-frame easing towards the target level: fast rise, slower fall.
const ATTACK = 0.55;
const RELEASE = 0.12;
// A playing stream that reads as pure silence for this long is treated as
// unanalysable (e.g. tainted by a CORS change) and the CSS animation returns.
const SILENCE_FALLBACK_MS = 2500;

let corsProbe: Promise<boolean> | null = null;
let corsOk = false;

let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let source: MediaElementAudioSourceNode | null = null;
let bins: Uint8Array | null = null;
let broken = false;

const levels = new Float32Array(BAR_COUNT).fill(REST);
const listeners = new Set<Listener>();
const availabilityListeners = new Set<AvailabilityListener>();
let available = false;
let frame: number | null = null;
let silentSince: number | null = null;

const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

const getAudioContextCtor = (): typeof AudioContext | undefined =>
  typeof window === "undefined"
    ? undefined
    : window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

export const isAnalysisSupported = () =>
  !!getAudioContextCtor() && typeof fetch !== "undefined" && !isIOS();

// Checks once whether the stream server allows cross-origin reads. Only the
// response headers are needed, so the request is aborted as soon as they land.
export const probeCors = (url: string): Promise<boolean> => {
  if (!corsProbe) {
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    corsProbe = fetch(url, {
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      signal: controller?.signal,
    })
      .then((res) => {
        controller?.abort();
        corsOk = res.ok;
        return corsOk;
      })
      .catch(() => false);
  }
  return corsProbe;
};

export const isCorsAllowed = () => corsOk;

const setAvailable = (next: boolean) => {
  if (next === available) return;
  available = next;
  availabilityListeners.forEach((cb) => cb(available));
};

// Creates (or resumes) the AudioContext. Browsers only allow that after a user
// gesture, so call it from one, or from the element's play event, which
// itself follows the play click.
export const ensureContext = () => {
  if (broken) return null;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    if (!context) {
      context = new Ctor();
    }
    if (context.state === "suspended") {
      context.resume().catch(() => undefined);
    }
  } catch {
    broken = true;
    return null;
  }
  return context;
};

// Routes the element through the analyser. `loadedWithCors` must say whether
// the element's current resource was requested in CORS mode: routing a
// no-CORS load would silence it. A routed element only sounds while the
// context runs, so routing waits until the context is running and never
// happens if the browser keeps it suspended.
export const connect = (audio: HTMLMediaElement, loadedWithCors: boolean) => {
  if (broken || !loadedWithCors) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (ctx.state !== "running") {
    ctx
      .resume()
      .then(() => {
        if (ctx.state === "running") route(ctx, audio);
      })
      .catch(() => undefined);
    return;
  }
  route(ctx, audio);
};

const route = (ctx: AudioContext, audio: HTMLMediaElement) => {
  if (broken) return;
  try {
    if (!source) {
      source = ctx.createMediaElementSource(audio);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      analyser.minDecibels = -85;
      analyser.maxDecibels = -25;
      bins = new Uint8Array(analyser.frequencyBinCount);
      source.connect(analyser);
      analyser.connect(ctx.destination);
    }
    silentSince = null;
    setAvailable(true);
    startLoop();
  } catch {
    // createMediaElementSource throws if something else already owns the
    // element. Leave the audio alone and keep the CSS animation.
    broken = true;
    setAvailable(false);
  }
};

// Frequency bin ranges (with fftSize 256 at 44.1/48 kHz each bin is ~170-190
// Hz): bass, low mids, mids, highs. Highs are boosted since music has far less
// energy up there.
const BANDS: Array<[number, number, number]> = [
  [1, 3, 1],
  [3, 8, 1.05],
  [8, 24, 1.2],
  [24, 64, 1.9],
];

const tick = () => {
  frame = null;
  if (!analyser || !bins || listeners.size === 0) return;

  analyser.getByteFrequencyData(bins);

  let total = 0;
  for (let b = 0; b < BAR_COUNT; b++) {
    const [from, to, gain] = BANDS[b];
    let sum = 0;
    for (let i = from; i < to; i++) sum += bins[i];
    total += sum;
    const raw = Math.min(1, (sum / (to - from) / 255) * gain);
    const target = REST + (1 - REST) * Math.pow(raw, 1.4);
    const current = levels[b];
    levels[b] =
      current + (target - current) * (target > current ? ATTACK : RELEASE);
  }

  const now = performance.now();
  if (total === 0) {
    silentSince = silentSince ?? now;
    if (now - silentSince > SILENCE_FALLBACK_MS) setAvailable(false);
  } else {
    silentSince = null;
    setAvailable(true);
  }

  listeners.forEach((cb) => cb(levels));
  frame = requestAnimationFrame(tick);
};

const startLoop = () => {
  if (frame === null && listeners.size > 0 && analyser) {
    frame = requestAnimationFrame(tick);
  }
};

export const subscribeLevels = (cb: Listener) => {
  listeners.add(cb);
  startLoop();
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
};

export const subscribeAvailability = (cb: AvailabilityListener) => {
  availabilityListeners.add(cb);
  cb(available);
  return () => {
    availabilityListeners.delete(cb);
  };
};

// Bars start from rest on the next play instead of where they stopped.
export const resetLevels = () => {
  levels.fill(REST);
  silentSince = null;
};
