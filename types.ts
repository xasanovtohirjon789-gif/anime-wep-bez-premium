// ===== ENUMS =====
export enum UserRole {
  ADMIN = 'admin',
  MODERATOR = 'moderator',
  CONTENT_MANAGER = 'content_manager',
  UPLOADER = 'uploader',
  ADS_MANAGER = 'ads_manager',
  USER = 'user'
}

export enum PremiumTier {
  NONE = 'none',
  STANDARD = 'standard',
  ULTRA = 'ultra',
  ANIME_PREMIUM = 'anime_premium',
  EPISODE_PREMIUM = 'episode_premium',
  LIFETIME = 'lifetime'
}

export enum AnimeStatus {
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  UPCOMING = 'upcoming'
}

export enum EpisodeStatus {
  DRAFT = 'draft',
  PROCESSING = 'processing',
  PUBLISHED = 'published',
  FAILED = 'failed'
}

export enum WatchlistStatus {
  PLAN_TO_WATCH = 'plan_to_watch',
  WATCHING = 'watching',
  COMPLETED = 'completed',
  DROPPED = 'dropped'
}

export enum CommentStatus {
  ACTIVE = 'active',
  SHADOW_BANNED = 'shadow_banned',
  REMOVED = 'removed'
}

export enum PaymentProvider {
  PAYME = 'payme',
  CLICK = 'click',
  VISA = 'visa',
  CRYPTO = 'crypto',
  TELEGRAM_STARS = 'telegram_stars'
}

export enum PaymentStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded'
}

// ===== USER TYPES =====
export interface User {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  avatar_url?: string;
  bio?: string;
  premium_tier: PremiumTier;
  premium_until?: Date;
  anime_premium_anime_ids?: string[];
  episode_premium_episode_ids?: string[];
  email_notifications_enabled: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at?: Date;
}

export interface UserProfile {
  id: string;
  username: string;
  avatar_url?: string;
  bio?: string;
  premium_tier: PremiumTier;
  premium_until?: Date;
  followers_count: number;
  following_count: number;
  created_at: Date;
}

