const BaseFetcher = require('./baseFetcher');
const config = require('../config');

class NaukriFetcher extends BaseFetcher {
  constructor() {
    super('Naukri');
  }

  async fetchJobs() {
    if (config.apifyToken) {
      return this._fetchJobsApify();
    } else if (config.scraperApiKey) {
      return this._fetchJobsScraperApi();
    } else {
      console.log('[NaukriFetcher] No APIFY_TOKEN or SCRAPERAPI_KEY provided. Running in Sandbox Mode with mock data...');
      return this._generateSandboxJobs();
    }
  }

  async _fetchJobsApify() {
    console.log('[NaukriFetcher] Dispatching Naukri scraper task on Apify cloud...');
    const axios = require('axios');
    const token = config.apifyToken;
    const actorId = 'apify~naukri-scraper';
    const runUrl = `https://api.apify.com/v2/acts/${actorId}/runs?token=${token}&wait=120`;

    const payload = {
      "searchQuery": "Software Engineer",
      "location": "Remote",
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

      console.log(`[NaukriFetcher] Apify run complete. Fetching dataset items from dataset ${datasetId}...`);
      const itemsUrl = `https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}`;
      const itemsRes = await axios.get(itemsUrl, { timeout: 30000 });

      const items = itemsRes.data;
      if (!Array.isArray(items)) {
        throw new Error('Apify dataset items response is not a valid list.');
      }

      console.log(`[NaukriFetcher] Apify yielded ${items.length} items. Mapping details...`);
      const normalizedJobs = [];

      for (const item of items) {
        try {
          const title = item.title || item.position || item.jobTitle || '';
          const company = item.companyName || item.company || '';
          const location = item.location || 'Remote';
          const jobUrl = item.url || item.jobUrl || item.link || '';

          if (!title || !jobUrl) continue;

          let postedTime = new Date();
          const rawDate = item.publishedAt || item.postedAt || item.postDate || item.date;
          if (rawDate) {
            if (!isNaN(Date.parse(rawDate))) {
              postedTime = new Date(rawDate);
            } else {
              postedTime = this._parseRelativeTime(String(rawDate));
            }
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Skills: if item.skills is array/string use that, else derive
          let skills = [];
          if (Array.isArray(item.skills)) {
            skills = item.skills.map(s => typeof s === 'string' ? s.trim() : (s.name || '')).filter(Boolean);
          } else if (typeof item.skills === 'string') {
            skills = item.skills.split(',').map(s => s.trim()).filter(Boolean);
          }
          if (skills.length === 0) {
            skills = this._deriveSkills(title);
          }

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
            salary: item.salary || item.salaryText || item.salaryRange || '',
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[NaukriFetcher] Error parsing individual Apify item: ${itemErr.message}`);
        }
      }

      if (normalizedJobs.length === 0) {
        console.warn('[NaukriFetcher] Apify returned 0 valid jobs. Falling back to sandbox mocks.');
        return this._generateSandboxJobs();
      }

      console.log(`[NaukriFetcher] Scraped and normalized ${normalizedJobs.length} live Naukri jobs via Apify.`);
      return normalizedJobs;
    } catch (err) {
      console.warn(`[NaukriFetcher] Apify scraping failed: ${err.message}. Falling back to sandbox mocks.`);
      return this._generateSandboxJobs();
    }
  }

  async _fetchJobsScraperApi() {
    console.log('[NaukriFetcher] Fetching Naukri search listings via ScraperAPI...');
    const axios = require('axios');
    const targetUrl = 'https://www.naukri.com/software-engineer-jobs-in-remote';
    const proxyUrl = `http://api.scraperapi.com/?api_key=${config.scraperApiKey}&url=${encodeURIComponent(targetUrl)}&render=true`;

    try {
      const response = await axios.get(proxyUrl, { timeout: 60000 });
      const html = response.data;
      if (!html || typeof html !== 'string') {
        throw new Error('ScraperAPI returned empty or invalid HTML.');
      }

      const jobRegex = /<article[^>]*class="jobTuple"[^>]*>([\s\S]*?)<\/article>/g;
      const matches = html.match(jobRegex) || [];
      const normalizedJobs = [];

      for (const card of matches) {
        try {
          const titleMatch = card.match(/class="title[^>]*>([\s\S]*?)<\/a>/);
          if (!titleMatch) continue;
          const title = this._cleanText(titleMatch[1]);

          const companyMatch = card.match(/class="subTitle[^>]*>([\s\S]*?)<\/a>/) ||
                               card.match(/class="[^"]*companyName[^"]*"[^>]*>([\s\S]*?)<\/a>/);
          if (!companyMatch) continue;
          const company = this._cleanText(companyMatch[1]);

          const locationMatch = card.match(/class="[^"]*location[^"]*"[^>]*>([\s\S]*?)<\/span>/);
          const location = locationMatch ? this._cleanText(locationMatch[1]) : 'Remote';

          const urlMatch = card.match(/href="([^"]+)"/);
          const jobUrl = urlMatch ? urlMatch[1] : 'https://www.naukri.com';

          const skills = [];
          const skillTagsRegex = /<li[^>]*class="keySkill"[^>]*>([\s\S]*?)<\/li>/g;
          let skillMatch;
          while ((skillMatch = skillTagsRegex.exec(card)) !== null) {
            skills.push(this._cleanText(skillMatch[1]));
          }

          normalizedJobs.push({
            title,
            company,
            location,
            platform: this.platform,
            posted_time: new Date(),
            job_url: jobUrl,
            skills: skills.length > 0 ? skills : this._deriveSkills(title),
            salary: '',
            employment_type: 'Full-time'
          });
        } catch (cardErr) {
          console.warn(`[NaukriFetcher] Error parsing card via ScraperAPI: ${cardErr.message}`);
        }
      }

      if (normalizedJobs.length === 0) {
        console.warn('[NaukriFetcher] ScraperAPI returned 0 valid jobs. Falling back to sandbox mocks.');
        return this._generateSandboxJobs();
      }

      console.log(`[NaukriFetcher] Scraped and normalized ${normalizedJobs.length} live Naukri jobs via ScraperAPI.`);
      return normalizedJobs;
    } catch (err) {
      console.warn(`[NaukriFetcher] ScraperAPI scraping failed: ${err.message}. Falling back to sandbox mocks.`);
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
        title: 'Senior Backend Engineer (Delivery Systems)',
        company: 'Swiggy',
        location: 'Bengaluru, India (Hybrid)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 6 * 60 * 60 * 1000), // 6h ago
        job_url: 'https://www.naukri.com/job-listings-swiggy-senior-backend-engineer',
        skills: ['Go', 'Node.js', 'Redis', 'Kafka', 'Microservices'],
        salary: '₹24L - ₹36L',
        employment_type: 'Full-time'
      },
      {
        title: 'Lead React Native Developer',
        company: 'Zomato',
        location: 'Gurugram, India',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 18 * 60 * 60 * 1000), // 18h ago
        job_url: 'https://www.naukri.com/job-listings-zomato-lead-react-native',
        skills: ['React Native', 'TypeScript', 'Redux', 'Android/iOS SDK'],
        salary: '₹30L - ₹45L',
        employment_type: 'Full-time'
      },
      {
        title: 'Software Engineer II (Payments Core)',
        company: 'Razorpay',
        location: 'Bengaluru, India (Remote)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 28 * 60 * 60 * 1000), // 28h ago
        job_url: 'https://www.naukri.com/job-listings-razorpay-swe-ii-payments',
        skills: ['PHP', 'Go', 'MySQL', 'AWS', 'Payments Security'],
        salary: '₹18L - ₹28L',
        employment_type: 'Full-time'
      },
      {
        title: 'Frontend Developer (Mobile Web Innovations)',
        company: 'CRED',
        location: 'Bengaluru, India',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 40 * 60 * 60 * 1000), // 40h ago
        job_url: 'https://www.naukri.com/job-listings-cred-frontend-developer',
        skills: ['React', 'Next.js', 'TailwindCSS', 'CSS Animations', 'Figma'],
        salary: '₹22L - ₹34L',
        employment_type: 'Full-time'
      },
      {
        title: 'DevOps Engineer (Kubernetes & AWS)',
        company: 'Paytm',
        location: 'Noida, India (Hybrid)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 52 * 60 * 60 * 1000), // 52h ago
        job_url: 'https://www.naukri.com/job-listings-paytm-devops-engineer',
        skills: ['Kubernetes', 'Docker', 'Terraform', 'Jenkins', 'AWS'],
        salary: '₹15L - ₹22L',
        employment_type: 'Full-time'
      },
      {
        title: 'Software Developer (Java Ecosystem)',
        company: 'TCS',
        location: 'Pune, India',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 68 * 60 * 60 * 1000), // 68h ago
        job_url: 'https://www.naukri.com/job-listings-tcs-software-developer-java',
        skills: ['Java', 'Spring Boot', 'Oracle SQL', 'REST APIs'],
        salary: '₹6L - ₹10L',
        employment_type: 'Full-time'
      }
    ];
  }
}

module.exports = NaukriFetcher;
