const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const { pool } = require('../database');
const RemoteOKFetcher = require('../fetchers/remoteok');
const GreenhouseFetcher = require('../fetchers/greenhouse');
const LeverFetcher = require('../fetchers/lever');
const WellfoundFetcher = require('../fetchers/wellfound');
const LinkedInFetcher = require('../fetchers/linkedin');
const IndeedFetcher = require('../fetchers/indeed');
const NaukriFetcher = require('../fetchers/naukri');
const RemotiveFetcher = require('../fetchers/remotive');
const ArbeitnowFetcher = require('../fetchers/arbeitnow');
const HasjobFetcher = require('../fetchers/hasjob');

// In-memory Mock DB for Sandbox Mode
const mockDb = [];

class JobService {
  constructor() {
    this.fetchers = [
      new RemoteOKFetcher(),
      new GreenhouseFetcher(),
      new LeverFetcher(),
      new WellfoundFetcher(),
      new LinkedInFetcher(),
      new IndeedFetcher(),
      new NaukriFetcher(),
      new RemotiveFetcher(),
      new ArbeitnowFetcher(),
      new HasjobFetcher()
    ];
  }

  async fetchAndStoreAllJobs() {
    const startTime = Date.now();
    console.log('[JobService] Starting background fetching cycle...');

    // Run fetchers concurrently
    const tasks = this.fetchers.map(f => f.fetchJobs());
    const results = await Promise.allSettled(tasks);

    const allFetchedJobs = [];
    results.forEach((res, idx) => {
      const platform = this.fetchers[idx].platform;
      if (res.status === 'fulfilled') {
        console.log(`[JobService] Fetcher '${platform}' yielded ${res.value.length} jobs.`);
        allFetchedJobs.push(...res.value);
      } else {
        console.error(`[JobService] Fetcher '${platform}' failed: ${res.reason.message}`);
      }
    });

    const totalFetched = allFetchedJobs.length;
    console.log(`[JobService] Aggregated ${totalFetched} raw jobs. Deduplicating...`);

    // In-memory deduplication (keep newest by posted_time)
    const dedupedMap = {};
    for (const job of allFetchedJobs) {
      const existing = dedupedMap[job.job_url];
      if (!existing || job.posted_time > existing.posted_time) {
        dedupedMap[job.job_url] = job;
      }
    }

    const dedupedList = Object.values(dedupedMap);
    const duplicatesCount = totalFetched - dedupedList.length;
    console.log(`[JobService] Deduplication complete. Removed ${duplicatesCount} duplicates within batch.`);

    let persistedCount = 0;
    try {
      persistedCount = await this._persistScrapedJobs(dedupedList);
    } catch (err) {
      console.error('[JobService] Critical error during job persistence:', err.message);
    }

    const elapsed = (Date.now() - startTime) / 1000;
    const stats = {
      total_fetched: totalFetched,
      deduplicated_in_batch: dedupedList.length,
      duplicates_ignored: duplicatesCount,
      successfully_persisted: persistedCount,
      duration_seconds: elapsed.toFixed(2),
      timestamp: new Date().toISOString()
    };

    console.log('[JobService] Fetching cycle complete:', stats);
    return stats;
  }

