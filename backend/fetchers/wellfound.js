const BaseFetcher = require('./baseFetcher');
const config = require('../config');

class WellfoundFetcher extends BaseFetcher {
  constructor() {
    super('Wellfound');
    this.graphqlUrl = 'https://api.wellfound.com/graphql';
  }

  async fetchJobs() {
    if (!config.wellfoundApiKey) {
      console.log('[WellfoundFetcher] No WELLFOUND_API_KEY provided. Launching High-Fidelity Sandbox Mock Fetcher...');
      return this._generateSandboxJobs();
    }

    console.log('[WellfoundFetcher] Fetching jobs from Wellfound GraphQL API...');
    const normalizedJobs = [];

    const query = `
      query JobSearchResults($input: JobSearchResultsInput!) {
        jobSearchResults(input: $input) {
          jobs {
            id
            title
            slug
            postedAt
            jobType
            salaryMin
            salaryMax
            locationNames
            skills {
              name
            }
            startup {
              name
              slug
            }
          }
        }
      }
    `;

    const variables = {
      input: {
        limit: 20,
        orderBy: 'POSTED_AT_DESC'
      }
    };

    const headers = {
      'Authorization': `Bearer ${config.wellfoundApiKey}`,
      'Content-Type': 'application/json'
    };

    try {
      const response = await this.requestWithRetry(
        this.graphqlUrl,
        'POST',
        headers,
        { query, variables }
      );

      const resData = response.data;
      if (resData.errors) {
        console.error('[WellfoundFetcher] GraphQL Errors returned:', resData.errors);
        return [];
      }

      const jobsData = resData.data?.jobSearchResults?.jobs || [];
      console.log(`[WellfoundFetcher] Retrieved ${jobsData.length} postings from Wellfound GraphQL. Normalizing...`);

      for (const item of jobsData) {
        try {
          const title = item.title;
          const startup = item.startup || {};
          const company = startup.name;

          if (!title || !company) continue;
          if (!item.postedAt) continue;

          const postedTime = new Date(item.postedAt);
          if (isNaN(postedTime.getTime())) continue;

          if (!this.isWithinAgeLimit(postedTime)) continue;

          const locationStr = item.locationNames?.[0] || 'Remote';
          const skills = (item.skills || []).map(s => s.name).filter(Boolean);

          // Salary Min/Max
          let salaryStr = '';
          if (item.salaryMin && item.salaryMax) {
            salaryStr = `$${Number(item.salaryMin).toLocaleString()} - $${Number(item.salaryMax).toLocaleString()}`;
          } else if (item.salaryMin) {
            salaryStr = `$${Number(item.salaryMin).toLocaleString()}+`;
          }

          // Employment type
          let employmentType = 'Full-time';
          const jobType = (item.jobType || '').toLowerCase();
          if (jobType.includes('contract')) {
            employmentType = 'Contract';
          } else if (jobType.includes('part_time')) {
            employmentType = 'Part-time';
          } else if (jobType.includes('intern')) {
            employmentType = 'Internship';
          }

          // URL
          const slug = item.slug;
          const startupSlug = startup.slug;
          const jobUrl = slug && startupSlug 
            ? `https://wellfound.com/jobs/${startupSlug}-${slug}`
            : `https://wellfound.com/jobs/${item.id}`;

          normalizedJobs.push({
            title: title.trim(),
            company: company.trim(),
            location: locationStr.trim(),
            platform: this.platform,
            posted_time: postedTime,
            job_url: jobUrl,
            skills,
            salary: salaryStr,
            employment_type: employmentType
          });
        } catch (itemErr) {
          console.warn(`[WellfoundFetcher] Error parsing Wellfound job: ${itemErr.message}`);
        }
      }
    } catch (err) {
      console.error(`[WellfoundFetcher] Error during Wellfound fetch: ${err.message}`);
    }

    return normalizedJobs;
  }

  _generateSandboxJobs() {
    const now = new Date();
    const mockData = [
      {
        title: 'Senior AI Engineer (LLM Infrastructure)',
        company: 'OpenAI',
        location: 'San Francisco, CA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 2.25 * 60 * 60 * 1000), // 2h 15m ago
        job_url: 'https://wellfound.com/jobs/openai-senior-ai-engineer-llm-infra',
        skills: ['Python', 'PyTorch', 'LLMs', 'Kubernetes', 'Distributed Systems'],
        salary: '$180,000 - $260,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Lead Full-Stack Developer',
        company: 'Supabase',
        location: 'Remote (US/Canada)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 5.66 * 60 * 60 * 1000), // 5h 40m ago
        job_url: 'https://wellfound.com/jobs/supabase-lead-full-stack-dev',
        skills: ['PostgreSQL', 'Node.js', 'TypeScript', 'React', 'API Design'],
        salary: '$140,000 - $185,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Machine Learning Research Scientist',
        company: 'Anthropic',
        location: 'San Francisco, CA',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 8.16 * 60 * 60 * 1000), // 8h 10m ago
        job_url: 'https://wellfound.com/jobs/anthropic-ml-research-scientist',
        skills: ['Python', 'Jax', 'Deep Learning', 'NLP', 'Reinforcement Learning'],
        salary: '$200,000 - $290,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Backend Software Engineer (FastAPI)',
        company: 'Retool',
        location: 'New York, NY',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 11.83 * 60 * 60 * 1000), // 11h 50m ago
        job_url: 'https://wellfound.com/jobs/retool-backend-engineer-fastapi',
        skills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker', 'Redis'],
        salary: '$135,000 - $170,000',
        employment_type: 'Full-time'
      },
      {
        title: 'Senior Solutions Engineer',
        company: 'Vercel',
        location: 'Remote (Global)',
        platform: this.platform,
        posted_time: new Date(now.getTime() - 22.5 * 60 * 60 * 1000), // 22h 30m ago
        job_url: 'https://wellfound.com/jobs/vercel-senior-solutions-engineer',
        skills: ['Next.js', 'TypeScript', 'Serverless', 'Edge Computing'],
        salary: '$120,000 - $160,000',
        employment_type: 'Full-time'
      }
    ];

    console.log(`[WellfoundFetcher] Sandbox: Generated ${mockData.length} high-fidelity Wellfound jobs.`);
    return mockData;
  }
}

module.exports = WellfoundFetcher;
