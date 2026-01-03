import axios, { AxiosInstance, AxiosError } from 'axios';
import { useAuthStore } from '../store/auth';
import { useRouter } from 'next/router';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

class ApiService {
  private api: AxiosInstance;
  private router: any;

  constructor() {
    this.api = axios.create({
      baseURL: API_BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add request interceptor
    this.api.interceptors.request.use((config) => {
      const token = localStorage.getItem('access_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // Add response interceptor
    this.api.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as any;

        // Handle 401 Unauthorized - try to refresh token
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const refreshToken = localStorage.getItem('refresh_token');
            if (!refreshToken) {
              throw new Error('No refresh token');
            }

            const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
              refresh_token: refreshToken,
            });

            const { access_token, refresh_token } = response.data.data;
            localStorage.setItem('access_token', access_token);
            localStorage.setItem('refresh_token', refresh_token);

            originalRequest.headers.Authorization = `Bearer ${access_token}`;
            return this.api(originalRequest);
          } catch (refreshError) {
            const authStore = useAuthStore.getState();
            authStore.logout();

            if (typeof window !== 'undefined') {
              window.location.href = '/login';
            }

            return Promise.reject(refreshError);
          }
        }

        // Handle 403 Forbidden
        if (error.response?.status === 403) {
          console.error('Access forbidden');
        }

        // Handle 404 Not Found
        if (error.response?.status === 404) {
          console.error('Resource not found');
        }

        // Handle 500 Server Error
        if (error.response?.status >= 500) {
          console.error('Server error');
        }

        return Promise.reject(error);
      }
    );
  }

  // User & Auth endpoints
  async register(username: string, email: string, password: string) {
    return this.api.post('/auth/register', { username, email, password });
  }

  async login(email: string, password: string) {
    return this.api.post('/auth/login', { email, password });
  }

  async logout() {
    return this.api.post('/auth/logout');
  }

  async refreshToken(refreshToken: string) {
    return this.api.post('/auth/refresh', { refresh_token: refreshToken });
  }

  async getProfile(userId: string) {
    return this.api.get(`/users/${userId}/profile`);
  }

  async updateProfile(userId: string, data: any) {
    return this.api.put(`/users/${userId}/profile`, data);
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string) {
    return this.api.post(`/users/${userId}/change-password`, {
      old_password: oldPassword,
      new_password: newPassword,
    });
  }

  async resetPassword(email: string) {
    return this.api.post('/auth/reset-password', { email });
  }

  async confirmPasswordReset(email: string, token: string, newPassword: string) {
    return this.api.post('/auth/confirm-reset-password', {
      email,
      token,
      new_password: newPassword,
    });
  }

  // Anime endpoints
  async getAnime(id: string) {
    return this.api.get(`/anime/${id}`);
  }

  async getAnimeBySlug(slug: string) {
    return this.api.get(`/anime/by-slug/${slug}`);
  }

  async searchAnime(query: string, filters?: any) {
    return this.api.get('/anime/search', { params: { q: query, ...filters } });
  }

  async getPopularAnime(limit?: number) {
    return this.api.get('/anime/popular', { params: { limit } });
  }

  async getTrendingAnime(limit?: number) {
    return this.api.get('/anime/trending', { params: { limit } });
  }

  async getSimilarAnime(animeId: string, limit?: number) {
    return this.api.get(`/anime/${animeId}/similar`, { params: { limit } });
  }

  async rateAnime(animeId: string, rating: number) {
    return this.api.post(`/anime/${animeId}/rate`, { rating });
  }

  // Episode endpoints
  async getEpisodes(animeId: string, limit?: number, offset?: number) {
    return this.api.get(`/episodes/anime/${animeId}`, {
      params: { limit, offset },
    });
  }

  async getEpisode(episodeId: string) {
    return this.api.get(`/episodes/${episodeId}`);
  }

  async getEpisodeAds(episodeId: string) {
    return this.api.get(`/episodes/${episodeId}/ads`);
  }

  // Watch History & Watchlist endpoints
  async getWatchHistory(userId: string, limit?: number) {
    return this.api.get(`/watch-history/${userId}`, { params: { limit } });
  }

  async addWatchHistory(episodeId: string, watchedAt: number, percentage: number) {
    return this.api.post('/watch-history', {
      episode_id: episodeId,
      watched_at: watchedAt,
      watched_percentage: percentage,
    });
  }

  async getContinueWatching(userId: string) {
    return this.api.get(`/watch-history/${userId}/continue-watching`);
  }

  async getWatchlist(userId: string, status?: string) {
    return this.api.get(`/watchlist/${userId}`, { params: { status } });
  }

  async addToWatchlist(animeId: string, status: string) {
    return this.api.post('/watchlist', { anime_id: animeId, status });
  }

  async updateWatchlistStatus(animeId: string, status: string) {
    return this.api.put(`/watchlist/anime/${animeId}`, { status });
  }

  async removeFromWatchlist(animeId: string) {
    return this.api.delete(`/watchlist/anime/${animeId}`);
  }

  // Comments endpoints
  async getComments(episodeId: string, limit?: number, offset?: number) {
    return this.api.get(`/comments/episode/${episodeId}`, {
      params: { limit, offset },
    });
  }

  async createComment(episodeId: string, content: string) {
    return this.api.post('/comments', { episode_id: episodeId, content });
  }

  async updateComment(commentId: string, content: string) {
    return this.api.put(`/comments/${commentId}`, { content });
  }

  async deleteComment(commentId: string) {
    return this.api.delete(`/comments/${commentId}`);
  }

  async likeComment(commentId: string) {
    return this.api.post(`/comments/${commentId}/like`);
  }

  async unlikeComment(commentId: string) {
    return this.api.post(`/comments/${commentId}/unlike`);
  }

  // Reviews endpoints
  async getReviews(animeId: string, limit?: number) {
    return this.api.get(`/reviews/anime/${animeId}`, { params: { limit } });
  }

  async createReview(animeId: string, rating: number, title: string, content: string) {
    return this.api.post('/reviews', {
      anime_id: animeId,
      rating,
      title,
      content,
    });
  }

  async updateReview(reviewId: string, data: any) {
    return this.api.put(`/reviews/${reviewId}`, data);
  }

  async deleteReview(reviewId: string) {
    return this.api.delete(`/reviews/${reviewId}`);
  }

  // Recommendations endpoints
  async getRecommendations(limit?: number) {
    return this.api.get('/recommendations', { params: { limit } });
  }

  async getTrendingRecommendations(limit?: number) {
    return this.api.get('/recommendations/trending', { params: { limit } });
  }

  // Premium endpoints
  async getPremiumPackages() {
    return this.api.get('/premium/packages');
  }

  async createPayment(packageId: string, provider: string) {
    return this.api.post('/payments', {
      premium_package_id: packageId,
      provider,
    });
  }

  async processPayment(paymentId: string, transactionData: any) {
    return this.api.post(`/payments/${paymentId}/process`, transactionData);
  }

  async redeemVoucher(code: string) {
    return this.api.post('/premium/redeem-voucher', { code });
  }

  async giftPremium(receiverId: string, tier: string, days: number, message?: string) {
    return this.api.post('/premium/gift', {
      receiver_id: receiverId,
      tier,
      duration_days: days,
      message,
    });
  }

  async claimGift(giftId: string) {
    return this.api.post(`/premium/gift/${giftId}/claim`);
  }

  // Social endpoints
  async followUser(userId: string) {
    return this.api.post(`/social/follow/${userId}`);
  }

  async unfollowUser(userId: string) {
    return this.api.post(`/social/unfollow/${userId}`);
  }

  async getFollowers(userId: string) {
    return this.api.get(`/social/${userId}/followers`);
  }

  async getFollowing(userId: string) {
    return this.api.get(`/social/${userId}/following`);
  }

  // Notifications endpoints
  async getNotifications(limit?: number) {
    return this.api.get('/notifications', { params: { limit } });
  }

  async markNotificationAsRead(notificationId: string) {
    return this.api.post(`/notifications/${notificationId}/read`);
  }

  async markAllNotificationsAsRead() {
    return this.api.post('/notifications/read-all');
  }

  // Generic methods
  get<T = any>(url: string, config?: any) {
    return this.api.get<T>(url, config);
  }

  post<T = any>(url: string, data?: any, config?: any) {
    return this.api.post<T>(url, data, config);
  }

  put<T = any>(url: string, data?: any, config?: any) {
    return this.api.put<T>(url, data, config);
  }

  patch<T = any>(url: string, data?: any, config?: any) {
    return this.api.patch<T>(url, data, config);
  }

  delete<T = any>(url: string, config?: any) {
    return this.api.delete<T>(url, config);
  }
}

export default new ApiService();
