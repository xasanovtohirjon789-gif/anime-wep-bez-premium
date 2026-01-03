import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WatchHistory {
  episode_id: string;
  anime_id: string;
  watched_at: number;
  watched_percentage: number;
}

interface PlayerStore {
  // Player state
  currentEpisodeId: string | null;
  currentAnimeId: string | null;
  currentTime: number;
  duration: number;
  isPaused: boolean;
  playbackSpeed: number;
  volume: number;
  isMuted: boolean;

  // Subtitle and audio
  selectedSubtitleLanguage: string | null;
  selectedAudioLanguage: string | null;
  selectedQuality: string;
  autoSubtitles: boolean;

  // Preferences
  resolutionPreference: '360p' | '480p' | '720p' | '1080p' | '4k';
  subtitlePreference: string | null;
  autoPlayNext: boolean;
  rememberWatchPosition: boolean;
  skipIntroStart?: number;
  skipIntroEnd?: number;
  skipOutroStart?: number;
  skipOutroEnd?: number;

  // Watch history
  watchHistory: WatchHistory[];

  // Actions
  setCurrentEpisode: (episodeId: string, animeId: string) => void;
  setPlaybackSpeed: (speed: number) => void;
  setVolume: (volume: number) => void;
  setIsMuted: (muted: boolean) => void;
  setSelectedSubtitle: (language: string | null) => void;
  setSelectedAudio: (language: string | null) => void;
  setSelectedQuality: (quality: string) => void;
  setResolutionPreference: (resolution: '360p' | '480p' | '720p' | '1080p' | '4k') => void;
  setAutoPlayNext: (auto: boolean) => void;
  setRememberWatchPosition: (remember: boolean) => void;
  setSkipIntro: (start?: number, end?: number) => void;
  setSkipOutro: (start?: number, end?: number) => void;
  addWatchHistory: (history: WatchHistory) => void;
  clearWatchHistory: () => void;
  getWatchPosition: (episodeId: string) => number;
}

export const usePlayerStore = create<PlayerStore>(
  persist(
    (set, get) => ({
      currentEpisodeId: null,
      currentAnimeId: null,
      currentTime: 0,
      duration: 0,
      isPaused: true,
      playbackSpeed: 1,
      volume: 1,
      isMuted: false,

      selectedSubtitleLanguage: null,
      selectedAudioLanguage: null,
      selectedQuality: 'auto',
      autoSubtitles: true,

      resolutionPreference: '1080p',
      subtitlePreference: 'en',
      autoPlayNext: true,
      rememberWatchPosition: true,

      watchHistory: [],

      setCurrentEpisode: (episodeId: string, animeId: string) =>
        set({ currentEpisodeId: episodeId, currentAnimeId: animeId }),

      setPlaybackSpeed: (speed: number) => set({ playbackSpeed: speed }),
      setVolume: (volume: number) => set({ volume }),
      setIsMuted: (muted: boolean) => set({ isMuted: muted }),
      setSelectedSubtitle: (language: string | null) =>
        set({ selectedSubtitleLanguage: language }),
      setSelectedAudio: (language: string | null) =>
        set({ selectedAudioLanguage: language }),
      setSelectedQuality: (quality: string) => set({ selectedQuality: quality }),
      setResolutionPreference: (resolution) =>
        set({ resolutionPreference: resolution }),
      setAutoPlayNext: (auto) => set({ autoPlayNext: auto }),
      setRememberWatchPosition: (remember) =>
        set({ rememberWatchPosition: remember }),
      setSkipIntro: (start, end) =>
        set({ skipIntroStart: start, skipIntroEnd: end }),
      setSkipOutro: (start, end) =>
        set({ skipOutroStart: start, skipOutroEnd: end }),

      addWatchHistory: (history: WatchHistory) => {
        const { watchHistory } = get();
        const existingIndex = watchHistory.findIndex(
          (h) => h.episode_id === history.episode_id
        );

        if (existingIndex !== -1) {
          watchHistory[existingIndex] = history;
        } else {
          watchHistory.push(history);
        }

        set({ watchHistory: [...watchHistory] });
      },

      clearWatchHistory: () => set({ watchHistory: [] }),

      getWatchPosition: (episodeId: string) => {
        const history = get().watchHistory.find((h) => h.episode_id === episodeId);
        return history ? history.watched_at : 0;
      },
    }),
    {
      name: 'player-store',
      version: 1,
    }
  )
);
