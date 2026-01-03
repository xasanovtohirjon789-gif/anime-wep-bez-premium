import React, { useState, useRef, useEffect, useCallback } from 'react';
import HLS from 'hls.js';
import DASH from 'dash.js';
import { usePlayerStore } from '../../store/player';
import PlayerControls from './PlayerControls';
import SubtitleSelector from './SubtitleSelector';
import AudioSelector from './AudioSelector';
import QualitySelector from './QualitySelector';
import PlaybackSpeedSelector from './PlaybackSpeedSelector';
import SkipButtons from './SkipButtons';
import './VideoPlayer.css';

interface VideoPlayerProps {
  episodeId: string;
  animeId: string;
  episodeNumber: number;
  hlsUrl?: string;
  dashUrl?: string;
  subtitles?: Array<{ language_code: string; language_name: string; file_path: string }>;
  audios?: Array<{ language_code: string; language_name: string; file_path: string }>;
  onTimeUpdate?: (time: number) => void;
  onEnded?: () => void;
  onReady?: () => void;
  isPremium?: boolean;
  showAds?: boolean;
  adPreroll?: string;
  adMidroll?: Array<{ time: number; file: string }>;
  adPostroll?: string;
}

export default function VideoPlayer({
  episodeId,
  animeId,
  episodeNumber,
  hlsUrl,
  dashUrl,
  subtitles = [],
  audios = [],
  onTimeUpdate,
  onEnded,
  onReady,
  isPremium = false,
  showAds = false,
  adPreroll,
  adMidroll = [],
  adPostroll
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPaused, setIsPaused] = useState(true);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedSubtitle, setSelectedSubtitle] = useState<string | null>(subtitles[0]?.language_code || null);
  const [selectedAudio, setSelectedAudio] = useState<string | null>(audios[0]?.language_code || null);
  const [selectedQuality, setSelectedQuality] = useState<string>('auto');
  const [qualities, setQualities] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hlsRef = useRef<HLS | null>(null);
  const dashRef = useRef<DASH.MediaPlayer | null>(null);

  const {
    addWatchHistory,
    skipIntroEnd,
    autoPlayNext,
    resolutionPreference,
    subtitlePreference
  } = usePlayerStore();

  // Initialize player with HLS or DASH
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const initializePlayer = async () => {
      try {
        setIsLoading(true);
        setError(null);

        if (hlsUrl && HLS.isSupported()) {
          const hls = new HLS();
          hlsRef.current = hls;
          hls.loadSource(hlsUrl);
          hls.attachMedia(video);

          hls.on(HLS.Events.MANIFEST_PARSED, () => {
            const availableQualities = hls.levels.map(level => `${level.height}p`);
            setQualities(['auto', ...availableQualities]);
            setIsLoading(false);
            onReady?.();
          });

          hls.on(HLS.Events.ERROR, (event, data) => {
            if (data.fatal) {
              setError('Failed to load video');
              setIsLoading(false);
            }
          });
        } else if (dashUrl) {
          const dash = DASH.MediaPlayer().create();
          dashRef.current = dash;
          dash.initialize(video, dashUrl, false);

          dash.on(DASH.MediaPlayer.events.STREAM_INITIALIZED, () => {
            setIsLoading(false);
            onReady?.();
          });

          dash.on(DASH.MediaPlayer.events.ERROR, () => {
            setError('Failed to load video');
            setIsLoading(false);
          });
        } else if (video.src) {
          setIsLoading(false);
          onReady?.();
        }
      } catch (err) {
        setError('Failed to initialize player');
        setIsLoading(false);
      }
    };

    initializePlayer();

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
      }
      if (dashRef.current) {
        dashRef.current.reset();
      }
    };
  }, [hlsUrl, dashUrl, onReady]);

  // Handle playback speed change
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Handle volume change
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Handle quality selection
  const handleQualityChange = (quality: string) => {
    setSelectedQuality(quality);

    if (quality === 'auto') {
      if (hlsRef.current) {
        hlsRef.current.currentLevel = -1;
      }
    } else if (hlsRef.current) {
      const levelIndex = hlsRef.current.levels.findIndex(
        level => `${level.height}p` === quality
      );
      if (levelIndex !== -1) {
        hlsRef.current.currentLevel = levelIndex;
      }
    }
  };

  // Handle subtitle change
  const handleSubtitleChange = (languageCode: string | null) => {
    setSelectedSubtitle(languageCode);
    // Implement subtitle loading logic
  };

  // Handle audio change
  const handleAudioChange = (languageCode: string | null) => {
    setSelectedAudio(languageCode);
    // Implement audio switching logic
  };

  // Handle fullscreen toggle
  const handleFullscreenToggle = async () => {
    const container = containerRef.current;
    if (!container) return;

    try {
      if (!isFullscreen) {
        if (container.requestFullscreen) {
          await container.requestFullscreen();
        }
      } else {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      }
      setIsFullscreen(!isFullscreen);
    } catch (err) {
      console.error('Fullscreen error:', err);
    }
  };

  // Handle play/pause
  const handlePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPaused) {
      video.play();
      setIsPaused(false);
    } else {
      video.pause();
      setIsPaused(true);
    }
  };

  // Update watch history
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;

    setCurrentTime(video.currentTime);
    onTimeUpdate?.(video.currentTime);

    addWatchHistory({
      episode_id: episodeId,
      anime_id: animeId,
      watched_at: Math.floor(video.currentTime),
      watched_percentage: Math.floor((video.currentTime / video.duration) * 100)
    });
  };

  // Handle video end
  const handleEnded = () => {
    setIsPaused(true);
    onEnded?.();

    if (autoPlayNext) {
      // Trigger next episode autoplay
    }
  };

  // Show/hide controls
  const handleMouseMove = () => {
    setShowControls(true);

    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }

    if (!isPaused) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
  };

  // Skip intro
  const handleSkipIntro = () => {
    const video = videoRef.current;
    if (video && skipIntroEnd) {
      video.currentTime = skipIntroEnd;
    }
  };

  return (
    <div
      ref={containerRef}
      className="video-player-container"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => !isPaused && setShowControls(false)}
    >
      {isLoading && (
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>Loading...</p>
        </div>
      )}

      {error && (
        <div className="error-message">
          <p>{error}</p>
        </div>
      )}

      <video
        ref={videoRef}
        className="video-element"
        onPlay={() => setIsPaused(false)}
        onPause={() => setIsPaused(true)}
        onTimeUpdate={handleTimeUpdate}
        onDurationChange={(e) => setDuration((e.target as HTMLVideoElement).duration)}
        onEnded={handleEnded}
        onClick={handlePlayPause}
      />

      {showControls && (
        <>
          <PlayerControls
            isPaused={isPaused}
            currentTime={currentTime}
            duration={duration}
            onPlayPause={handlePlayPause}
            onFullscreen={handleFullscreenToggle}
            onSeek={(time) => {
              const video = videoRef.current;
              if (video) video.currentTime = time;
            }}
          />

          <div className="top-controls">
            <h2>{`Episode ${episodeNumber}`}</h2>
          </div>

          <div className="right-controls">
            <SkipButtons
              showSkipIntro={skipIntroEnd ? true : false}
              onSkipIntro={handleSkipIntro}
              onSkipOutro={() => {
                // Handle skip outro
              }}
            />

            <QualitySelector
              qualities={qualities}
              selectedQuality={selectedQuality}
              onQualityChange={handleQualityChange}
            />

            {audios.length > 0 && (
              <AudioSelector
                audios={audios}
                selectedAudio={selectedAudio}
                onAudioChange={handleAudioChange}
              />
            )}

            {subtitles.length > 0 && (
              <SubtitleSelector
                subtitles={subtitles}
                selectedSubtitle={selectedSubtitle}
                onSubtitleChange={handleSubtitleChange}
              />
            )}

            <PlaybackSpeedSelector
              speed={playbackSpeed}
              onSpeedChange={setPlaybackSpeed}
            />
          </div>
        </>
      )}

      {!isPremium && showAds && (
        <div className="ads-container">
          {adPreroll && <div className="pre-roll-ad">{/* Ad player */}</div>}
        </div>
      )}
    </div>
  );
}