  async _persistScrapedJobs(jobs) {
    if (!jobs || jobs.length === 0) return 0;

    if (config.isSandboxMode) {
      let inserted = 0;
      const nowStr = new Date().toISOString();

      for (const job of jobs) {
        const existingIdx = mockDb.findIndex(item => item.job_url === job.job_url);
        if (existingIdx !== -1) {
          // Update existing
          mockDb[existingIdx] = {
            ...mockDb[existingIdx],
            ...job,
            updated_at: nowStr
          };
        } else {
          // Insert new
          mockDb.push({
            id: uuidv4(),
            ...job,
            created_at: nowStr,
            updated_at: nowStr
          });
          inserted++;
        }
      }
      return jobs.length; // Returns count of processed items
    }

    // Production Mode: MySQL Insert / On Duplicate Key Update
    let persisted = 0;
    const query = `
      INSERT INTO jobs (
        id, title, company, location, platform, posted_time, job_url, skills, salary, employment_type
      ) VALUES ?
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        company = VALUES(company),
        location = VALUES(location),
        platform = VALUES(platform),
        posted_time = VALUES(posted_time),
        skills = VALUES(skills),
        salary = VALUES(salary),
        employment_type = VALUES(employment_type)
    `;

    const formattedValues = jobs.map(job => [
      uuidv4(),
      job.title,
      job.company,
      job.location,
      job.platform,
      new Date(job.posted_time).toISOString().slice(0, 19).replace('T', ' '),
      job.job_url,
      JSON.stringify(job.skills || []),
      job.salary || '',
      job.employment_type || 'Full-time'
    ]);

    const conn = await pool.getConnection();
    try {
      await conn.query(query, [formattedValues]);
      persisted = jobs.length;
    } catch (err) {
      console.error('[JobService] Bulk MySQL persistence error:', err.message);
      // Fallback to individual inserts if batch fails
      for (const job of jobs) {
        try {
          await this.createJob(job);
          persisted++;
        } catch (singleErr) {
          // Continue with others
        }
      }
    } finally {
      conn.release();
    }
    return persisted;
  }

  // --- CRUD: GET JOBS ---
  async getJobs(filters = {}) {
    const { platform, hours, search } = filters;

    if (config.isSandboxMode) {
      let results = [...mockDb];

      if (platform) {
        results = results.filter(j => j.platform.toLowerCase() === platform.toLowerCase());
      }

      if (hours) {
        const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
        results = results.filter(j => new Date(j.posted_time) >= cutoff);
      }

      if (search) {
        const term = search.toLowerCase();
        results = results.filter(j => 
          j.title.toLowerCase().includes(term) ||
          j.company.toLowerCase().includes(term) ||
          (j.skills && j.skills.some(s => s.toLowerCase().includes(term)))
        );
      }

      // Sort descending
      results.sort((a, b) => new Date(b.posted_time) - new Date(a.posted_time));
      return results;
    }

    // Production: MySQL
    let sql = 'SELECT id, title, company, location, platform, posted_time, job_url, skills, salary, employment_type, created_at, updated_at FROM jobs';
    const whereClauses = [];
    const params = [];

    if (platform) {
      whereClauses.push('platform LIKE ?');
      params.push(platform);
    }

    if (hours) {
      const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
      const cutoffStr = cutoff.toISOString().slice(0, 19).replace('T', ' ');
      whereClauses.push('posted_time >= ?');
      params.push(cutoffStr);
    }

    if (search) {
      whereClauses.push('(title LIKE ? OR company LIKE ? OR skills LIKE ?)');
      const match = `%${search}%`;
      params.push(match, match, match);
    }

    if (whereClauses.length > 0) {
      sql += ' WHERE ' + whereClauses.join(' AND ');
    }

    sql += ' ORDER BY posted_time DESC';

    const [rows] = await pool.query(sql, params);
    
    return rows.map(row => ({
      ...row,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills,
      posted_time: row.posted_time instanceof Date ? row.posted_time.toISOString() : row.posted_time,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
      updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at
    }));
  }

  // --- CRUD: GET JOB BY ID ---
  async getJobById(id) {
    if (config.isSandboxMode) {
      return mockDb.find(j => j.id === id) || null;
    }

    const sql = 'SELECT * FROM jobs WHERE id = ?';
    const [rows] = await pool.query(sql, [id]);
    if (rows.length === 0) return null;

    const row = rows[0];
    return {
      ...row,
      skills: typeof row.skills === 'string' ? JSON.parse(row.skills) : row.skills,
      posted_time: row.posted_time instanceof Date ? row.posted_time.toISOString() : row.posted_time,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
      updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at
    };
  }

