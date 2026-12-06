import React, { useEffect, useRef, useState } from "react";
import { AudioPlayer } from "../FooterPlayer/AudioPlayer/AudioPlayer";
import { usePlayerBindings } from "../FooterPlayer/AudioPlayer/usePlayerBinding";
import { LIVE_STREAM_URL } from "../../config/stream";
import {
  connect,
  ensureContext,
  isAnalysisSupported,
  probeCors,
  resetLevels,
} from "./Equalizer/liveAnalyser";

// Full-page layouts don't render the footer player, which is what normally
// owns the <audio> element. This mounts it headless, driven by the shared
// PlayerProvider state, so every v2 control toggles the same stream.
//
// It also feeds the equalizers (MAR-71): once the stream server is known to
// allow CORS, the element loads in CORS mode and is routed through the shared
// analyser when it plays.
export const LiveAudio: React.FC = () => {
  const audioRef = useRef<HTMLAudioElement>(null);
  usePlayerBindings(audioRef);

  const [corsOk, setCorsOk] = useState(false);

  useEffect(() => {
    if (!isAnalysisSupported()) return;
    let cancelled = false;
    // Off the critical path: the answer is only needed by the first play.
    const run = () =>
      probeCors(LIVE_STREAM_URL).then((ok) => !cancelled && setCorsOk(ok));
    const idle = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout: number }) => number)
      | undefined;
    const handle = idle
      ? idle(run, { timeout: 3000 })
      : window.setTimeout(run, 1000);
    return () => {
      cancelled = true;
      const cancelIdle = (window as any).cancelIdleCallback;
      if (idle && cancelIdle) cancelIdle(handle);
      else window.clearTimeout(handle);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !corsOk) return;

    // Whether the resource now loading was requested in CORS mode. Fixed when
    // the load starts, so a load already under way when the probe finished
    // stays unrouted.
    let loadedWithCors = false;
    const onLoadStart = () => {
      loadedWithCors = audio.crossOrigin === "anonymous";
    };
    const onPlay = () => connect(audio, loadedWithCors);
    const onStop = () => resetLevels();
    // Browsers only start an AudioContext inside a user gesture, and the
    // element's playing event comes too late for Safari, so the context is
    // created (or resumed) on the press of any button, the play buttons
    // included.
    const onGesture = (e: Event) => {
      if ((e.target as Element | null)?.closest?.("button")) ensureContext();
    };

    audio.addEventListener("loadstart", onLoadStart);
    audio.addEventListener("playing", onPlay);
    audio.addEventListener("pause", onStop);
    audio.addEventListener("emptied", onStop);
    document.addEventListener("pointerdown", onGesture, true);
    document.addEventListener("keydown", onGesture, true);
    return () => {
      document.removeEventListener("pointerdown", onGesture, true);
      document.removeEventListener("keydown", onGesture, true);
      audio.removeEventListener("loadstart", onLoadStart);
      audio.removeEventListener("playing", onPlay);
      audio.removeEventListener("pause", onStop);
      audio.removeEventListener("emptied", onStop);
    };
  }, [corsOk]);

  return (
    <AudioPlayer
      ref={audioRef}
      crossOrigin={corsOk ? "anonymous" : undefined}
    />
  );
};
