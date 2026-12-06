import React from "react";
import { usePlayerState } from "../../../providers/PlayerProvider/usePlayerState";

interface AudioPlayerProps {
  // Set to "anonymous" to load the stream in CORS mode, which Web Audio
  // analysis needs. Only pass it once the server is known to allow CORS:
  // otherwise the load fails.
  crossOrigin?: "anonymous";
}

export const AudioPlayer = React.forwardRef<HTMLAudioElement, AudioPlayerProps>(
  function AudioPlayer({ crossOrigin }, ref) {
    const { audioUrl } = usePlayerState();

    return (
      <>
        <audio ref={ref} src={audioUrl} crossOrigin={crossOrigin}></audio>
      </>
    );
  }
);
