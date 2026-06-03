const BaseFetcher = require('./baseFetcher');
const config = require('../config');

class LeverFetcher extends BaseFetcher {
  constructor() {
    super('Lever');
  }

  async fetchJobs() {
    const companies = config.leverCompanies;
    if (!companies || companies.length === 0) {
      console.warn('[LeverFetcher] No Lever companies configured. Skipping Lever fetch.');
      return [];
    }

    console.log(`[LeverFetcher] Fetching jobs from Lever boards for: ${companies}`);

    const tasks = companies.map(company => this._fetchCompanyJobs(company));
    const results = await Promise.allSettled(tasks);

    const allJobs = [];
    results.forEach((res, index) => {
      const company = companies[index];
      if (res.status === 'fulfilled') {
        allJobs.push(...res.value);
      } else {
        console.error(`[LeverFetcher] Error fetching jobs for Lever company '${company}': ${res.reason.message}`);
      }
    });

    console.log(`[LeverFetcher] Successfully normalized a total of ${allJobs.length} jobs from all Lever boards.`);
    return allJobs;
  }

  async _fetchCompanyJobs(company) {
    const url = `https://api.lever.co/v0/postings/${company}`;
    const normalizedJobs = [];

    try {
      const response = await this.requestWithRetry(url);
      const data = response.data;

      if (!Array.isArray(data)) {
        console.error(`[LeverFetcher] Lever postings API response for '${company}' is not a list.`);
        return [];
      }

      console.log(`[LeverFetcher] Retrieved ${data.length} raw listings for company '${company}'.`);

      for (const item of data) {
        try {
          const title = item.text;
          const jobUrl = item.hostedUrl;

          if (!title || !jobUrl) continue;

          let postedTime;
          if (item.createdAt) {
            postedTime = new Date(Number(item.createdAt));
          } else {
            postedTime = new Date();
          }

          if (isNaN(postedTime.getTime())) {
            postedTime = new Date();
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Categories
          const categories = item.categories || {};
          const locationStr = categories.location || 'Remote';
          const commitmentStr = categories.commitment || 'Full-time';

          // Skills
          const skills = [];
          if (categories.team) skills.push(categories.team);
          if (categories.department && categories.department !== categories.team) {
            skills.push(categories.department);
          }

          normalizedJobs.push({
            title: title.trim(),
            company: company.charAt(0).toUpperCase() + company.slice(1),
            location: locationStr.trim(),
            platform: this.platform,
            posted_time: postedTime,
            job_url: jobUrl.trim(),
            skills: skills.filter(Boolean),
            salary: '',
            employment_type: commitmentStr.trim()
          });
        } catch (itemErr) {
          console.warn(`[LeverFetcher] Error parsing Lever job for company '${company}': ${itemErr.message}`);
        }
      }
    } catch (err) {
      console.error(`[LeverFetcher] Failed to fetch company '${company}': ${err.message}`);
    }

    return normalizedJobs;
  }
}

module.exports = LeverFetcher;
