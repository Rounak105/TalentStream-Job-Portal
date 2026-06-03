import React, { useState, useEffect, useCallback } from 'react';
import StatsGrid from './components/StatsGrid';
import JobCard from './components/JobCard';
import JobModal from './components/JobModal';

const API_BASE = 'http://127.0.0.1:8001';

export default function App() {
  const [jobs, setJobs] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activePlatform, setActivePlatform] = useState('all');
  const [ageLimit, setAgeLimit] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  // Theme Sync Effect
  useEffect(() => {
    if (theme === 'light') {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // Toast Helper
  const addToast = useCallback((title, desc, type = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, title, desc, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4800);
  }, []);

  // Fetch Jobs List
  const fetchJobs = useCallback(async (age = ageLimit) => {
    setLoading(true);
    try {
      let url = `${API_BASE}/jobs`;
      if (age !== 'all') {
        url += `?hours=${age}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error('API server responded with error');
      const data = await res.json();
      setJobs(data);
    } catch (err) {
      console.error('Failed to retrieve jobs:', err);
      addToast('Error', 'Unable to retrieve jobs from server.', 'error');
    } finally {
      setLoading(false);
    }
  }, [ageLimit, addToast]);

  // Fetch Health Check
  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (!res.ok) throw new Error('Health check degraded');
      const data = await res.json();
      setHealth(data);
    } catch (err) {
      console.error('Failed to get health:', err);
    }
  }, []);

  // Syncing polling task
  const pollSyncStatus = useCallback(() => {
    let checkCount = 0;
    const interval = setInterval(async () => {
      checkCount++;
      try {
        const res = await fetch(`${API_BASE}/health`);
        const data = await res.json();
        setHealth(data);

        if (data.scheduler.status !== 'running' || checkCount > 30) {
          clearInterval(interval);
          setSyncing(false);
          fetchJobs(); // Reload jobs

          const stats = data.scheduler.last_run_stats;
          if (stats) {
            addToast(
              'Sync Success',
              `Imported ${stats.successfully_persisted} openings. (Deduplicated: ${stats.duplicates_ignored} items)`,
              'success'
            );
          } else {
            addToast('Sync Completed', 'Job listings successfully sync\'d.', 'success');
          }
        }
      } catch (err) {
        clearInterval(interval);
        setSyncing(false);
        fetchJobs();
      }
    }, 1500);
  }, [fetchJobs, addToast]);

  // Trigger manual sync
  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    addToast('Processing Sync', 'Scraping job boards concurrently. Please wait...', 'info');

    try {
      const res = await fetch(`${API_BASE}/jobs/fetch`, { method: 'POST' });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Sync request rejected');
      }
      pollSyncStatus();
    } catch (err) {
      addToast('Sync Failed', err.message || 'Server was busy.', 'error');
      setSyncing(false);
    }
  };

  // Create Job
  const handleCreateJob = async (payload) => {
    try {
      const res = await fetch(`${API_BASE}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create job');
      }

      setIsModalOpen(false);
      fetchJobs();
      addToast('Listing Created', `Successfully added '${payload.title}' manual job.`, 'success');
    } catch (err) {
      addToast('Save Failed', err.message, 'error');
    }
  };

  // Update Job
  const handleUpdateJob = async (payload) => {
    if (!editingJob?.id) return;
    try {
      const res = await fetch(`${API_BASE}/jobs/${editingJob.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update job');
      }

      setIsModalOpen(false);
      setEditingJob(null);
      fetchJobs();
      addToast('Listing Updated', `Successfully updated job information.`, 'success');
    } catch (err) {
      addToast('Update Failed', err.message, 'error');
    }
  };

  // Delete Job
  const handleDeleteJob = async (id) => {
    if (!window.confirm('Are you sure you want to delete this job posting? This cannot be undone.')) return;
    try {
      const res = await fetch(`${API_BASE}/jobs/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete job');
      }
      fetchJobs();
      addToast('Listing Deleted', 'Successfully removed job posting.', 'success');
    } catch (err) {
      addToast('Delete Failed', err.message, 'error');
    }
  };

  const openCreateModal = () => {
    setEditingJob(null);
    setIsModalOpen(true);
  };

  const openEditModal = (job) => {
    setEditingJob(job);
    setIsModalOpen(true);
  };

  // Lifecycle
  useEffect(() => {
    fetchHealth();
    fetchJobs();

    const healthInterval = setInterval(fetchHealth, 15000);
    return () => clearInterval(healthInterval);
  }, [fetchHealth, fetchJobs]);

  const handleAgeChange = (e) => {
    const value = e.target.value;
    setAgeLimit(value);
    fetchJobs(value);
  };

  const filteredJobs = jobs.filter(job => {
    if (activePlatform !== 'all' && job.platform.toLowerCase() !== activePlatform.toLowerCase()) {
      return false;
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const titleMatch = job.title?.toLowerCase().includes(query);
      const companyMatch = job.company?.toLowerCase().includes(query);
      const skillsMatch = job.skills?.some(s => s.toLowerCase().includes(query));
      return titleMatch || companyMatch || skillsMatch;
    }

    return true;
  });

  return (
    <div className="app-container">
      {/* App Header */}
      <header className="app-header glass-panel">
        <div className="brand-section">
          <div className="brand-logo">
            <i className="fa-solid fa-bolt"></i>
          </div>
          <h1 className="brand-title">Talent<span>Stream</span></h1>
        </div>
        <div className="diagnostics-bar">
          <button 
            className="btn btn-secondary btn-icon-only theme-toggle-btn" 
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Theme"
            style={{ marginRight: '0.5rem' }}
          >
            <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}`}></i>
          </button>
          <div className="diagnostic-item">
            <span className="status-indicator">
              <span className={`status-dot ${health?.database?.status === 'healthy' ? 'online' : 'offline'}`}></span>
              {health?.database?.status === 'healthy' ? 'Engine Active' : 'Connecting...'}
            </span>
          </div>
        </div>
      </header>

      {/* Stats Widgets */}
      <StatsGrid jobs={jobs} health={health} />

      {/* Control Panel / Filter Bar */}
      <div className="control-panel glass-panel">
        <div className="search-and-sync">
          <div className="search-wrapper">
            <i className="fa-solid fa-magnifying-glass search-icon"></i>
            <input 
              type="text" 
              placeholder="Search jobs by title, company, or skills..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>
          <div className="action-buttons">
            <button className="btn btn-secondary" onClick={openCreateModal}>
              <i className="fa-solid fa-plus"></i> Add Job Listing
            </button>
            <button 
              className={`btn btn-primary ${syncing ? 'spinning' : ''}`}
              disabled={syncing}
              onClick={handleManualSync}
            >
              <i className="fa-solid fa-arrows-rotate"></i>
              <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </div>

        <div className="filters-row">
          <div className="platform-pills">
            {['All', 'Greenhouse', 'Lever', 'Wellfound', 'RemoteOK', 'LinkedIn', 'Indeed', 'Naukri', 'Remotive', 'Arbeitnow', 'Hasjob', 'Manual'].map(platform => (
              <button 
                key={platform} 
                className={`pill ${activePlatform === platform.toLowerCase() ? 'active' : ''}`}
                onClick={() => setActivePlatform(platform.toLowerCase())}
              >
                {platform}
              </button>
            ))}
          </div>

          <div className="select-filter-wrapper">
            <span className="filter-label">Age Filter:</span>
            <select 
              value={ageLimit} 
              onChange={handleAgeChange}
              className="filter-select"
            >
              <option value="12">Last 12 Hours</option>
              <option value="24">Last 24 Hours</option>
              <option value="72">Last 3 Days</option>
              <option value="all">All Postings</option>
            </select>
          </div>
        </div>
      </div>

      {/* Jobs Grid area */}
      <div className="jobs-grid-container">
        {loading ? (
          <div className="jobs-loader">
            <div className="spinner-ring"></div>
            <span style={{ color: 'var(--text-secondary)' }}>Loading job postings...</span>
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="jobs-empty-state">
            <i className="fa-solid fa-folder-open empty-icon"></i>
            <h3 className="empty-title">No listings found</h3>
            <p className="empty-desc">
              Try relaxing your filters, changing search terms, or trigger a "Sync Now" to scrape new resources.
            </p>
            <button className="btn btn-primary" onClick={openCreateModal} style={{ marginTop: '1.25rem' }}>
              <i className="fa-solid fa-plus"></i> Add Job Listing
            </button>
          </div>
        ) : (
          <div className="jobs-grid">
            {filteredJobs.map(job => (
              <JobCard 
                key={job.id} 
                job={job} 
                onEdit={openEditModal}
                onDelete={handleDeleteJob}
              />
            ))}
          </div>
        )}
      </div>

      {/* CRUD Add/Edit Modal */}
      <JobModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={editingJob ? handleUpdateJob : handleCreateJob}
        editingJob={editingJob}
      />

      {/* Toast Notification HUD */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`}>
            <i className={`fa-solid ${
              t.type === 'success' ? 'fa-circle-check' :
              t.type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info'
            }`}></i>
            <div className="toast-content">
              <span className="toast-title">{t.title}</span>
              <span className="toast-desc">{t.desc}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
