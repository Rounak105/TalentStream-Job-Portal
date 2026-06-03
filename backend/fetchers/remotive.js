const BaseFetcher = require('./baseFetcher');

class RemotiveFetcher extends BaseFetcher {
  constructor() {
    super('Remotive');
    this.apiUrl = 'https://remotive.com/api/remote-jobs?category=software-dev';
  }

  async fetchJobs() {
    console.log('[RemotiveFetcher] Fetching jobs from Remotive...');
    const normalizedJobs = [];

    try {
      const response = await this.requestWithRetry(this.apiUrl);
      const data = response.data;

      if (!data || !Array.isArray(data.jobs)) {
        console.error('[RemotiveFetcher] Remotive API response does not contain a jobs list.');
        return [];
      }

      const jobPostings = data.jobs;
      console.log(`[RemotiveFetcher] Retrieved ${jobPostings.length} raw listings from Remotive. Parsing...`);

      for (const item of jobPostings) {
        try {
          const title = item.title;
          const company = item.company_name;
          if (!title || !company) continue;

          const rawTime = item.publication_date;
          if (!rawTime) continue;

          const postedTime = new Date(rawTime);
          if (isNaN(postedTime.getTime())) continue;

          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Location mapping
          const location = item.candidate_required_location || 'Remote';

          // Employment type mapping
          let employmentType = 'Full-time';
          if (item.job_type) {
            const jt = item.job_type.toLowerCase();
            if (jt.includes('contract')) {
              employmentType = 'Contract';
            } else if (jt.includes('part')) {
              employmentType = 'Part-time';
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
            salary: item.salary || '',
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[RemotiveFetcher] Error parsing specific job: ${itemErr.message}`);
        }
      }
      console.log(`[RemotiveFetcher] Successfully normalized ${normalizedJobs.length} jobs from Remotive.`);
    } catch (err) {
      console.error(`[RemotiveFetcher] Error during fetch: ${err.message}`);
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

module.exports = RemotiveFetcher;
