const BaseFetcher = require('./baseFetcher');

class ArbeitnowFetcher extends BaseFetcher {
  constructor() {
    super('Arbeitnow');
    this.apiUrl = 'https://www.arbeitnow.com/api/job-board-api';
  }

  async fetchJobs() {
    console.log('[ArbeitnowFetcher] Fetching jobs from Arbeitnow...');
    const normalizedJobs = [];

    try {
      const response = await this.requestWithRetry(this.apiUrl);
      const data = response.data;

      if (!data || !Array.isArray(data.data)) {
        console.error('[ArbeitnowFetcher] Arbeitnow API response does not contain a data list.');
        return [];
      }

      const jobPostings = data.data;
      console.log(`[ArbeitnowFetcher] Retrieved ${jobPostings.length} raw listings from Arbeitnow. Parsing...`);

      for (const item of jobPostings) {
        try {
          const title = item.title;
          const company = item.company_name;
          if (!title || !company) continue;

          const rawTime = item.created_at;
          if (!rawTime) continue;

          // created_at is a Unix timestamp in seconds
          const postedTime = new Date(Number(rawTime) * 1000);
          if (isNaN(postedTime.getTime())) continue;

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Location mapping
          let location = item.location || 'Remote';
          if (item.remote && !location.toLowerCase().includes('remote')) {
            location += ' (Remote)';
          }

          // Employment type mapping
          let employmentType = 'Full-time';
          if (Array.isArray(item.job_types) && item.job_types.length > 0) {
            const jt = item.job_types[0].toLowerCase();
            if (jt.includes('part') || jt.includes('side')) {
              employmentType = 'Part-time';
            } else if (jt.includes('contract') || jt.includes('freelance')) {
              employmentType = 'Contract';
            } else if (jt.includes('intern')) {
              employmentType = 'Internship';
            }
          }

          // Skills derived from tags or title
          let skills = [];
          if (Array.isArray(item.tags)) {
            skills = item.tags.map(t => t.trim()).filter(Boolean);
          }
          if (skills.length === 0) {
            skills = this._deriveSkills(title);
          }

          normalizedJobs.push({
            title: title.trim(),
            company: company.trim(),
            location: location.trim(),
            platform: this.platform,
            posted_time: postedTime,
            job_url: (item.url || '').trim(),
            skills,
            salary: '',
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[ArbeitnowFetcher] Error parsing specific job: ${itemErr.message}`);
        }
      }
      console.log(`[ArbeitnowFetcher] Successfully normalized ${normalizedJobs.length} jobs from Arbeitnow.`);
    } catch (err) {
      console.error(`[ArbeitnowFetcher] Error during fetch: ${err.message}`);
    }

    return normalizedJobs;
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
}

module.exports = ArbeitnowFetcher;
