const BaseFetcher = require('./baseFetcher');

class HasjobFetcher extends BaseFetcher {
  constructor() {
    super('Hasjob');
    this.apiUrl = 'https://hasjob.co/feed';
  }

  async fetchJobs() {
    console.log('[HasjobFetcher] Fetching jobs from Hasjob India...');
    const normalizedJobs = [];

    try {
      const response = await this.requestWithRetry(this.apiUrl);
      const xml = response.data;

      if (!xml || typeof xml !== 'string') {
        console.error('[HasjobFetcher] Hasjob API response is not valid XML.');
        return [];
      }

      const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
      const entries = xml.match(entryRegex) || [];
      console.log(`[HasjobFetcher] Retrieved ${entries.length} raw entries from Hasjob feed. Parsing...`);

      for (const entry of entries) {
        try {
          const titleMatch = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/);
          const urlMatch = entry.match(/<link[^>]*href="([^"]+)"/);

          if (!titleMatch || !urlMatch) continue;

          const title = this._cleanText(titleMatch[1]);
          const jobUrl = urlMatch[1].trim();

          const locationMatch = entry.match(/<location[^>]*>([\s\S]*?)<\/location>/);
          const location = locationMatch ? this._cleanText(locationMatch[1]) : 'India';

          const dateMatch = entry.match(/<updated[^>]*>([\s\S]*?)<\/updated>/) || entry.match(/<published[^>]*>([\s\S]*?)<\/published>/);
          const postedTime = dateMatch ? new Date(dateMatch[1].trim()) : new Date();

          if (isNaN(postedTime.getTime())) continue;
          if (!this.isWithinAgeLimit(postedTime)) continue;

          // Parse company name from HTML-encoded content block
          let company = 'Unknown Company';
          const contentMatch = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/);
          if (contentMatch) {
            const content = contentMatch[1]
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&amp;/g, '&')
              .replace(/&quot;/g, '"');
            
            const companyMatch = content.match(/<strong[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>\s*<\/strong>/) || 
                                 content.match(/<strong[^>]*>([\s\S]*?)<\/strong>/);
            if (companyMatch) {
              company = this._cleanText(companyMatch[1]);
            }
          }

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
        } catch (entryErr) {
          console.warn(`[HasjobFetcher] Error parsing entry: ${entryErr.message}`);
        }
      }
      console.log(`[HasjobFetcher] Successfully normalized ${normalizedJobs.length} jobs from Hasjob.`);
    } catch (err) {
      console.error(`[HasjobFetcher] Error during fetch: ${err.message}`);
    }

    return normalizedJobs;
  }

  _cleanText(str) {
    if (!str) return '';
    return str.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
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

module.exports = HasjobFetcher;
