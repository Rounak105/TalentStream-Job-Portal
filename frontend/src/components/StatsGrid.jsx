import React from 'react';

export default function StatsGrid({ jobs, health }) {
  const totalCount = jobs.length;
  const platformCounts = jobs.reduce((acc, job) => {
    const p = job.platform.toLowerCase();
    acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});

  const databaseStatus = health?.database?.status === 'healthy' ? 'Healthy' : 'Unknown';
  const databaseDetails = health?.database?.details || 'Disconnected';
  const environmentMode = health?.environment?.sandbox_mode ? 'Sandbox' : 'Production';
  const uptime = health?.uptime?.formatted || '0h 0m 0s';

  // Find top platform by count (excluding 'manual')
  const topPlatform = Object.entries(platformCounts)
    .filter(([p]) => p !== 'manual')
    .sort((a, b) => b[1] - a[1])[0];
  const topPlatformName = topPlatform ? topPlatform[0].charAt(0).toUpperCase() + topPlatform[0].slice(1) : 'None';
  const topPlatformCount = topPlatform ? topPlatform[1] : 0;

  return (
    <div className="stats-grid">
      <div className="stat-card glass-panel">
        <div className="stat-icon">
          <i className="fa-solid fa-briefcase"></i>
        </div>
        <div className="stat-info">
          <span className="stat-label">Active Listings</span>
          <span className="stat-value">{totalCount}</span>
        </div>
      </div>
      <div className="stat-card glass-panel">
        <div className="stat-icon">
          <i className="fa-solid fa-database"></i>
        </div>
        <div className="stat-info">
          <span className="stat-label">DB Adapter</span>
          <span className="stat-value" style={{ fontSize: '1.15rem', color: '#10b981' }} title={databaseDetails}>
            {databaseStatus} ({environmentMode})
          </span>
        </div>
      </div>
      <div className="stat-card glass-panel">
        <div className="stat-icon">
          <i className="fa-solid fa-clock"></i>
        </div>
        <div className="stat-info">
          <span className="stat-label">Uptime</span>
          <span className="stat-value">{uptime}</span>
        </div>
      </div>
      <div className="stat-card glass-panel">
        <div className="stat-icon">
          <i className="fa-solid fa-share-nodes"></i>
        </div>
        <div className="stat-info">
          <span className="stat-label">Top Scraper Source</span>
          <span className="stat-value" style={{ fontSize: '1.25rem' }}>
            {topPlatformName} ({topPlatformCount})
          </span>
        </div>
      </div>
    </div>
  );
}
