import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from 'react-query';
import { useAuthStore } from '../../store/auth';
import api from '../../services/api';
import AnimeHeader from '../../components/Anime/AnimeHeader';
import EpisodeList from '../../components/Anime/EpisodeList';
import RecommendationsList from '../../components/Recommendations/RecommendationsList';
import ReviewSection from '../../components/Reviews/ReviewSection';
import CommentSection from '../../components/Comments/CommentSection';
import { Anime, Episode } from '../../types';
import './AnimeDetail.css';

export default function AnimeDetail() {
  const router = useRouter();
  const { slug } = router.query;
  const { user } = useAuthStore();
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);
  const [watchlistStatus, setWatchlistStatus] = useState<string | null>(null);
  const [userRating, setUserRating] = useState<number | null>(null);

  // Fetch anime details
  const { data: anime, isLoading: animeLoading, error: animeError } = useQuery(
    ['anime', slug],
    () => api.get(`/api/anime/by-slug/${slug}`).then((res) => res.data.data),
    { enabled: !!slug }
  );

  // Fetch episodes
  const { data: episodesResponse, isLoading: episodesLoading } = useQuery(
    ['episodes', anime?.id],
    () =>
      api
        .get(`/api/episodes/anime/${anime.id}?limit=100`)
        .then((res) => res.data.data),
    { enabled: !!anime }
  );

  // Fetch recommendations
  const { data: recommendations } = useQuery(
    ['recommendations', user?.id],
    () =>
      api.get(`/api/recommendations?limit=10`).then((res) => res.data.data),
    { enabled: !!user }
  );

  // Fetch reviews
  const { data: reviews } = useQuery(
    ['reviews', anime?.id],
    () =>
      api
        .get(`/api/reviews/anime/${anime.id}?limit=10`)
        .then((res) => res.data.data),
    { enabled: !!anime }
  );

  // Fetch user watchlist status
  useEffect(() => {
    if (!user || !anime) return;

    const fetchWatchlistStatus = async () => {
      try {
        const response = await api.get(
          `/api/watchlist/${user.id}/anime/${anime.id}`
        );
        setWatchlistStatus(response.data.data?.status);
        setUserRating(response.data.data?.rating);
      } catch (error) {
        // User hasn't added this anime to watchlist yet
      }
    };

    fetchWatchlistStatus();
  }, [user, anime]);

  // Set first episode as default
  useEffect(() => {
    if (episodesResponse && episodesResponse.length > 0) {
      setSelectedEpisode(episodesResponse[0]);
    }
  }, [episodesResponse]);

  const handleAddToWatchlist = async (status: string) => {
    if (!user) {
      router.push('/login');
      return;
    }

    try {
      await api.post(`/api/watchlist`, {
        anime_id: anime.id,
        status,
      });

      setWatchlistStatus(status);
    } catch (error) {
      console.error('Error adding to watchlist:', error);
    }
  };

  const handleRateAnime = async (rating: number) => {
    if (!user) {
      router.push('/login');
      return;
    }

    try {
      await api.post(`/api/anime/${anime.id}/rate`, { rating });
      setUserRating(rating);
    } catch (error) {
      console.error('Error rating anime:', error);
    }
  };

  if (animeLoading) {
    return <div className="loading">Loading anime details...</div>;
  }

  if (animeError || !anime) {
    return <div className="error">Failed to load anime</div>;
  }

  const episodes = episodesResponse || [];

  return (
    <div className="anime-detail-page">
      <AnimeHeader
        anime={anime}
        watchlistStatus={watchlistStatus}
        userRating={userRating}
        onAddToWatchlist={handleAddToWatchlist}
        onRateAnime={handleRateAnime}
      />

      <div className="content-container">
        <div className="main-content">
          {selectedEpisode && (
            <div className="episode-player-section">
              <h2>Now Playing: Episode {selectedEpisode.episode_number}</h2>
              {/* Video player will be rendered here */}
            </div>
          )}

          <EpisodeList
            episodes={episodes}
            selectedEpisode={selectedEpisode}
            onEpisodeSelect={setSelectedEpisode}
            isLoading={episodesLoading}
          />

          <CommentSection
            episodeId={selectedEpisode?.id}
            episodeNumber={selectedEpisode?.episode_number}
          />
        </div>

        <div className="sidebar">
          {recommendations && recommendations.length > 0 && (
            <RecommendationsList recommendations={recommendations} />
          )}

          {reviews && reviews.length > 0 && (
            <ReviewSection anime={anime} reviews={reviews} />
          )}
        </div>
      </div>
    </div>
  );
}
