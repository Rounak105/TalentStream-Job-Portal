require('dotenv').config();

const config = {
  port: process.env.PORT || 8001,
  mysql: {
    host: process.env.MYSQL_HOST || 'mock',
    port: parseInt(process.env.MYSQL_PORT || '3306', 10),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'job_fetcher'
  },
  fetchIntervalHours: parseInt(process.env.FETCH_INTERVAL_HOURS || '1', 10),
  scraperMaxAgeHours: parseInt(process.env.SCRAPER_MAX_AGE_HOURS || '168', 10),
  greenhouseCompanies: (process.env.GREENHOUSE_COMPANIES || 'stripe,figma,airbnb,lever')
    .split(',')
    .map(c => c.trim())
    .filter(Boolean),
  leverCompanies: (process.env.LEVER_COMPANIES || 'lever,vercel,figma,cockroachdb')
    .split(',')
    .map(c => c.trim())
    .filter(Boolean),
  wellfoundApiKey: process.env.WELLFOUND_API_KEY || '',
  apifyToken: process.env.APIFY_TOKEN || '',
  scraperApiKey: process.env.SCRAPERAPI_KEY || '',
  isSandboxMode: !process.env.MYSQL_HOST || process.env.MYSQL_HOST === 'mock'
};

module.exports = config;
