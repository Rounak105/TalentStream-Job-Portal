const BaseFetcher = require('./baseFetcher');
const config = require('../config');

class GreenhouseFetcher extends BaseFetcher {
  constructor() {
    super('Greenhouse');
  }

  async fetchJobs() {
    const companies = config.greenhouseCompanies;
    if (!companies || companies.length === 0) {
      console.warn('[GreenhouseFetcher] No Greenhouse companies configured. Skipping Greenhouse fetch.');
      return [];
    }

    console.log(`[GreenhouseFetcher] Fetching jobs from Greenhouse boards for: ${companies}`);

    const tasks = companies.map(company => this._fetchCompanyJobs(company));
    const results = await Promise.allSettled(tasks);

    const allJobs = [];
    results.forEach((res, index) => {
      const company = companies[index];
      if (res.status === 'fulfilled') {
        allJobs.push(...res.value);
      } else {
        console.error(`[GreenhouseFetcher] Error fetching jobs for Greenhouse company '${company}': ${res.reason.message}`);
      }
    });

    console.log(`[GreenhouseFetcher] Successfully normalized a total of ${allJobs.length} jobs from all Greenhouse boards.`);
    return allJobs;
  }

  async _fetchCompanyJobs(company) {
    const url = `https://boards-api.greenhouse.io/v1/boards/${company}/jobs`;
    const normalizedJobs = [];

    try {
      const response = await this.requestWithRetry(url);
      const data = response.data;
      const jobsList = data.jobs || [];

      console.log(`[GreenhouseFetcher] Retrieved ${jobsList.length} raw listings for company '${company}'.`);

      for (const item of jobsList) {
        try {
          const title = item.title;
          const jobUrl = item.absolute_url;

          if (!title || !jobUrl) continue;

          let postedTime;
          if (item.updated_at) {
            postedTime = new Date(item.updated_at);
          } else {
            postedTime = new Date();
          }

          if (isNaN(postedTime.getTime())) {
            postedTime = new Date();
          }

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Location
          let locationStr = 'Remote';
          if (item.location) {
            if (typeof item.location === 'object') {
              locationStr = item.location.name || 'Remote';
            } else if (typeof item.location === 'string') {
              locationStr = item.location;
            }
          }

          // Skills
          const skills = [];
          const departments = item.departments || [];
          if (Array.isArray(departments)) {
            departments.forEach(dept => {
              if (dept.name) skills.push(dept.name);
            });
          }

          // Employment type
          let employmentType = 'Full-time';
          const titleLower = title.toLowerCase();
          if (titleLower.includes('contract') || titleLower.includes('contractor')) {
            employmentType = 'Contract';
          } else if (titleLower.includes('part-time') || titleLower.includes('part time')) {
            employmentType = 'Part-time';
          } else if (titleLower.includes('intern') || titleLower.includes('internship')) {
            employmentType = 'Internship';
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
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[GreenhouseFetcher] Error parsing Greenhouse job for company '${company}': ${itemErr.message}`);
        }
      }
    } catch (err) {
      console.error(`[GreenhouseFetcher] Failed to fetch company '${company}': ${err.message}`);
    }

    return normalizedJobs;
  }
}

module.exports = GreenhouseFetcher;
