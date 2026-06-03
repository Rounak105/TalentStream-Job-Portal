const BaseFetcher = require('./baseFetcher');
const config = require('../config');

class IndeedFetcher extends BaseFetcher {
  constructor() {
    super('Indeed');
  }

  async fetchJobs() {
    if (config.apifyToken) {
      return this._fetchJobsApify();
    } else if (config.scraperApiKey) {
      return this._fetchJobsScraperApi();
    } else {
      console.log('[IndeedFetcher] No APIFY_TOKEN or SCRAPERAPI_KEY provided. Running in Sandbox Mode with mock data...');
      return this._generateSandboxJobs();
    }
  }

  async _fetchJobsApify() {
    console.log('[IndeedFetcher] Dispatching Indeed scraper task on Apify cloud...');
    const axios = require('axios');
    const token = config.apifyToken;
    const actorId = 'apify~indeed-scraper';
    const runUrl = `https://api.apify.com/v2/acts/${actorId}/runs?token=${token}&wait=120`;

    const payload = {
      "position": "Software Engineer",
      "location": "Remote",
      "maxItems": 10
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

      console.log(`[IndeedFetcher] Apify run complete. Fetching dataset items from dataset ${datasetId}...`);
      const itemsUrl = `https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}`;
      const itemsRes = await axios.get(itemsUrl, { timeout: 30000 });

      const items = itemsRes.data;
      if (!Array.isArray(items)) {
        throw new Error('Apify dataset items response is not a valid list.');
      }

      console.log(`[IndeedFetcher] Apify yielded ${items.length} items. Mapping details...`);
      const normalizedJobs = [];

      for (const item of items) {
        try {
          const title = item.positionName || item.title || item.position || '';
          const company = item.company || item.companyName || '';
          const location = item.location || 'Remote';
          const jobUrl = item.url || item.jobUrl || item.link || '';

          if (!title || !jobUrl) continue;

          let postedTime = new Date();
          const rawDate = item.publishedAt || item.postedAt || item.postDate || item.date || item.publishedDate;
          if (rawDate) {
            if (!isNaN(Date.parse(rawDate))) {
              postedTime = new Date(rawDate);
            } else {
              postedTime = this._parseRelativeTime(String(rawDate));
            }
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Skills derived from title
          const skills = this._deriveSkills(title);

          // Deduce employment type
          let employmentType = item.employmentType || item.jobType || 'Full-time';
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
            salary: item.salary || item.salaryText || '',
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[IndeedFetcher] Error parsing individual Apify item: ${itemErr.message}`);
        }
      }

      if (normalizedJobs.length === 0) {
        console.warn('[IndeedFetcher] Apify returned 0 valid jobs. Falling back to sandbox mocks.');
        return this._generateSandboxJobs();
      }

      console.log(`[IndeedFetcher] Scraped and normalized ${normalizedJobs.length} live Indeed jobs via Apify.`);
      return normalizedJobs;
    } catch (err) {
      console.warn(`[IndeedFetcher] Apify scraping failed: ${err.message}. Falling back to sandbox mocks.`);
      return this._generateSandboxJobs();
    }
  }

  async _fetchJobsScraperApi() {
    console.log('[IndeedFetcher] Fetching Indeed search listings via ScraperAPI...');
    const axios = require('axios');
    const targetUrl = 'https://www.indeed.com/jobs?q=Software+Engineer&l=Remote&sort=date';
    const proxyUrl = `http://api.scraperapi.com/?api_key=${config.scraperApiKey}&url=${encodeURIComponent(targetUrl)}&render=true`;

    try {
      const response = await axios.get(proxyUrl, { timeout: 60000 });
      const html = response.data;
      if (!html || typeof html !== 'string') {
        throw new Error('ScraperAPI returned empty or invalid response.');
      }

      const jobCardRegex = /<div[^>]*class="[^"]*job_seen_beacon[^"]*"[\s\S]*?<\/div>/g;
      const matches = html.match(jobCardRegex) || [];
      const normalizedJobs = [];

      for (const card of matches) {
        try {
          const titleMatch = card.match(/class="[^"]*jobTitle[^"]*"[^>]*>([\s\S]*?)<\/h2>/);
          if (!titleMatch) continue;
          const title = this._cleanText(titleMatch[1]);

          const companyMatch = card.match(/class="companyName"[^>]*>([\s\S]*?)<\/span>/) ||
                               card.match(/data-testid="company-name"[^>]*>([\s\S]*?)<\/span>/);
          if (!companyMatch) continue;
          const company = this._cleanText(companyMatch[1]);

          const locationMatch = card.match(/class="companyLocation"[^>]*>([\s\S]*?)<\/div>/) ||
                                card.match(/data-testid="text-location"[^>]*>([\s\S]*?)<\/div>/);
          const location = locationMatch ? this._cleanText(locationMatch[1]) : 'Remote';

          const jkMatch = card.match(/data-jk="([^"]+)"/);
          const jobUrl = jkMatch 
            ? `https://www.indeed.com/viewjob?jk=${jkMatch[1]}` 
            : `https://www.indeed.com/jobs?q=Software+Engineer`;

          let postedTime = new Date();
          const dateMatch = card.match(/class="date"[^>]*>([\s\S]*?)<\/span>/);
          if (dateMatch) {
            const dateStr = this._cleanText(dateMatch[1]);
            postedTime = this._parseRelativeTime(dateStr);
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Skills derived from title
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
            title: title.trim(),
            company: company.trim(),
            location: location.trim(),
            platform: this.platform,
            posted_time: postedTime,
            job_url: jobUrl.trim(),
            skills,
            salary: '',
            employment_type: employmentType
          });
        } catch (cardErr) {
          console.warn(`[IndeedFetcher] Error parsing card via ScraperAPI: ${cardErr.message}`);
        }
      }

      if (normalizedJobs.length === 0) {
        console.warn('[IndeedFetcher] ScraperAPI returned 0 valid jobs. Falling back to sandbox mocks.');
        return this._generateSandboxJobs();
      }

      console.log(`[IndeedFetcher] Scraped and normalized ${normalizedJobs.length} live Indeed jobs via ScraperAPI.`);
      return normalizedJobs;
    } catch (err) {
      console.warn(`[IndeedFetcher] ScraperAPI scraping failed: ${err.message}. Falling back to sandbox mocks.`);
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
    
    if (lower.includes('just') || lower.includes('today')) {
      return now;
    }
    const match = lower.match(/(\d+)\s+day/);
    if (match) {
      const days = parseInt(match[1], 10);
      return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    }
    if (lower.includes('30+')) {
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    return now;
  }

  _deriveSkills(title) {
    const titleLower = title.toLowerCase();
    const skills = [];
    if (titleLower.includes('react')) skills.push('React', 'TypeScript');
    if (titleLower.includes('node')) skills.push('Node.js', 'Express');
    if (titleLower.includes('python')) skills.push('Python', 'Django');
    if (titleLower.includes('aws') || titleLower.includes('cloud')) skills.push('AWS', 'Terraform');
    if (titleLower.includes('c#') || titleLower.includes('.net')) skills.push('C#', '.NET');
    if (skills.length === 0) skills.push('Software Engineering');
    return skills;
  }

  _generateSandboxJobs() {
    const now = new Date();
    return [
      {
        title: 'Senior Software Engineer (MuleSoft Core)',
        company: 'Salesforce',
        location: 'San Francisco, CA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 8 * 60 * 60 * 1000), // 8h ago
        job_url: 'https://indeed.com/viewjob?jk=salesforce-senior-mulesoft-core',
        skills: ['Java', 'APIs', 'Integration Platforms', 'SaaS Architecture'],
        salary: '$150,000 - $190,000',
        employment_type: 'Full-time'
      },
      {
        title: 'iOS Application Developer (Swift/SwiftUI)',
        company: 'Apple',
        location: 'Cupertino, CA (Onsite)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 20 * 60 * 60 * 1000), // 20h ago
        job_url: 'https://indeed.com/viewjob?jk=apple-ios-app-developer-swift',
        skills: ['Swift', 'SwiftUI', 'Objective-C', 'iOS Core Data'],
        salary: '$170,000 - $230,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Lead React Developer (Creative Cloud UI)',
        company: 'Adobe',
        location: 'San Jose, CA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 32 * 60 * 60 * 1000), // 32h ago
        job_url: 'https://indeed.com/viewjob?jk=adobe-lead-react-developer-cc',
        skills: ['React', 'Redux', 'TypeScript', 'Web Canvas APIs'],
        salary: '$140,000 - $180,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Desktop Client Software Engineer',
        company: 'Slack',
        location: 'Remote (US)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 44 * 60 * 60 * 1000), // 44h ago
        job_url: 'https://indeed.com/viewjob?jk=slack-desktop-client-engineer',
        skills: ['Electron', 'JavaScript', 'React', 'Desktop OS APIs'],
        salary: '$130,000 - $175,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Staff Backend Systems Engineer (Billing Platform)',
        company: 'Stripe',
        location: 'Remote (US/Canada)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 56 * 60 * 60 * 1000), // 56h ago
        job_url: 'https://indeed.com/viewjob?jk=stripe-staff-backend-billing',
        skills: ['Ruby', 'Go', 'API Design', 'Database Sharding', 'Redis'],
        salary: '$190,000 - $250,000',
        employment_type: 'Full-time'
      }
    ];
  }
}

module.exports = IndeedFetcher;
