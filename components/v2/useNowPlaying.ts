import { useCurrentSongTitle } from "../../hook/useCurrentSongTitle";

// How often to poll the stream metadata while the live stream is on.
const REFRESH_INTERVAL_MS = 10000;

// Icecast titles usually come as "Artist - Song".
const SEPARATOR = " - ";

export interface NowPlaying {
  song: string;
  artist: string;
}

export const parseStreamTitle = (
  streamTitle?: string,
  streamer?: string
): NowPlaying | null => {
  const title = streamTitle?.trim();
  if (!title) {
    return null;
  }

  const separatorAt = title.indexOf(SEPARATOR);
  if (separatorAt > 0) {
    const artist = title.slice(0, separatorAt).trim();
    const song = title.slice(separatorAt + SEPARATOR.length).trim();
    if (artist && song) {
      return { song, artist };
    }
  }

  // No artist in the title: fall back to whoever is on air.
  const onAir = streamer?.trim();
  return { song: title, artist: onAir && onAir !== "NA" ? onAir : "" };
};

// What's on the live stream right now (MAR-59), for the v2 player UI.
// Polls only while the live stream is on, so idle visitors don't hit the
// API. Shares the react-query cache with the rest of the site.
export const useNowPlaying = (isOn: boolean): NowPlaying | null => {
  const { songTitle, streamer } = useCurrentSongTitle({
    enabled: isOn,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  if (!isOn) {
    return null;
  }
  return parseStreamTitle(songTitle, streamer);
};
