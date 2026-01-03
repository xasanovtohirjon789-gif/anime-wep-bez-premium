import { useState, useEffect } from 'react';
import { useQuery } from 'react-query';
import api from '../services/api';
import AdminLayout from '../components/AdminLayout';
import StatsCard from '../components/StatsCard';
import AnalyticsChart from '../components/AnalyticsChart';
import UserManagement from '../components/UserManagement';
import AnimeManagement from '../components/AnimeManagement';
import ModeratorTools from '../components/ModeratorTools';
import SystemHealth from '../components/SystemHealth';
import './Dashboard.css';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'anime' | 'moderation' | 'system'>('overview');

  // Fetch analytics dashboard
  const { data: analytics, isLoading: analyticsLoading } = useQuery(
    'analytics-dashboard',
    () => api.get('/admin/analytics/dashboard').then((res) => res.data.data),
    { refetchInterval: 60000 } // Refetch every minute
  );

  // Fetch system health
  const { data: systemHealth } = useQuery(
    'system-health',
    () => api.get('/admin/system/health').then((res) => res.data.data),
    { refetchInterval: 30000 } // Refetch every 30 seconds
  );

  // Fetch user statistics
  const { data: userStats } = useQuery(
    'user-stats',
    () => api.get('/admin/users/stats').then((res) => res.data.data)
  );

  // Fetch revenue data
  const { data: revenueData } = useQuery(
    'revenue-data',
    () => api.get('/admin/payments/revenue?days=30').then((res) => res.data.data)
  );

  // Fetch conversion rate
  const { data: conversionRate } = useQuery(
    'conversion-rate',
    () => api.get('/admin/payments/conversion-rate').then((res) => res.data.data)
  );

  const handleClearCache = async () => {
    try {
      await api.post('/admin/system/clear-cache');
      alert('Cache cleared successfully');
    } catch (error) {
      alert('Failed to clear cache');
    }
  };

  const handleReindexSearch = async () => {
    try {
      await api.post('/admin/system/reindex-search');
      alert('Search reindexing started');
    } catch (error) {
      alert('Failed to start reindexing');
    }
  };

  if (analyticsLoading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  return (
    <AdminLayout>
      <div className="admin-dashboard">
        <div className="dashboard-header">
          <h1>Admin Dashboard</h1>
          <div className="header-actions">
            <button onClick={handleClearCache} className="btn btn-secondary">
              Clear Cache
            </button>
            <button onClick={handleReindexSearch} className="btn btn-secondary">
              Reindex Search
            </button>
          </div>
        </div>

        <div className="tabs">
          <button
            className={`tab ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </button>
          <button
            className={`tab ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            Users
          </button>
          <button
            className={`tab ${activeTab === 'anime' ? 'active' : ''}`}
            onClick={() => setActiveTab('anime')}
          >
            Anime
          </button>
          <button
            className={`tab ${activeTab === 'moderation' ? 'active' : ''}`}
            onClick={() => setActiveTab('moderation')}
          >
            Moderation
          </button>
          <button
            className={`tab ${activeTab === 'system' ? 'active' : ''}`}
            onClick={() => setActiveTab('system')}
          >
            System
          </button>
        </div>

        <div className="tab-content">
          {activeTab === 'overview' && (
            <div className="overview-tab">
              <div className="stats-grid">
                <StatsCard
                  title="Total Users"
                  value={analytics?.total_users || 0}
                  change={userStats?.monthly_change || 0}
                />
                <StatsCard
                  title="Premium Users"
                  value={analytics?.premium_users || 0}
                  subtitle={`${analytics?.conversion_rate?.toFixed(2) || 0}% conversion`}
                />
                <StatsCard
                  title="Total Revenue"
                  value={`$${(analytics?.total_revenue || 0).toLocaleString()}`}
                  change={revenueData?.monthly_change || 0}
                  percentChange
                />
                <StatsCard
                  title="Real-time Viewers"
                  value={analytics?.real_time_viewers || 0}
                />
              </div>

              <div className="charts-container">
                {revenueData && (
                  <AnalyticsChart
                    title="Revenue Trend (Last 30 days)"
                    data={revenueData.daily_revenue || []}
                    type="line"
                  />
                )}
                {analytics?.top_anime && (
                  <AnalyticsChart
                    title="Top Anime"
                    data={analytics.top_anime}
                    type="bar"
                  />
                )}
              </div>

              <div className="metrics-container">
                <div className="metric-card">
                  <h3>Average Watch Time</h3>
                  <p className="metric-value">
                    {Math.floor((analytics?.average_watch_time || 0) / 60)} minutes
                  </p>
                </div>
                <div className="metric-card">
                  <h3>CDN Usage</h3>
                  <p className="metric-value">
                    {(analytics?.cdn_usage_gb || 0).toFixed(2)} GB
                  </p>
                </div>
                <div className="metric-card">
                  <h3>Total Views</h3>
                  <p className="metric-value">
                    {(analytics?.total_watch_time || 0).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && <UserManagement />}
          {activeTab === 'anime' && <AnimeManagement />}
          {activeTab === 'moderation' && <ModeratorTools />}
          {activeTab === 'system' && <SystemHealth health={systemHealth} />}
        </div>
      </div>
    </AdminLayout>
  );
}