export interface CreateUserRequest {
  username: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

export interface UserSession {
  user_id: string;
  device_id: string;
  ip_address: string;
  user_agent: string;
  created_at: Date;
  last_activity: Date;
}

// ===== ANIME TYPES =====
export interface Anime {
  id: string;
  slug: string;
  title: string;
  english_title?: string;
  description: string;
  cover_image: string;
  banner_image: string;
  poster_image: string;
  status: AnimeStatus;
  total_episodes: number;
  released_year: number;
  genres: string[];
  tags: string[];
  rating: number;
  rating_count: number;
  author?: string;
  studio?: string;
  is_premium_locked: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface AnimeMetadata {
  anime_id: string;
  title: string;
  english_title?: string;
  description: string;
  genres: string[];
  tags: string[];
  author?: string;
  studio?: string;
  released_year: number;
  status: AnimeStatus;
  total_episodes: number;
  is_premium_locked: boolean;
  cover_image_path: string;
  banner_image_path: string;
  poster_image_path: string;
}

export interface CreateAnimeRequest {
  title: string;
  english_title?: string;
  description: string;
  genres: string[];
  tags: string[];
  author?: string;
  studio?: string;
  released_year: number;
  status: AnimeStatus;
  total_episodes: number;
  is_premium_locked?: boolean;
}

export interface AnimeSearchQuery {
  q?: string;
  genres?: string[];
  status?: AnimeStatus;
  sort_by?: 'rating' | 'latest' | 'trending' | 'most_watched';
  page?: number;
  limit?: number;
}

// ===== EPISODE TYPES =====
export interface Episode {
  id: string;
  anime_id: string;
  episode_number: number;
  title: string;
  description?: string;
  duration: number;
  status: EpisodeStatus;
  video_file_path: string;
  hls_manifest_path: string;
  dash_manifest_path: string;
  subtitles: EpisodeSubtitle[];
  audios: EpisodeAudio[];
  is_premium_locked: boolean;
  view_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface EpisodeSubtitle {
  id: string;
  episode_id: string;
  language_code: string;
  language_name: string;
  file_path: string;
  is_auto_generated: boolean;
}

export interface EpisodeAudio {
  id: string;
  episode_id: string;
  language_code: string;
  language_name: string;
  file_path: string;
  audio_codec: string;
  channels: number;
}

export interface EpisodeAds {
  episode_id: string;
  pre_roll?: {
    enabled: boolean;
    file: string;
    duration: number;
  };
  mid_roll?: Array<{
    time: number;
    file: string;
    duration: number;
  }>;
  post_roll?: {
    enabled: boolean;
    file: string;
    duration: number;
  };
  sponsor_overlay?: {
    enabled: boolean;
    image: string;
    url?: string;
  };
}

export interface CreateEpisodeRequest {
  anime_id: string;
  episode_number: number;
  title: string;
  description?: string;
  is_premium_locked?: boolean;
}

export interface EpisodeThumbnail {
  episode_id: string;
  timestamps: number[];
  thumbnail_paths: string[];
}

// ===== WATCH HISTORY & WATCHLIST =====
export interface WatchHistory {
  id: string;
  user_id: string;
  episode_id: string;
  anime_id: string;
  watched_at: number;
  watched_percentage: number;
  last_watched: Date;
}

export interface Watchlist {
  id: string;
  user_id: string;
  anime_id: string;
  status: WatchlistStatus;
  rating?: number;
  added_at: Date;
  updated_at: Date;
}

export interface ContinueWatchingResponse {
  anime_id: string;
  episode_id: string;
  episode_number: number;
  watched_at: number;
  progress_percentage: number;
  last_watched: Date;
}

// ===== COMMENTS & REVIEWS =====
export interface Comment {
  id: string;
  user_id: string;
  episode_id: string;
  content: string;
  status: CommentStatus;
  likes_count: number;
  replies_count: number;
  created_at: Date;
  updated_at: Date;
  deleted_at?: Date;
}

export interface Review {
  id: string;
  user_id: string;
  anime_id: string;
  rating: number;
  title: string;
  content: string;
  likes_count: number;
  created_at: Date;
  updated_at: Date;
  deleted_at?: Date;
}

export interface CreateCommentRequest {
  episode_id: string;
  content: string;
}

export interface CreateReviewRequest {
  anime_id: string;
  rating: number;
  title: string;
  content: string;
}

// ===== PREMIUM & PAYMENT =====
export interface PremiumPackage {
  id: string;
  tier: PremiumTier;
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
  provider: PaymentProvider;
  status: PaymentStatus;
  transaction_id: string;
  premium_package_id: string;
  created_at: Date;
  completed_at?: Date;
}

export interface PremiumVoucher {
  id: string;
  code: string;
  tier: PremiumTier;
  duration_days: number;
  used_count: number;
  max_uses?: number;
  expires_at: Date;
  created_at: Date;
}

export interface GiftPremium {
  id: string;
  sender_id: string;
  receiver_id: string;
  tier: PremiumTier;
  duration_days: number;
  message?: string;
  claimed_at?: Date;
  created_at: Date;
}

// ===== RECOMMENDATIONS =====
export interface Recommendation {
  anime_id: string;
  title: string;
  score: number;
  reason: 'collaborative' | 'content_based' | 'trending' | 'similar';
}

export interface UserPreferences {
  user_id: string;
  favorite_genres: string[];
  favorite_tags: string[];
  average_rating: number;
  watched_anime_count: number;
  estimated_watch_time: number;
}

// ===== ADMIN TYPES =====
export interface AdminLog {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string;
  changes: Record<string, any>;
  created_at: Date;
}

export interface ContentModerationRule {
  id: string;
  rule_type: 'auto_ban' | 'shadow_ban' | 'warning';
  keywords: string[];
  is_enabled: boolean;
}

export interface AnalyticsDashboard {
  total_users: number;
  premium_users: number;
  total_watch_time: number;
  total_revenue: number;
  top_anime: Array<{ anime_id: string; watch_count: number }>;
  top_episodes: Array<{ episode_id: string; view_count: number }>;
  real_time_viewers: number;
  average_watch_time: number;
  conversion_rate: number;
  cdn_usage_gb: number;
}

// ===== NOTIFICATION TYPES =====
export interface Notification {
  id: string;
  user_id: string;
  type: 'episode_release' | 'social' | 'promotion' | 'system';
  title: string;
  content: string;
  read: boolean;
  created_at: Date;
}

export interface EmailNotification {
  to: string;
  subject: string;
  template: string;
  variables: Record<string, any>;
}

export interface TelegramNotification {
  chat_id: string;
  message: string;
  parse_mode?: 'HTML' | 'Markdown';
}

// ===== ERROR & RESPONSE TYPES =====
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: Date;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
  timestamp: Date;
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
    public details?: any
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ===== TRANSCODING TYPES =====
export interface TranscodingJob {
  id: string;
  episode_id: string;
  input_file_path: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  quality_profiles: Array<{
    resolution: string;
    bitrate: string;
    fps: number;
  }>;
  progress_percentage: number;
  error_message?: string;
  created_at: Date;
  completed_at?: Date;
}

export interface TranscodeRequest {
  episode_id: string;
  input_file_path: string;
  output_base_path: string;
  quality_profiles: Array<{
    resolution: string;
    bitrate: string;
    fps: number;
  }>;
}

// ===== SEARCH TYPES =====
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
  status?: AnimeStatus;
  min_rating?: number;
  year_range?: {
    from: number;
    to: number;
  };
}
