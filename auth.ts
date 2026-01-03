import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User } from '../types';
import api from './api';

interface AuthStore {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  accessToken: string | null;
  refreshToken: string | null;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  initAuth: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  loginWithGoogle: (token: string) => Promise<void>;
  loginWithTelegram: (data: any) => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthStore>(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      accessToken: null,
      refreshToken: null,

      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.post('/auth/login', { email, password });
          const { user, access_token, refresh_token } = response.data.data;

          localStorage.setItem('access_token', access_token);
          localStorage.setItem('refresh_token', refresh_token);

          set({
            user,
            isAuthenticated: true,
            accessToken: access_token,
            refreshToken: refresh_token,
            isLoading: false,
          });
        } catch (error: any) {
          const message = error.response?.data?.message || 'Login failed';
          set({ error: message, isLoading: false });
          throw error;
        }
      },

      register: async (username: string, email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.post('/auth/register', {
            username,
            email,
            password,
          });
          const { user, access_token, refresh_token } = response.data.data;

          localStorage.setItem('access_token', access_token);
          localStorage.setItem('refresh_token', refresh_token);

          set({
            user,
            isAuthenticated: true,
            accessToken: access_token,
            refreshToken: refresh_token,
            isLoading: false,
          });
        } catch (error: any) {
          const message = error.response?.data?.message || 'Registration failed';
          set({ error: message, isLoading: false });
          throw error;
        }
      },

      logout: async () => {
        set({ isLoading: true });
        try {
          await api.post('/auth/logout');
          
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');

          set({
            user: null,
            isAuthenticated: false,
            accessToken: null,
            refreshToken: null,
            isLoading: false,
            error: null,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      initAuth: async () => {
        const accessToken = localStorage.getItem('access_token');
        const refreshToken = localStorage.getItem('refresh_token');

        if (!accessToken) {
          set({ isAuthenticated: false });
          return;
        }

        try {
          const response = await api.get('/auth/me');
          set({
            user: response.data.data,
            isAuthenticated: true,
            accessToken,
            refreshToken,
          });
        } catch (error) {
          if (refreshToken) {
            try {
              const refreshResponse = await api.post('/auth/refresh', {
                refresh_token: refreshToken,
              });
              const newAccessToken = refreshResponse.data.data.access_token;
              const newRefreshToken = refreshResponse.data.data.refresh_token;

              localStorage.setItem('access_token', newAccessToken);
              localStorage.setItem('refresh_token', newRefreshToken);

              const userResponse = await api.get('/auth/me');
              set({
                user: userResponse.data.data,
                isAuthenticated: true,
                accessToken: newAccessToken,
                refreshToken: newRefreshToken,
              });
            } catch (refreshError) {
              localStorage.removeItem('access_token');
              localStorage.removeItem('refresh_token');
              set({ isAuthenticated: false });
            }
          } else {
            localStorage.removeItem('access_token');
            set({ isAuthenticated: false });
          }
        }
      },

      updateProfile: async (data: Partial<User>) => {
        const { user } = get();
        if (!user) throw new Error('Not authenticated');

        set({ isLoading: true, error: null });
        try {
          const response = await api.put(`/users/${user.id}/profile`, data);
          set({
            user: response.data.data,
            isLoading: false,
          });
        } catch (error: any) {
          const message = error.response?.data?.message || 'Update failed';
          set({ error: message, isLoading: false });
          throw error;
        }
      },

      changePassword: async (oldPassword: string, newPassword: string) => {
        const { user } = get();
        if (!user) throw new Error('Not authenticated');

        set({ isLoading: true, error: null });
        try {
          await api.post(`/users/${user.id}/change-password`, {
            old_password: oldPassword,
            new_password: newPassword,
          });
          set({ isLoading: false });
        } catch (error: any) {
          const message = error.response?.data?.message || 'Password change failed';
          set({ error: message, isLoading: false });
          throw error;
        }
      },

      loginWithGoogle: async (token: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.post('/auth/google', { token });
          const { user, access_token, refresh_token } = response.data.data;

          localStorage.setItem('access_token', access_token);
          localStorage.setItem('refresh_token', refresh_token);

          set({
            user,
            isAuthenticated: true,
            accessToken: access_token,
            refreshToken: refresh_token,
            isLoading: false,
          });
        } catch (error: any) {
          const message = error.response?.data?.message || 'Google login failed';
          set({ error: message, isLoading: false });
          throw error;
        }
      },

      loginWithTelegram: async (data: any) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.post('/auth/telegram', data);
          const { user, access_token, refresh_token } = response.data.data;

          localStorage.setItem('access_token', access_token);
          localStorage.setItem('refresh_token', refresh_token);

          set({
            user,
            isAuthenticated: true,
            accessToken: access_token,
            refreshToken: refresh_token,
            isLoading: false,
          });
        } catch (error: any) {
          const message = error.response?.data?.message || 'Telegram login failed';
          set({ error: message, isLoading: false });
          throw error;
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'auth-store',
      version: 1,
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    }
  )
);
