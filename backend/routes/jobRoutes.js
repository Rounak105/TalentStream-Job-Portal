const express = require('express');
const router = express.Router();
const JobService = require('../services/jobService');
const config = require('../config');
const { pool } = require('../database');

const jobService = new JobService();

// We'll export this instance so server.js can trigger scheduled jobs
router.jobService = jobService;

// Express start time for uptime calculation
const startTime = Date.now();

// Expose access to scheduler metadata
router.schedulerMetadata = {
  status: 'stopped',
  last_run: null,
  last_run_stats: null,
  next_run: null
};

// 1. GET /health
router.get('/health', async (req, res) => {
  let dbStatus = 'unhealthy';
  let dbDetails = 'Disconnected';

  if (config.isSandboxMode) {
    dbStatus = 'healthy';
    dbDetails = `Sandbox In-Memory Database (Store Count: ${jobService.getMockCount()})`;
  } else {
    try {
      const conn = await pool.getConnection();
      try {
        await conn.query('SELECT 1');
        dbStatus = 'healthy';
        dbDetails = 'Connected to MySQL';
      } finally {
        conn.release();
      }
    } catch (err) {
      dbDetails = `MySQL Connection Failed: ${err.message}`;
    }
  }

  const uptimeSeconds = (Date.now() - startTime) / 1000;
  
  res.json({
    status: dbStatus === 'healthy' ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: {
      seconds: parseFloat(uptimeSeconds.toFixed(2)),
      formatted: `${Math.floor(uptimeSeconds / 3600)}h ${Math.floor((uptimeSeconds % 3600) / 60)}m ${Math.floor(uptimeSeconds % 60)}s`
    },
    database: {
      status: dbStatus,
      details: dbDetails
    },
    scheduler: router.schedulerMetadata,
    environment: {
      sandbox_mode: config.isSandboxMode,
      greenhouse_monitored_companies: config.greenhouseCompanies,
      lever_monitored_companies: config.leverCompanies
    }
  });
});

// 2. GET /jobs
router.get('/jobs', async (req, res) => {
  try {
    const filters = {
      platform: req.query.platform,
      hours: req.query.hours ? parseInt(req.query.hours, 10) : undefined,
      search: req.query.search
    };

    const jobs = await jobService.getJobs(filters);
    res.json(jobs);
  } catch (err) {
    console.error('API Error GET /jobs:', err.message);
    res.status(500).json({ error: 'An error occurred while retrieving job postings.' });
  }
});

// 3. GET /jobs/:id
router.get('/jobs/:id', async (req, res) => {
  try {
    const job = await jobService.getJobById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job posting not found.' });
    }
    res.json(job);
  } catch (err) {
    console.error('API Error GET /jobs/:id:', err.message);
    res.status(500).json({ error: 'An error occurred while retrieving the job posting.' });
  }
});

// 4. POST /jobs (Create manual job)
router.post('/jobs', async (req, res) => {
  try {
    const { title, company } = req.body;
    if (!title || !company) {
      return res.status(400).json({ error: 'Title and Company are required.' });
    }

    const job = await jobService.createJob(req.body);
    res.status(201).json(job);
  } catch (err) {
    console.error('API Error POST /jobs:', err.message);
    res.status(500).json({ error: 'An error occurred while creating the job posting.' });
  }
});

// 5. PUT /jobs/:id (Update job)
router.put('/jobs/:id', async (req, res) => {
  try {
    const updated = await jobService.updateJob(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: 'Job posting not found.' });
    }
    res.json(updated);
  } catch (err) {
    console.error('API Error PUT /jobs/:id:', err.message);
    res.status(500).json({ error: 'An error occurred while updating the job posting.' });
  }
});

// 6. DELETE /jobs/:id (Delete job)
router.delete('/jobs/:id', async (req, res) => {
  try {
    const success = await jobService.deleteJob(req.params.id);
    if (!success) {
      return res.status(404).json({ error: 'Job posting not found.' });
    }
    res.json({ status: 'deleted', message: 'Job posting successfully removed.' });
  } catch (err) {
    console.error('API Error DELETE /jobs/:id:', err.message);
    res.status(500).json({ error: 'An error occurred while removing the job posting.' });
  }
});

// 7. POST /jobs/fetch (Trigger manual fetch sync)
router.post('/jobs/fetch', async (req, res) => {
  if (router.schedulerMetadata.status === 'running') {
    return res.status(409).json({ error: 'A job fetching cycle is already in progress. Please try again later.' });
  }

  console.log('[API] Dispatching manual fetching cycle asynchronously...');
  
  router.schedulerMetadata.status = 'running';

  jobService.fetchAndStoreAllJobs()
    .then(stats => {
      router.schedulerMetadata.last_run = new Date().toISOString();
      router.schedulerMetadata.last_run_stats = stats;
      router.schedulerMetadata.status = 'idle';
    })
    .catch(err => {
      console.error('[API] Manual fetching cycle error:', err.message);
      router.schedulerMetadata.status = 'idle';
    });

  res.status(202).json({
    status: 'triggered',
    message: 'Manual fetch task successfully dispatched. Check \'/health\' or system logs for progress.'
  });
});

module.exports = router;
