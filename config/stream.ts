export const LIVE_STREAM_URL =
  process.env.LIVE_STREAN_URL ||
  "https://broadcast.radiosavta.com:8000/radio.mp3";

// AzuraCast's public now-playing API for the station behind the live
// stream. CORS-enabled and cached for 15s on the server.
export const NOW_PLAYING_URL =
  "https://broadcast.radiosavta.com/api/nowplaying/radiosavta";
