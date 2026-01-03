import { useState, useEffect } from 'react';
import { useQuery } from 'react-query';
import { useRouter } from 'next/router';
import { useAuthStore } from '../store/auth';
import api from '../services/api';
import Hero from '../components/Home/Hero';
import AnimeCarousel from '../components/Home/AnimeCarousel';
import FeaturedAnime from '../components/Home/FeaturedAnime';
import ContinueWatching from '../components/Home/ContinueWatching';
import RecommendedForYou from '../components/Home/RecommendedForYou';
import SearchBar from '../components/SearchBar';
import { Anime } from '../types';
import './Home.css';

export default function Home() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);

  // Fetch popular anime
  const { data: popularAnime, isLoading: popularLoading } = useQuery(
    'popular-anime',
    () => api.get('/anime/popular?limit=20').then((res) => res.data.data),
    { staleTime: 5 * 60 * 1000 }
  );

  // Fetch trending anime
  const { data: trendingAnime, isLoading: trendingLoading } = useQuery(
    'trending-anime',
    () => api.get('/anime/trending?limit=20').then((res) => res.data.data),
    { staleTime: 5 * 60 * 1000 }
  );

  // Fetch featured anime
  const { data: featuredAnime, isLoading: featuredLoading } = useQuery(
    'featured-anime',
    () => api.get('/anime/featured?limit=5').then((res) => res.data.data),
    { staleTime: 5 * 60 * 1000 }
  );

  // Fetch continue watching
  const { data: continueWatching } = useQuery(
    ['continue-watching', user?.id],
    () => api.get(`/watch-history/${user?.id}/continue-watching`).then((res) => res.data.data),
    { enabled: !!user }
  );

  // Fetch recommendations
  const { data: recommendations } = useQuery(
    ['recommendations', user?.id],
    () => api.get('/recommendations?limit=20').then((res) => res.data.data),
    { enabled: !!user }
  );

  // Fetch genres
  const { data: genres } = useQuery(
    'genres',
    () => api.get('/anime/genres').then((res) => res.data.data),
    { staleTime: 24 * 60 * 60 * 1000 }
  );

  const handleAnimeClick = (slug: string) => {
    router.push(`/anime/${slug}`);
  };

  const handleSearch = (query: string) => {
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <div className="home-page">
      <Hero animes={featuredAnime || []} isLoading={featuredLoading} />

      <div className="home-container">
        <SearchBar onSearch={handleSearch} />

        {user && continueWatching && continueWatching.length > 0 && (
          <section className="section">
            <h2>Continue Watching</h2>
            <ContinueWatching items={continueWatching} onItemClick={handleAnimeClick} />
          </section>
        )}

        <section className="section">
          <h2>Popular Right Now</h2>
          <AnimeCarousel
            animes={popularAnime || []}
            isLoading={popularLoading}
            onAnimeClick={handleAnimeClick}
          />
        </section>

        <section className="section">
          <h2>Trending This Week</h2>
          <AnimeCarousel
            animes={trendingAnime || []}
            isLoading={trendingLoading}
            onAnimeClick={handleAnimeClick}
          />
        </section>

        {user && recommendations && recommendations.length > 0 && (
          <section className="section">
            <h2>Recommended For You</h2>
            <RecommendedForYou
              recommendations={recommendations}
              onRecommendationClick={handleAnimeClick}
            />
          </section>
        )}

        <section className="section">
          <h2>Browse by Genre</h2>
          <div className="genre-grid">
            {genres?.map((genre: string) => (
              <div
                key={genre}
                className={`genre-card ${selectedGenre === genre ? 'active' : ''}`}
                onClick={() => setSelectedGenre(genre)}
              >
                {genre}
              </div>
            ))}
          </div>
        </section>

        {!user && (
          <section className="section premium-cta">
            <h2>Join Premium</h2>
            <div className="premium-benefits">
              <div className="benefit">
                <h3>Watch Ad-Free</h3>
                <p>Enjoy uninterrupted streaming</p>
              </div>
              <div className="benefit">
                <h3>4K Quality</h3>
                <p>Ultra HD streaming available</p>
              </div>
              <div className="benefit">
                <h3>Early Access</h3>
                <p>New episodes early</p>
              </div>
              <div className="benefit">
                <h3>Offline Download</h3>
                <p>Download and watch offline</p>
              </div>
            </div>
            <button onClick={() => router.push('/premium')} className="btn btn-primary">
              View Plans
            </button>
          </section>
        )}

        <section className="section">
          <h2>About This Platform</h2>
          <div className="about-content">
            <p>
              Welcome to the ultimate anime streaming platform. Discover thousands of anime series,
              enjoy professional streaming quality, and connect with fellow anime enthusiasts.
            </p>
            <p>
              Whether you're a casual viewer or a dedicated otaku, we have something for everyone.
              Browse our extensive library, track your progress with watchlists, and get personalized
              recommendations based on your preferences.
            </p>
            <p>
              Join our community today and be part of the anime revolution.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
