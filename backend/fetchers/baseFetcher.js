const axios = require('axios');

class BaseFetcher {
  constructor(platform) {
    this.platform = platform;
    this.headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
    };
  }

  async requestWithRetry(url, method = 'GET', customHeaders = {}, data = null, maxRetries = 3, initialDelay = 2000) {
    let delay = initialDelay;
    const reqHeaders = { ...this.headers, ...customHeaders };

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[Fetcher - ${this.platform}] Sending ${method} request to ${url} (Attempt ${attempt}/${maxRetries})`);
        
        const response = await axios({
          url,
          method,
          headers: reqHeaders,
          data,
          timeout: 15000,
          validateStatus: (status) => true // Don't throw errors for any status, we handle manually
        });

        if (response.status === 429) {
          const retryAfter = response.headers['retry-after'];
          let waitTime = delay;
          if (retryAfter) {
            const parsed = parseFloat(retryAfter);
            if (!isNaN(parsed)) {
              waitTime = parsed * 1000;
            }
          }
          console.warn(`[Fetcher - ${this.platform}] Rate limit (429) on ${url}. Sleeping ${waitTime}ms...`);
          await new Promise(r => setTimeout(r, waitTime));
          delay *= 2;
          continue;
        }

        if (response.status >= 400) {
          throw new Error(`HTTP error ${response.status}: ${response.statusText || ''}`);
        }

        return response;
      } catch (err) {
        console.warn(`[Fetcher - ${this.platform}] Error on attempt ${attempt}: ${err.message}`);
        if (attempt === maxRetries) {
          console.error(`[Fetcher - ${this.platform}] Max retries reached for ${url}.`);
          throw err;
        }
        await new Promise(r => setTimeout(r, delay));
        delay *= 2;
      }
    }
    throw new Error('Request failed after all retries.');
  }

  isWithinLast24Hours(postedTime) {
    if (!(postedTime instanceof Date) || isNaN(postedTime.getTime())) {
      return false;
    }
    const now = new Date();
    const diffMs = now.getTime() - postedTime.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    // Allow clock skew up to 2 hours in future, and 24 hours in past
    return diffHours >= -2 && diffHours <= 24;
  }

  isWithinAgeLimit(postedTime) {
    if (!(postedTime instanceof Date) || isNaN(postedTime.getTime())) {
      return false;
    }
    const now = new Date();
    const diffMs = now.getTime() - postedTime.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    const config = require('../config');
    const maxHours = config.scraperMaxAgeHours || 168; // default to 7 days if not defined

    // Allow clock skew up to 2 hours in future, and maxHours in past
    return diffHours >= -2 && diffHours <= maxHours;
  }
}

module.exports = BaseFetcher;
