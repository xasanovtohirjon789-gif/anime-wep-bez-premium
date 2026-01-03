-- Users table
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(255) PRIMARY KEY,
  username VARCHAR(255) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  avatar_url TEXT,
  bio TEXT,
  premium_tier VARCHAR(50) DEFAULT 'none',
  premium_until TIMESTAMP,
  anime_premium_anime_ids TEXT[] DEFAULT ARRAY[]::TEXT[],
  episode_premium_episode_ids TEXT[] DEFAULT ARRAY[]::TEXT[],
  email_notifications_enabled BOOLEAN DEFAULT true,
  is_shadow_banned BOOLEAN DEFAULT false,
  ban_reason TEXT,
  role VARCHAR(50) DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_username (username),
  INDEX idx_created_at (created_at)
);

-- Anime table
CREATE TABLE IF NOT EXISTS anime (
  id VARCHAR(255) PRIMARY KEY,
  slug VARCHAR(255) UNIQUE NOT NULL,
  title VARCHAR(255) NOT NULL,
  english_title VARCHAR(255),
  description TEXT,
  cover_image TEXT,
  banner_image TEXT,
  poster_image TEXT,
  status VARCHAR(50),
  total_episodes INTEGER,
  released_year INTEGER,
  genres TEXT[],
  tags TEXT[],
  author VARCHAR(255),
  studio VARCHAR(255),
  is_premium_locked BOOLEAN DEFAULT false,
  rating DECIMAL(3,2) DEFAULT 0,
  rating_count INTEGER DEFAULT 0,
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  INDEX idx_slug (slug),
  INDEX idx_status (status),
  INDEX idx_rating (rating),
  INDEX idx_created_at (created_at)
);

-- Episodes table
CREATE TABLE IF NOT EXISTS episodes (
  id VARCHAR(255) PRIMARY KEY,
  anime_id VARCHAR(255) NOT NULL,
  episode_number INTEGER NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  duration INTEGER,
  status VARCHAR(50) DEFAULT 'draft',
  video_file_path TEXT,
  hls_manifest_path TEXT,
  dash_manifest_path TEXT,
  is_premium_locked BOOLEAN DEFAULT false,
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  FOREIGN KEY (anime_id) REFERENCES anime(id),
  INDEX idx_anime_id (anime_id),
  INDEX idx_episode_number (episode_number),
  INDEX idx_status (status),
  UNIQUE (anime_id, episode_number)
);

-- Episode subtitles table
CREATE TABLE IF NOT EXISTS episode_subtitles (
  id VARCHAR(255) PRIMARY KEY,
  episode_id VARCHAR(255) NOT NULL,
  language_code VARCHAR(10) NOT NULL,
  language_name VARCHAR(50) NOT NULL,
  file_path TEXT,
  is_auto_generated BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (episode_id) REFERENCES episodes(id),
  INDEX idx_episode_id (episode_id),
  UNIQUE (episode_id, language_code)
);

-- Episode audio table
CREATE TABLE IF NOT EXISTS episode_audio (
  id VARCHAR(255) PRIMARY KEY,
  episode_id VARCHAR(255) NOT NULL,
  language_code VARCHAR(10) NOT NULL,
  language_name VARCHAR(50) NOT NULL,
  file_path TEXT,
  audio_codec VARCHAR(50),
  channels INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (episode_id) REFERENCES episodes(id),
  INDEX idx_episode_id (episode_id),
  UNIQUE (episode_id, language_code)
);

-- Episode ads table
CREATE TABLE IF NOT EXISTS episode_ads (
  episode_id VARCHAR(255) PRIMARY KEY,
  ads_config JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (episode_id) REFERENCES episodes(id)
);

-- Watch history table
CREATE TABLE IF NOT EXISTS watch_history (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  episode_id VARCHAR(255) NOT NULL,
  anime_id VARCHAR(255) NOT NULL,
  watched_at INTEGER,
  watched_percentage INTEGER DEFAULT 0,
  last_watched TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (episode_id) REFERENCES episodes(id),
  FOREIGN KEY (anime_id) REFERENCES anime(id),
  INDEX idx_user_id (user_id),
  INDEX idx_anime_id (anime_id),
  INDEX idx_last_watched (last_watched)
);

-- Watchlist table
CREATE TABLE IF NOT EXISTS watchlist (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  anime_id VARCHAR(255) NOT NULL,
  status VARCHAR(50),
  rating INTEGER,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (anime_id) REFERENCES anime(id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status),
  UNIQUE (user_id, anime_id)
);

-- Comments table
CREATE TABLE IF NOT EXISTS comments (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  episode_id VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  likes_count INTEGER DEFAULT 0,
  replies_count INTEGER DEFAULT 0,
  moderation_reason TEXT,
  moderation_date TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (episode_id) REFERENCES episodes(id),
  INDEX idx_episode_id (episode_id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status)
);

-- Reviews table
CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  anime_id VARCHAR(255) NOT NULL,
  rating INTEGER NOT NULL,
  title VARCHAR(255),
  content TEXT,
  likes_count INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (anime_id) REFERENCES anime(id),
  INDEX idx_anime_id (anime_id),
  INDEX idx_user_id (user_id),
  UNIQUE (user_id, anime_id)
);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  amount DECIMAL(10,2),
  currency VARCHAR(10),
  provider VARCHAR(50),
  status VARCHAR(50) DEFAULT 'pending',
  transaction_id VARCHAR(255),
  premium_package_id VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_user_id (user_id),
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
);