  // --- CRUD: CREATE JOB ---
  async createJob(data) {
    const nowStr = new Date().toISOString();
    const id = data.id || uuidv4();
    const newJob = {
      id,
      title: data.title || '',
      company: data.company || '',
      location: data.location || 'Remote',
      platform: data.platform || 'Manual',
      posted_time: data.posted_time ? new Date(data.posted_time) : new Date(),
      job_url: data.job_url || `https://manual-job-${id}`,
      skills: Array.isArray(data.skills) ? data.skills : [],
      salary: data.salary || '',
      employment_type: data.employment_type || 'Full-time',
      created_at: nowStr,
      updated_at: nowStr
    };

    if (config.isSandboxMode) {
      mockDb.push(newJob);
      return newJob;
    }

    const sql = `
      INSERT INTO jobs (id, title, company, location, platform, posted_time, job_url, skills, salary, employment_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const formattedTime = new Date(newJob.posted_time).toISOString().slice(0, 19).replace('T', ' ');
    await pool.query(sql, [
      newJob.id,
      newJob.title,
      newJob.company,
      newJob.location,
      newJob.platform,
      formattedTime,
      newJob.job_url,
      JSON.stringify(newJob.skills),
      newJob.salary,
      newJob.employment_type
    ]);

    return {
      ...newJob,
      posted_time: newJob.posted_time.toISOString()
    };
  }

  // --- CRUD: UPDATE JOB ---
  async updateJob(id, data) {
    const nowStr = new Date().toISOString();

    if (config.isSandboxMode) {
      const idx = mockDb.findIndex(j => j.id === id);
      if (idx === -1) return null;

      mockDb[idx] = {
        ...mockDb[idx],
        title: data.title !== undefined ? data.title : mockDb[idx].title,
        company: data.company !== undefined ? data.company : mockDb[idx].company,
        location: data.location !== undefined ? data.location : mockDb[idx].location,
        platform: data.platform !== undefined ? data.platform : mockDb[idx].platform,
        posted_time: data.posted_time !== undefined ? new Date(data.posted_time) : mockDb[idx].posted_time,
        job_url: data.job_url !== undefined ? data.job_url : mockDb[idx].job_url,
        skills: data.skills !== undefined ? data.skills : mockDb[idx].skills,
        salary: data.salary !== undefined ? data.salary : mockDb[idx].salary,
        employment_type: data.employment_type !== undefined ? data.employment_type : mockDb[idx].employment_type,
        updated_at: nowStr
      };
      return mockDb[idx];
    }

    const existing = await this.getJobById(id);
    if (!existing) return null;

    const fieldsToUpdate = [];
    const params = [];

    const allowed = ['title', 'company', 'location', 'platform', 'posted_time', 'job_url', 'skills', 'salary', 'employment_type'];
    allowed.forEach(field => {
      if (data[field] !== undefined) {
        fieldsToUpdate.push(`\`${field}\` = ?`);
        if (field === 'skills') {
          params.push(JSON.stringify(data.skills));
        } else if (field === 'posted_time') {
          const t = new Date(data.posted_time).toISOString().slice(0, 19).replace('T', ' ');
          params.push(t);
        } else {
          params.push(data[field]);
        }
      }
    });

    if (fieldsToUpdate.length === 0) return existing;

    params.push(id);
    const sql = `UPDATE jobs SET ${fieldsToUpdate.join(', ')} WHERE id = ?`;
    await pool.query(sql, params);

    return this.getJobById(id);
  }

  // --- CRUD: DELETE JOB ---
  async deleteJob(id) {
    if (config.isSandboxMode) {
      const idx = mockDb.findIndex(j => j.id === id);
      if (idx === -1) return false;
      mockDb.splice(idx, 1);
      return true;
    }

    const sql = 'DELETE FROM jobs WHERE id = ?';
    const [res] = await pool.query(sql, [id]);
    return res.affectedRows > 0;
  }

  getMockCount() {
    return mockDb.length;
  }
}

module.exports = JobService;
