# Anime Platform - Enterprise-Grade Streaming Application

A comprehensive, production-ready anime streaming platform with advanced features including microservices architecture, video transcoding, premium subscription system, recommendation engine, and admin dashboard.

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
- [Database Schema](#database-schema)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License](#license)

## Features

### User Features
- User authentication with email, Google, and Telegram
- Browse and search anime with advanced filters
- Watch episodes with professional video player
- Multiple quality options (360p to 4K)
- Multi-language subtitles and audio
- Watch history and continue watching
- Watchlist management (Plan to Watch, Watching, Completed, Dropped)
- User ratings and reviews
- Comment system with like/unlike
- Personalized recommendations
- Social features (follow, followers)
- User profile with statistics

### Premium Features
- 5-tier premium system (Standard, Ultra, Anime Premium, Episode Premium, Lifetime)
- Ad-free viewing
- 4K quality access
- Early episode access
- Premium-only anime/episodes
- Premium gifting system
- Voucher redemption
- Multiple payment providers (Payme, Click, Visa/MasterCard, Crypto)

### Content Management
- Bulk anime upload with metadata
- Episode management and reordering
- Multi-format subtitle support
- Multi-language audio tracks
- Automatic video transcoding
- HLS and DASH streaming manifests
- Ad configuration per episode

### Admin Features
- Analytics dashboard with real-time metrics
- User management (ban, shadow-ban, premium assignment)
- Content moderation and comment management
- Transcoding job management
- System health monitoring
- Cache management
- Search index reindexing
- Admin action logging
- Revenue and conversion tracking

### Technical Features
- Microservices architecture
- Redis caching with multiple data types
- Elasticsearch for search
- PostgreSQL for reliable data storage
- RabbitMQ message queue
- S3-compatible storage (MinIO)
- HLS/DASH video streaming
- AI-powered recommendations
- Full-text search with fuzzy matching
- Rate limiting and request throttling
- JWT-based authentication
- Comprehensive error handling

## Architecture

### Microservices

1. **Gateway API** - Central entry point, authentication, routing
2. **User Service** - User management, profiles, authentication
3. **Anime Service** - Anime metadata, search, filtering
4. **Episode Service** - Episode management, streaming URLs
5. **Transcoding Service** - Video processing, quality conversion
6. **Recommendation Engine** - Personalized recommendations using ML
7. **Admin Service** - Admin panel backend, moderation tools
8. **Payments Service** - Payment processing, subscriptions, billing
9. **Comment Service** - Comments, reviews, ratings

### Data Flow

```
Client Request
    ↓
API Gateway (Auth, Rate Limit, Routing)
    ↓
Microservice (Business Logic)
    ↓
Database/Cache/External Service
    ↓
Response
```

## Technology Stack

### Backend
- **Framework**: NestJS
- **Language**: TypeScript
- **Runtime**: Node.js 18+
- **Database**: PostgreSQL 15+
- **Cache**: Redis 7+
- **Search**: Elasticsearch 8+
- **Message Queue**: RabbitMQ 3.12+
- **Storage**: S3-compatible (MinIO)
- **Video Processing**: FFmpeg

### Frontend
- **Framework**: Next.js 13+
- **UI Library**: React 18+
- **Styling**: Tailwind CSS
- **State Management**: Zustand
- **HTTP Client**: Axios
- **Video Player**: HLS.js, DASH.js

### Infrastructure
- **Containerization**: Docker
- **Orchestration**: Docker Compose
- **Monitoring**: Prometheus, Grafana, Loki

## Project Structure

```
anime-platform/
├── backend/
│   ├── gateway-api/              # API Gateway service
│   ├── user-service/             # User management
│   ├── anime-service/            # Anime content
│   ├── episode-service/          # Episode management
│   ├── transcoding-service/      # Video processing
│   ├── recommendation-engine/    # ML recommendations
│   ├── admin-service/            # Admin tools
│   ├── payments-service/         # Payment processing
│   ├── comment-service/          # Comments & reviews
│   ├── shared/                   # Shared types & utilities
│   └── docker-compose.yml        # Service orchestration
├── frontend/
│   ├── web/                      # Main web application
│   │   ├── src/
│   │   │   ├── pages/           # Next.js pages
│   │   │   ├── components/      # React components
│   │   │   ├── hooks/           # Custom hooks
│   │   │   ├── store/           # Zustand stores
│   │   │   ├── services/        # API services
│   │   │   ├── styles/          # CSS styles
│   │   │   └── types/           # TypeScript types
│   │   └── public/              # Static assets
│   └── admin-panel/             # Admin dashboard
├── storage/
│   └── anime_storage/           # Local storage for anime files
├── docker-compose.yml           # Docker Compose configuration
├── .env.example                 # Environment variables template
├── tsconfig.json                # TypeScript configuration
└── README.md                    # This file
```

## Installation

### Prerequisites
- Node.js 18+ or Docker
- PostgreSQL 15+
- Redis 7+
- Elasticsearch 8+
- RabbitMQ 3.12+
- FFmpeg (for video processing)

### Docker Setup (Recommended)

1. Clone the repository:
```bash
git clone https://github.com/yourusername/anime-platform.git
cd anime-platform
```

2. Copy environment file:
```bash
cp .env.example .env
```

3. Start services with Docker Compose:
```bash
docker-compose up -d
```

All services will start and be accessible at:
- API Gateway: http://localhost:3000
- Web App: http://localhost:3001
- Admin Panel: http://localhost:3002
- PostgreSQL: localhost:5432
- Redis: localhost:6379
- Elasticsearch: http://localhost:9200
- RabbitMQ: http://localhost:5672 (admin: http://localhost:15672)
- MinIO: http://localhost:9001

### Manual Setup

1. Install dependencies:
```bash
npm install
# or for each service
cd backend/gateway-api && npm install
```

2. Set up database:
```bash
psql -U postgres -f backend/shared/schema.sql
```

3. Start services:
```bash
npm run dev
```

## Configuration

### Environment Variables

Create a `.env` file based on `.env.example`:

```bash
# API
PORT=3000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/anime_db

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret

# Payment Providers
PAYME_MERCHANT_ID=your_id
CLICK_MERCHANT_ID=your_id

# Email
MAIL_HOST=smtp.gmail.com
MAIL_FROM=your_email@gmail.com
```

## Running the Application

### Development
```bash
npm run dev
```

### Production Build
```bash
npm run build
npm start
```

### Docker
```bash
docker-compose up
```

### Logs
```bash
docker-compose logs -f gateway
docker-compose logs -f anime-service
```

## API Documentation

### Authentication

```bash
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/refresh
POST /api/auth/google
POST /api/auth/telegram
```

### Anime

```bash
GET /api/anime/search?q=search_term
GET /api/anime/:id
GET /api/anime/by-slug/:slug
GET /api/anime/popular
GET /api/anime/trending
GET /api/anime/:id/similar
POST /api/anime/:id/rate
```

### Episodes

```bash
GET /api/episodes/anime/:animeId
GET /api/episodes/:episodeId
GET /api/episodes/:episodeId/ads
POST /api/episodes/:episodeId/watched
```

### Watchlist

```bash
GET /api/watchlist/:userId
POST /api/watchlist
PUT /api/watchlist/anime/:animeId
DELETE /api/watchlist/anime/:animeId
```

### Comments & Reviews

```bash
GET /api/comments/episode/:episodeId
POST /api/comments
PUT /api/comments/:commentId
DELETE /api/comments/:commentId
POST /api/comments/:commentId/like

GET /api/reviews/anime/:animeId
POST /api/reviews
PUT /api/reviews/:reviewId
DELETE /api/reviews/:reviewId
```

### Premium

```bash
GET /api/premium/packages
POST /api/payments
POST /api/payments/:paymentId/process
POST /api/premium/redeem-voucher
POST /api/premium/gift
POST /api/premium/gift/:giftId/claim
```

### Admin

```bash
GET /api/admin/analytics/dashboard
GET /api/admin/system/health
POST /api/admin/users/:userId/ban
POST /api/admin/users/:userId/unban
POST /api/admin/comments/:commentId/remove
POST /api/admin/system/clear-cache
```

## Database Schema

Key tables:
- `users` - User accounts and authentication
- `anime` - Anime metadata
- `episodes` - Episode details
- `watch_history` - User viewing history
- `watchlist` - User watchlists
- `comments` - Episode comments
- `reviews` - Anime reviews
- `payments` - Payment transactions
- `admin_logs` - Admin action logs

## Deployment

### Production Checklist
- [ ] Set strong JWT secrets
- [ ] Configure HTTPS/SSL certificates
- [ ] Set up database backups
- [ ] Configure CDN for media delivery
- [ ] Set up monitoring and alerting
- [ ] Configure log aggregation
- [ ] Set up rate limiting
- [ ] Configure CORS properly
- [ ] Set up firewall rules
- [ ] Configure database replication

### Cloud Deployment

#### AWS
```bash
# Create ECR repositories
aws ecr create-repository --repository-name anime-gateway
aws ecr create-repository --repository-name anime-user-service

# Build and push images
docker build -t anime-gateway:latest backend/gateway-api/
aws ecr get-login-password | docker login --username AWS --password-stdin <account>.dkr.ecr.us-east-1.amazonaws.com
docker tag anime-gateway:latest <account>.dkr.ecr.us-east-1.amazonaws.com/anime-gateway:latest
docker push <account>.dkr.ecr.us-east-1.amazonaws.com/anime-gateway:latest

# Deploy with ECS/Fargate
aws ecs create-service --cluster anime-platform ...
```

#### DigitalOcean
```bash
# Using App Platform or Kubernetes
doctl apps create --spec app.yaml
```

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## License

This project is licensed under the MIT License - see LICENSE file for details.

## Support

For issues and questions:
- GitHub Issues: https://github.com/yourusername/anime-platform/issues
- Email: support@anime-platform.com

## Roadmap

- [ ] Mobile app (React Native)
- [ ] Live streaming support
- [ ] Download for offline viewing
- [ ] Anime recommendation Discord bot
- [ ] Integration with MyAnimeList
- [ ] Advanced subtitle editor
- [ ] Community anime (fan content)
- [ ] Affiliate program
- [ ] Interactive quizzes
- [ ] Watch party feature

---

Made with ❤️ for anime lovers
