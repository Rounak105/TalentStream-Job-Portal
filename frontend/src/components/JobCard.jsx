import React from 'react';

function formatTimeDiff(isoString) {
  if (!isoString) return 'Unknown';
  const now = new Date();
  const past = new Date(isoString);
  const diffMs = now.getTime() - past.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
}

export default function JobCard({ job, onEdit, onDelete }) {
  const initLetter = job.company ? job.company.charAt(0).toUpperCase() : '?';
  const readableTime = formatTimeDiff(job.posted_time);

  return (
    <div className="job-card" data-platform={job.platform.toLowerCase()}>
      <div className="card-meta-top">
        <span className="card-platform-badge">{job.platform}</span>
        <span className="card-time" title={new Date(job.posted_time).toLocaleString()}>
          <i className="fa-regular fa-clock"></i> {readableTime}
        </span>
      </div>

      <div className="card-company-area">
        <div className="company-logo-circle">{initLetter}</div>
        <div className="card-company-name">{job.company}</div>
      </div>

      <h3 className="card-title" title={job.title}>{job.title}</h3>

      <div className="card-details-grid">
        <div className="detail-badge">
          <i className="fa-solid fa-location-dot"></i>
          <span>{job.location}</span>
        </div>
        <div className="detail-badge">
          <i className="fa-solid fa-briefcase"></i>
          <span>{job.employment_type || 'Full-time'}</span>
        </div>
        {job.salary && (
          <div className="detail-badge salary-badge">
            <i className="fa-solid fa-dollar-sign"></i>
            <span>{job.salary}</span>
          </div>
        )}
      </div>

      <div className="card-skills-area">
        {job.skills && job.skills.length > 0 ? (
          job.skills.slice(0, 4).map((skill, idx) => (
            <span className="skill-tag" key={idx}>{skill}</span>
          ))
        ) : (
          <span className="skill-tag" style={{ background: 'transparent', borderColor: 'transparent', color: 'var(--text-muted)' }}>
            General Tech Role
          </span>
        )}
      </div>

      <div className="card-action-row">
        <a href={job.job_url} target="_blank" rel="noopener noreferrer" className="btn-card-link">
          <span>Apply Position</span>
          <i className="fa-solid fa-arrow-up-right-from-square"></i>
        </a>

        <div className="admin-card-actions">
          <button className="btn-admin btn-admin-edit" onClick={() => onEdit(job)} title="Edit Job Details">
            <i className="fa-solid fa-pen"></i>
          </button>
          <button className="btn-admin btn-admin-delete" onClick={() => onDelete(job.id)} title="Delete Job Listing">
            <i className="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    </div>
  );
}
