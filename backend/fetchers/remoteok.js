const BaseFetcher = require('./baseFetcher');

class RemoteOKFetcher extends BaseFetcher {
  constructor() {
    super('RemoteOK');
    this.apiUrl = 'https://remoteok.com/api';
  }

  async fetchJobs() {
    console.log('[RemoteOKFetcher] Fetching jobs from RemoteOK...');
    const normalizedJobs = [];

    try {
      const response = await this.requestWithRetry(this.apiUrl);
      const data = response.data;

      if (!Array.isArray(data)) {
        console.error('[RemoteOKFetcher] RemoteOK API response is not a list.');
        return [];
      }

      const jobPostings = data.length > 1 && data[0] && 'legal' in data[0] ? data.slice(1) : data;
      console.log(`[RemoteOKFetcher] Retrieved ${jobPostings.length} raw listings from RemoteOK. Parsing...`);

      for (const item of jobPostings) {
        try {
          if (!item.position || !item.company) continue;

          const rawTime = item.date || item.epoch;
          if (!rawTime) continue;

          let postedTime;
          if (typeof rawTime === 'number' || !isNaN(rawTime)) {
            // epoch is in seconds usually
            // but let's check if it's milliseconds
            const num = Number(rawTime);
            if (num > 1e11) {
              postedTime = new Date(num);
            } else {
              postedTime = new Date(num * 1000);
            }
          } else {
            postedTime = new Date(rawTime);
          }

          if (isNaN(postedTime.getTime())) continue;

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Salary details
          let salaryStr = '';
          const min = item.salary_min;
          const max = item.salary_max;
          if (min !== undefined && min !== null && max !== undefined && max !== null) {
            salaryStr = `$${Number(min).toLocaleString()} - $${Number(max).toLocaleString()}`;
          } else if (min !== undefined && min !== null) {
            salaryStr = `$${Number(min).toLocaleString()}+`;
          } else if (max !== undefined && max !== null) {
            salaryStr = `Up to $${Number(max).toLocaleString()}`;
          } else if (typeof item.salary === 'string') {
            salaryStr = item.salary;
          }

          // Employment type
          const tags = Array.isArray(item.tags) ? item.tags.map(t => t.toLowerCase()) : [];
          let employmentType = 'Full-time';
          if (tags.includes('contract') || tags.includes('contractor')) {
            employmentType = 'Contract';
          } else if (tags.includes('part time') || tags.includes('part-time')) {
            employmentType = 'Part-time';
          } else if (tags.includes('internship') || tags.includes('intern')) {
            employmentType = 'Internship';
          }

          normalizedJobs.push({
            title: item.position.trim(),
            company: item.company.trim(),
            location: (item.location || 'Remote').trim() || 'Remote',
            platform: this.platform,
            posted_time: postedTime,
            job_url: (item.url || '').trim(),
            skills: Array.isArray(item.tags) ? item.tags.filter(Boolean) : [],
            salary: salaryStr,
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[RemoteOKFetcher] Error parsing specific job: ${itemErr.message}`);
        }
      }
      console.log(`[RemoteOKFetcher] Successfully normalized ${normalizedJobs.length} jobs from RemoteOK.`);
    } catch (err) {
      console.error(`[RemoteOKFetcher] Error during fetch: ${err.message}`);
    }

    return normalizedJobs;
  }
}

module.exports = RemoteOKFetcher;
