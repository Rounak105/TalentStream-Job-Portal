import React, { useState, useEffect } from 'react';

export default function JobModal({ isOpen, onClose, onSubmit, editingJob }) {
  const [formData, setFormData] = useState({
    title: '',
    company: '',
    location: 'Remote',
    salary: '',
    employment_type: 'Full-time',
    skills: '',
    job_url: '',
    platform: 'Manual'
  });

  useEffect(() => {
    if (editingJob) {
      setFormData({
        title: editingJob.title || '',
        company: editingJob.company || '',
        location: editingJob.location || 'Remote',
        salary: editingJob.salary || '',
        employment_type: editingJob.employment_type || 'Full-time',
        skills: Array.isArray(editingJob.skills) ? editingJob.skills.join(', ') : '',
        job_url: editingJob.job_url || '',
        platform: editingJob.platform || 'Manual'
      });
    } else {
      setFormData({
        title: '',
        company: '',
        location: 'Remote',
        salary: '',
        employment_type: 'Full-time',
        skills: '',
        job_url: '',
        platform: 'Manual'
      });
    }
  }, [editingJob, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.company.trim()) {
      alert('Title and Company are required fields.');
      return;
    }

    const skillsArray = formData.skills
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const payload = {
      ...formData,
      skills: skillsArray
    };

    onSubmit(payload);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content glass-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{editingJob ? 'Edit Job Listing' : 'Add Job Listing'}</h2>
          <button className="btn-close-modal" onClick={onClose}>
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onSubmit={handleFormSubmit}>
          <div className="form-group">
            <label className="form-label">Job Title *</label>
            <input 
              type="text" 
              name="title" 
              value={formData.title} 
              onChange={handleChange}
              placeholder="e.g. Senior React Developer"
              className="form-input"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Company Name *</label>
            <input 
              type="text" 
              name="company" 
              value={formData.company} 
              onChange={handleChange}
              placeholder="e.g. Stripe"
              className="form-input"
              required
            />
          </div>

          <div className="form-row-grid">
            <div className="form-group">
              <label className="form-label">Location</label>
              <input 
                type="text" 
                name="location" 
                value={formData.location} 
                onChange={handleChange}
                placeholder="e.g. Remote, San Francisco"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Employment Type</label>
              <select 
                name="employment_type" 
                value={formData.employment_type} 
                onChange={handleChange}
                className="form-select"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>
          </div>

          <div className="form-row-grid">
            <div className="form-group">
              <label className="form-label">Salary Range</label>
              <input 
                type="text" 
                name="salary" 
                value={formData.salary} 
                onChange={handleChange}
                placeholder="e.g. $120k - $150k"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Platform Tag</label>
              <select 
                name="platform" 
                value={formData.platform} 
                onChange={handleChange}
                className="form-select"
              >
                <option value="Manual">Manual</option>
                <option value="Greenhouse">Greenhouse</option>
                <option value="Lever">Lever</option>
                <option value="Wellfound">Wellfound</option>
                <option value="RemoteOK">RemoteOK</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Indeed">Indeed</option>
                <option value="Naukri">Naukri</option>
                <option value="Remotive">Remotive</option>
                <option value="Arbeitnow">Arbeitnow</option>
                <option value="Hasjob">Hasjob</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Required Skills (comma-separated)</label>
            <input 
              type="text" 
              name="skills" 
              value={formData.skills} 
              onChange={handleChange}
              placeholder="React, Node.js, CSS, SQL"
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Job Posting URL</label>
            <input 
              type="url" 
              name="job_url" 
              value={formData.job_url} 
              onChange={handleChange}
              placeholder="https://company.com/careers/job"
              className="form-input"
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">
              {editingJob ? 'Save Changes' : 'Publish Listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
