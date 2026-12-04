import { useQuery } from "react-query";
import { getNowPlaying, NowPlayingResponse } from "../../api/NowPlaying.api";

// How often to poll while the live stream is on. Matches the API's cache.
const REFRESH_INTERVAL_MS = 15000;

// Icecast titles usually come as "Artist - Song".
const SEPARATOR = " - ";

export interface NowPlaying {
  song: string;
  artist: string;
}

// Stream titles often carry doubled spaces.
const clean = (value?: string | null) =>
  (value ?? "").replace(/\s+/g, " ").trim();

const splitStreamTitle = (text: string): NowPlaying | null => {
  const title = clean(text);
  const separatorAt = title.indexOf(SEPARATOR);
  if (separatorAt < 0) {
    return title ? { song: title, artist: "" } : null;
  }
  const artist = title.slice(0, separatorAt).trim();
  const song = title.slice(separatorAt + SEPARATOR.length).trim();
  if (!song) {
    return artist ? { song: artist, artist: "" } : null;
  }
  return { song, artist };
};

export const parseNowPlaying = (
  data?: NowPlayingResponse
): NowPlaying | null => {
  const track = data?.now_playing?.song;
  if (!data?.is_online || !track) {
    return null;
  }

  // AzuraCast already splits the metadata; fall back to the raw title.
  const title = clean(track.title);
  const nowPlaying = title
    ? { song: title, artist: clean(track.artist) }
    : splitStreamTitle(track.text);
  if (!nowPlaying) {
    return null;
  }

  // No artist on the track: credit the DJ when someone is broadcasting live.
  if (!nowPlaying.artist && data.live.is_live) {
    nowPlaying.artist = clean(data.live.streamer_name);
  }
  return nowPlaying;
};

// What's on the live stream right now (MAR-59), read from the station's
// Icecast metadata via AzuraCast. Polls only while the live stream is on,
// so idle visitors don't hit the API.
export const useNowPlaying = (isOn: boolean): NowPlaying | null => {
  const { data } = useQuery("nowPlaying", getNowPlaying, {
    enabled: isOn,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  return isOn ? parseNowPlaying(data) : null;
};
