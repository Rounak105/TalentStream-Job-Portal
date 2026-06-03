const BaseFetcher = require('./baseFetcher');
const config = require('../config');

class LinkedInFetcher extends BaseFetcher {
  constructor() {
    super('LinkedIn');
  }

  async fetchJobs() {
    if (config.apifyToken) {
      return this._fetchJobsApify();
    } else if (config.scraperApiKey) {
      return this._fetchJobsScraperApi();
    } else {
      console.log('[LinkedInFetcher] No APIFY_TOKEN or SCRAPERAPI_KEY provided. Running in Sandbox Mode with mock data...');
      return this._generateSandboxJobs();
    }
  }

  async _fetchJobsApify() {
    console.log('[LinkedInFetcher] Dispatching LinkedIn scraper task on Apify cloud...');
    const axios = require('axios');
    const token = config.apifyToken;
    const actorId = 'apify~linkedin-jobs-scraper';
    const runUrl = `https://api.apify.com/v2/acts/${actorId}/runs?token=${token}&wait=120`;

    const payload = {
      "searchQueries": ["Software Engineer"],
      "locations": ["Remote"],
      "limit": 10
    };

    try {
      const runRes = await axios.post(runUrl, payload, { timeout: 130000 });
      if (runRes.status !== 201 && runRes.status !== 200) {
        throw new Error(`Apify run failed with status: ${runRes.status}`);
      }

      const runData = runRes.data.data;
      const datasetId = runData.defaultDatasetId;
      if (!datasetId) {
        throw new Error('Apify Actor run completed but did not return a defaultDatasetId.');
      }

      console.log(`[LinkedInFetcher] Apify run complete. Fetching dataset items from dataset ${datasetId}...`);
      const itemsUrl = `https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}`;
      const itemsRes = await axios.get(itemsUrl, { timeout: 30000 });

      const items = itemsRes.data;
      if (!Array.isArray(items)) {
        throw new Error('Apify dataset items response is not a valid list.');
      }

      console.log(`[LinkedInFetcher] Apify yielded ${items.length} items. Mapping details...`);
      const normalizedJobs = [];

      for (const item of items) {
        try {
          const title = item.title || item.position || '';
          const company = item.companyName || item.company || '';
          const location = item.location || 'Remote';
          const jobUrl = item.url || item.jobUrl || item.link || '';
          
          if (!title || !jobUrl) continue;

          let postedTime = new Date();
          const rawDate = item.publishedAt || item.postedAt || item.postDate || item.date;
          if (rawDate && !isNaN(Date.parse(rawDate))) {
            postedTime = new Date(rawDate);
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Skills derived from title
          const skills = this._deriveSkills(title);
          
          // Deduce employment type
          let employmentType = item.employmentType || 'Full-time';
          const titleLower = title.toLowerCase();
          if (titleLower.includes('contract') || titleLower.includes('contractor')) {
            employmentType = 'Contract';
          } else if (titleLower.includes('intern') || titleLower.includes('internship')) {
            employmentType = 'Internship';
          }

          normalizedJobs.push({
            title: title.trim(),
            company: company.trim(),
            location: location.trim(),
            platform: this.platform,
            posted_time: postedTime,
            job_url: jobUrl.trim(),
            skills,
            salary: item.salary || '',
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[LinkedInFetcher] Error parsing individual Apify item: ${itemErr.message}`);
        }
      }

      if (normalizedJobs.length === 0) {
        console.warn('[LinkedInFetcher] Apify returned 0 valid jobs. Falling back to sandbox mocks.');
        return this._generateSandboxJobs();
      }

      console.log(`[LinkedInFetcher] Scraped and normalized ${normalizedJobs.length} live LinkedIn jobs via Apify.`);
      return normalizedJobs;
    } catch (err) {
      console.warn(`[LinkedInFetcher] Apify scraping failed: ${err.message}. Falling back to sandbox mocks.`);
      return this._generateSandboxJobs();
    }
  }

  async _fetchJobsScraperApi() {
    console.log('[LinkedInFetcher] Fetching LinkedIn guest listings via ScraperAPI...');
    const axios = require('axios');
    const targetUrl = 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=Software%20Engineer&location=Remote';
    const proxyUrl = `http://api.scraperapi.com/?api_key=${config.scraperApiKey}&url=${encodeURIComponent(targetUrl)}`;

    try {
      const response = await axios.get(proxyUrl, { timeout: 60000 });
      const html = response.data;
      if (!html || typeof html !== 'string') {
        throw new Error('ScraperAPI returned empty or invalid response.');
      }

      const cardRegex = /<li[^>]*>([\s\S]*?)<\/li>/g;
      const matches = html.match(cardRegex) || [];
      const normalizedJobs = [];

      for (const card of matches) {
        try {
          const titleMatch = card.match(/class="base-search-card__title"[^>]*>\s*([\s\S]*?)\s*<\/h3>/);
          const urlMatch = card.match(/class="base-card__full-link"[^>]*href="([^"]+)"/);
          
          if (!titleMatch || !urlMatch) continue;

          const title = this._cleanText(titleMatch[1]);
          const jobUrl = urlMatch[1].trim();

          const companyMatch = card.match(/class="base-search-card__subtitle"[\s\S]*?>\s*([\s\S]*?)\s*<\/h4>/);
          const company = companyMatch ? this._cleanText(companyMatch[1]) : '';

          const locationMatch = card.match(/class="job-search-card__location"[^>]*>\s*([\s\S]*?)\s*<\/span>/);
          const location = locationMatch ? this._cleanText(locationMatch[1]) : 'Remote';

          let postedTime = new Date();
          const dateMatch = card.match(/datetime="([^"]+)"/);
          if (dateMatch && !isNaN(Date.parse(dateMatch[1]))) {
            postedTime = new Date(dateMatch[1]);
          } else {
            const timeTextMatch = card.match(/class="job-search-card__listdate[^"]*"[^>]*>\s*([\s\S]*?)\s*<\/time>/);
            if (timeTextMatch) {
              postedTime = this._parseRelativeTime(this._cleanText(timeTextMatch[1]));
            }
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          const skills = this._deriveSkills(title);

          // Deduce employment type
          let employmentType = 'Full-time';
          const titleLower = title.toLowerCase();
          if (titleLower.includes('contract') || titleLower.includes('contractor')) {
            employmentType = 'Contract';
          } else if (titleLower.includes('intern') || titleLower.includes('internship')) {
            employmentType = 'Internship';
          }

          normalizedJobs.push({
            title,
            company,
            location,
            platform: this.platform,
            posted_time: postedTime,
            job_url: jobUrl,
            skills,
            salary: '',
            employment_type: employmentType
          });
        } catch (cardErr) {
          console.warn(`[LinkedInFetcher] Error parsing card via ScraperAPI: ${cardErr.message}`);
        }
      }

      if (normalizedJobs.length === 0) {
        console.warn('[LinkedInFetcher] ScraperAPI returned 0 valid jobs. Falling back to sandbox mocks.');
        return this._generateSandboxJobs();
      }

      console.log(`[LinkedInFetcher] Scraped and normalized ${normalizedJobs.length} live LinkedIn jobs via ScraperAPI.`);
      return normalizedJobs;
    } catch (err) {
      console.warn(`[LinkedInFetcher] ScraperAPI scraping failed: ${err.message}. Falling back to sandbox mocks.`);
      return this._generateSandboxJobs();
    }
  }

  _cleanText(str) {
    if (!str) return '';
    return str.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }

  _parseRelativeTime(text) {
    const now = new Date();
    const lower = text.toLowerCase();
    
    if (lower.includes('hour')) {
      const match = lower.match(/(\d+)\s+hour/);
      const hrs = match ? parseInt(match[1], 10) : 1;
      return new Date(now.getTime() - hrs * 60 * 60 * 1000);
    }
    if (lower.includes('day')) {
      const match = lower.match(/(\d+)\s+day/);
      const days = match ? parseInt(match[1], 10) : 1;
      return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    }
    if (lower.includes('week')) {
      const match = lower.match(/(\d+)\s+week/);
      const weeks = match ? parseInt(match[1], 10) : 1;
      return new Date(now.getTime() - weeks * 7 * 24 * 60 * 60 * 1000);
    }
    if (lower.includes('month')) {
      const match = lower.match(/(\d+)\s+month/);
      const months = match ? parseInt(match[1], 10) : 1;
      return new Date(now.getTime() - months * 30 * 24 * 60 * 60 * 1000);
    }
    return now;
  }

  _deriveSkills(title) {
    const titleLower = title.toLowerCase();
    const skills = [];
    if (titleLower.includes('react')) skills.push('React', 'JavaScript');
    if (titleLower.includes('node')) skills.push('Node.js', 'Express');
    if (titleLower.includes('python')) skills.push('Python');
    if (titleLower.includes('go ') || titleLower.includes('golang')) skills.push('Go');
    if (titleLower.includes('typescript')) skills.push('TypeScript');
    if (titleLower.includes('rust')) skills.push('Rust');
    if (titleLower.includes('java')) skills.push('Java');
    if (titleLower.includes('cloud') || titleLower.includes('aws')) skills.push('AWS', 'Cloud Computing');
    if (titleLower.includes('frontend')) skills.push('CSS', 'HTML');
    if (titleLower.includes('backend')) skills.push('APIs', 'Databases');
    if (skills.length === 0) skills.push('Software Engineering');
    return skills;
  }

  _generateSandboxJobs() {
    const now = new Date();
    return [
      {
        title: 'Senior Frontend Engineer (React/TypeScript)',
        company: 'Microsoft',
        location: 'Remote (US)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 4 * 60 * 60 * 1000), // 4h ago
        job_url: 'https://linkedin.com/jobs/view/microsoft-senior-frontend-react-typescript',
        skills: ['React', 'TypeScript', 'CSS', 'Web Performance', 'UI/UX'],
        salary: '$160,000 - $210,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Staff Software Engineer (Cloud Infrastructure)',
        company: 'Google',
        location: 'Sunnyvale, CA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 14 * 60 * 60 * 1000), // 14h ago
        job_url: 'https://linkedin.com/jobs/view/google-staff-swe-cloud-infra',
        skills: ['Go', 'C++', 'Kubernetes', 'GCP', 'Distributed Systems'],
        salary: '$220,000 - $290,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Product Engineer (Instagram)',
        company: 'Meta',
        location: 'Menlo Park, CA (Hybrid)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 25 * 60 * 60 * 1000), // 25h ago
        job_url: 'https://linkedin.com/jobs/view/meta-product-engineer-instagram',
        skills: ['React Native', 'GraphQL', 'JavaScript', 'Product Design'],
        salary: '$185,000 - $245,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Senior Backend Engineer (Content Delivery)',
        company: 'Netflix',
        location: 'Los Gatos, CA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 36 * 60 * 60 * 1000), // 36h ago
        job_url: 'https://linkedin.com/jobs/view/netflix-senior-backend-content-delivery',
        skills: ['Java', 'Spring Boot', 'Cassandra', 'AWS', 'Microservices'],
        salary: '$300,000 - $450,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Software Development Engineer II (AWS S3)',
        company: 'Amazon',
        location: 'Seattle, WA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 48 * 60 * 60 * 1000), // 48h ago
        job_url: 'https://linkedin.com/jobs/view/amazon-sde-ii-aws-s3',
        skills: ['Java', 'Rust', 'Distributed Systems', 'Storage Services'],
        salary: '$150,000 - $195,000',
        employment_type: 'Full-time'
      }
    ];
  }
}

module.exports = LinkedInFetcher;
