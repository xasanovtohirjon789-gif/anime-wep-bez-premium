// User Types
export interface User {
  id: string;
  username: string;
  email: string;
  avatar_url?: string;
  bio?: string;
  premium_tier: 'none' | 'standard' | 'ultra' | 'anime_premium' | 'episode_premium' | 'lifetime';
  premium_until?: string;
  email_notifications_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserProfile extends User {
  followers_count: number;
  following_count: number;
}

// Anime Types
export interface Anime {
  id: string;
  slug: string;
  title: string;
  english_title?: string;
  description: string;
  cover_image: string;
  banner_image: string;
  poster_image: string;
  status: 'ongoing' | 'completed' | 'upcoming';
  total_episodes: number;
  released_year: number;
  genres: string[];
  tags: string[];
  rating: number;
  rating_count: number;
  author?: string;
  studio?: string;
  is_premium_locked: boolean;
  created_at: string;
  updated_at: string;
}

// Episode Types
export interface Episode {
  id: string;
  anime_id: string;
  episode_number: number;
  title: string;
  description?: string;
  duration: number;
  status: 'draft' | 'processing' | 'published' | 'failed';
  video_file_path: string;
  hls_manifest_path: string;
  dash_manifest_path: string;
  subtitles: Subtitle[];
  audios: Audio[];
  is_premium_locked: boolean;
  view_count: number;
  created_at: string;
  updated_at: string;
}

export interface Subtitle {
  id: string;
  episode_id: string;
  language_code: string;
  language_name: string;
  file_path: string;
  is_auto_generated: boolean;
}

export interface Audio {
  id: string;
  episode_id: string;
  language_code: string;
  language_name: string;
  file_path: string;
  audio_codec: string;
  channels: number;
}

// Watch History & Watchlist
export interface WatchHistory {
  id: string;
  user_id: string;
  episode_id: string;
  anime_id: string;
  watched_at: number;
  watched_percentage: number;
  last_watched: string;
}

export interface Watchlist {
  id: string;
  user_id: string;
  anime_id: string;
  status: 'plan_to_watch' | 'watching' | 'completed' | 'dropped';
  rating?: number;
  added_at: string;
  updated_at: string;
}

export interface ContinueWatching {
  anime_id: string;
  episode_id: string;
  episode_number: number;
  watched_at: number;
  progress_percentage: number;
  last_watched: string;
}

// Comments & Reviews
export interface Comment {
  id: string;
  user_id: string;
  episode_id: string;
  content: string;
  status: 'active' | 'shadow_banned' | 'removed';
  likes_count: number;
  replies_count: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string;
}

export interface Review {
  id: string;
  user_id: string;
  anime_id: string;
  rating: number;
  title: string;
  content: string;
  likes_count: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string;
}

// Recommendations
export interface Recommendation {
  anime_id: string;
  title: string;
  score: number;
  reason: 'collaborative' | 'content_based' | 'trending' | 'similar';
}

// Premium & Payments
export interface PremiumPackage {
  id: string;
  tier: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  duration_days: number;
  features: string[];
}

export interface Payment {
  id: string;
  user_id: string;
  amount: number;
  currency: string;
  provider: string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  transaction_id: string;
  created_at: string;
  completed_at?: string;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: string;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  timestamp: string;
}

// Search Types
export interface SearchResult {
  id: string;
  type: 'anime' | 'episode' | 'user';
  title: string;
  description?: string;
  image?: string;
  relevance_score: number;
}

export interface SearchFilters {
  genres?: string[];
  status?: string;
  min_rating?: number;
  year_range?: {
    from: number;
    to: number;
  };
  sort_by?: 'rating' | 'latest' | 'trending' | 'most_watched';
  page?: number;
  limit?: number;
}

// Notification Types
export interface Notification {
  id: string;
  user_id: string;
  type: 'episode_release' | 'social' | 'promotion' | 'system';
  title: string;
  content: string;
  read: boolean;
  created_at: string;
}

// UI/UX Types
export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
}

export interface Modal {
  id: string;
  title: string;
  content: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
}

// Error Types
export class ApiError extends Error {
  constructor(
    public code: string,
    public statusCode: number,
    message: string,
    public details?: any
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Filter & Sort Types
export interface AnimeFilter {
  genres?: string[];
  status?: string;
  year?: number;
  minRating?: number;
  maxRating?: number;
  search?: string;
}

export interface AnimeSort {
  by: 'title' | 'rating' | 'latest' | 'trending' | 'views';
  order: 'asc' | 'desc';
}

// Pagination
export interface PaginationParams {
  page: number;
  limit: number;
}

// Social Types
export interface Follow {
  id: string;
  follower_id: string;
  followed_id: string;
  created_at: string;
}

export interface UserStats {
  total_watched: number;
  total_watch_time: number;
  average_rating: number;
  total_reviews: number;
  total_comments: number;
  followers_count: number;
  following_count: number;
}

// Admin Types
export interface AdminStats {
  total_users: number;
  premium_users: number;
  total_revenue: number;
  conversion_rate: number;
  real_time_viewers: number;
}

// Cache Types
export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

// Event Types
export interface PlayerEvent {
  type: 'play' | 'pause' | 'seek' | 'quality_change' | 'subtitle_change' | 'audio_change' | 'fullscreen';
  timestamp: number;
  data?: any;
}

export interface AnalyticsEvent {
  type: 'view' | 'click' | 'search' | 'watch' | 'rate' | 'review' | 'comment';
  entityId: string;
  entityType: 'anime' | 'episode' | 'user';
  timestamp: number;
  metadata?: Record<string, any>;
}