-- Premium packages table
CREATE TABLE IF NOT EXISTS premium_packages (
  id VARCHAR(255) PRIMARY KEY,
  tier VARCHAR(50),
  name VARCHAR(255),
  description TEXT,
  price DECIMAL(10,2),
  currency VARCHAR(10),
  duration_days INTEGER,
  features TEXT[],
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Premium vouchers table
CREATE TABLE IF NOT EXISTS premium_vouchers (
  id VARCHAR(255) PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  tier VARCHAR(50),
  duration_days INTEGER,
  used_count INTEGER DEFAULT 0,
  max_uses INTEGER,
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_code (code),
  INDEX idx_expires_at (expires_at)
);

-- Gift premiums table
CREATE TABLE IF NOT EXISTS gift_premiums (
  id VARCHAR(255) PRIMARY KEY,
  sender_id VARCHAR(255) NOT NULL,
  receiver_id VARCHAR(255) NOT NULL,
  tier VARCHAR(50),
  duration_days INTEGER,
  message TEXT,
  claimed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sender_id) REFERENCES users(id),
  FOREIGN KEY (receiver_id) REFERENCES users(id),
  INDEX idx_receiver_id (receiver_id)
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  device_id VARCHAR(255),
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_user_id (user_id),
  INDEX idx_last_activity (last_activity)
);

-- Admin logs table
CREATE TABLE IF NOT EXISTS admin_logs (
  id VARCHAR(255) PRIMARY KEY,
  admin_id VARCHAR(255) NOT NULL,
  action VARCHAR(255),
  target_type VARCHAR(100),
  target_id VARCHAR(255),
  changes JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (admin_id) REFERENCES users(id),
  INDEX idx_admin_id (admin_id),
  INDEX idx_created_at (created_at)
);

-- Moderation rules table
CREATE TABLE IF NOT EXISTS moderation_rules (
  id VARCHAR(255) PRIMARY KEY,
  rule_type VARCHAR(50),
  keywords TEXT[],
  is_enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_is_enabled (is_enabled)
);

-- Follows table
CREATE TABLE IF NOT EXISTS follows (
  id VARCHAR(255) PRIMARY KEY,
  follower_id VARCHAR(255) NOT NULL,
  followed_id VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (follower_id) REFERENCES users(id),
  FOREIGN KEY (followed_id) REFERENCES users(id),
  INDEX idx_follower_id (follower_id),
  INDEX idx_followed_id (followed_id),
  UNIQUE (follower_id, followed_id)
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  type VARCHAR(50),
  title VARCHAR(255),
  content TEXT,
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_user_id (user_id),
  INDEX idx_created_at (created_at)
);

-- Transcoding jobs table
CREATE TABLE IF NOT EXISTS transcoding_jobs (
  id VARCHAR(255) PRIMARY KEY,
  episode_id VARCHAR(255) NOT NULL,
  input_file_path TEXT,
  status VARCHAR(50) DEFAULT 'pending',
  quality_profiles JSONB,
  progress_percentage INTEGER DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP,
  FOREIGN KEY (episode_id) REFERENCES episodes(id),
  INDEX idx_episode_id (episode_id),
  INDEX idx_status (status)
);

-- Watch ratings table
CREATE TABLE IF NOT EXISTS watch_ratings (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL,
  anime_id VARCHAR(255) NOT NULL,
  rating INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (anime_id) REFERENCES anime(id),
  UNIQUE (user_id, anime_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_premium_tier ON users(premium_tier);
CREATE INDEX IF NOT EXISTS idx_anime_rating ON anime(rating DESC);
CREATE INDEX IF NOT EXISTS idx_episodes_anime_episode ON episodes(anime_id, episode_number);
CREATE INDEX IF NOT EXISTS idx_watch_history_user_anime ON watch_history(user_id, anime_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_user_status ON watchlist(user_id, status);
CREATE INDEX IF NOT EXISTS idx_comments_episode_status ON comments(episode_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_user_status ON payments(user_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);

-- Insert default premium packages
INSERT INTO premium_packages (id, tier, name, description, price, currency, duration_days, features)
VALUES 
  ('pkg_standard', 'standard', 'Standard Premium', 'Ad-free + 1080p quality', 4.99, 'USD', 30, ARRAY['ad_free', '1080p']),
  ('pkg_ultra', 'ultra', 'Ultra Premium', '4K quality + Fast servers', 9.99, 'USD', 30, ARRAY['ad_free', '4k', 'fast_servers']),
  ('pkg_anime', 'anime_premium', 'Anime Premium', 'Premium for single anime', 1.99, 'USD', 30, ARRAY['single_anime_premium']),
  ('pkg_episode', 'episode_premium', 'Episode Premium', 'Premium for latest episodes only', 0.99, 'USD', 7, ARRAY['episode_premium']),
  ('pkg_lifetime', 'lifetime', 'Lifetime Premium', 'Unlimited premium access forever', 99.99, 'USD', 36500, ARRAY['ad_free', '4k', 'lifetime'])
ON CONFLICT DO NOTHING;
