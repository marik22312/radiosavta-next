import Axios from "axios";
import { NOW_PLAYING_URL } from "../config/stream";

// The subset of AzuraCast's now-playing response the site uses. AzuraCast
// reads it from the Icecast stream metadata.
export interface NowPlayingResponse {
  is_online: boolean;
  live: {
    is_live: boolean;
    streamer_name: string;
  };
  now_playing: {
    song: {
      // Raw stream title, usually "Artist - Title".
      text: string;
      artist: string;
      title: string;
    };
  } | null;
}

export const getNowPlaying = async () => {
  const { data } = await Axios.get<NowPlayingResponse>(NOW_PLAYING_URL);
  return data;
};
