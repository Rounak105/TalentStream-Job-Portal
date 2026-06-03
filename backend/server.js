const express = require('express');
const cors = require('cors');
const config = require('./config');
const { initDb } = require('./database');
const jobRouter = require('./routes/jobRoutes');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Routes
app.use('/', jobRouter);

// Basic home route
app.get('/', (req, res) => {
  res.json({
    service: "Job Fetcher Aggregator Node.js Backend",
    status: "online",
    documentation: "/docs (Not configured)",
    health_check: "/health",
    endpoints: {
      get_jobs: "/jobs",
      get_jobs_filtered: "/jobs?platform=remoteok&hours=24",
      manual_trigger: "/jobs/fetch"
    }
  });
});

// Setup scheduled task
function startScheduler() {
  const jobService = jobRouter.jobService;
  const metadata = jobRouter.schedulerMetadata;

  const intervalMs = config.fetchIntervalHours * 60 * 60 * 1000;
  
  async function runFetchCycle() {
    console.log('[Scheduler] Running scheduled job fetch cycle...');
    metadata.status = 'running';
    try {
      const stats = await jobService.fetchAndStoreAllJobs();
      metadata.last_run_stats = stats;
      metadata.last_run = new Date().toISOString();
    } catch (err) {
      console.error('[Scheduler] Failed scheduled job fetch cycle:', err.message);
    } finally {
      metadata.status = 'idle';
      metadata.next_run = new Date(Date.now() + intervalMs).toISOString();
    }
  }

  // Set running state and trigger startup run
  metadata.status = 'idle';
  
  // Schedule interval
  setInterval(runFetchCycle, intervalMs);
  metadata.next_run = new Date(Date.now() + intervalMs).toISOString();

  // Run immediately at startup
  runFetchCycle();
  console.log(`[Scheduler] Background scheduler active. Run interval: ${config.fetchIntervalHours} hour(s).`);
}

// Bootstrap Server
async function bootstrap() {
  try {
    // 1. Initialize Database
    await initDb();
    
    // 2. Start Scheduler
    startScheduler();

    // 3. Listen on Port
    app.listen(config.port, () => {
      console.log(`==================================================`);
      console.log(`Job Fetcher Node.js Server listening on port ${config.port}`);
      console.log(`Sandbox Mode Status: ${config.isSandboxMode}`);
      console.log(`==================================================`);
    });
  } catch (err) {
    console.error('Server failed to bootstrap:', err.message);
    process.exit(1);
  }
}

bootstrap();
