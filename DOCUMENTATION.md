# TalentStream | Technical Implementation Documentation

TalentStream is a production-grade, highly scalable, and modern full-stack web application designed to fetch, aggregate, deduplicate, and manage job listings. It is built with a **React (Vite) Frontend** and a **Node.js (Express) Backend** connected to a **MySQL Database**. 

The application supports **automated background job scraping** from multiple job platforms (RemoteOK, Greenhouse, Lever, Wellfound, LinkedIn, Indeed, and Naukri) and provides a **full CRUD administrative interface** for manual job listing management.

---

## 1. System Architecture

The project is structured as a decoupled client-server architecture:

```mermaid
graph TD
    subgraph Frontend [React Client - Port 5173]
        App[App.jsx State Engine] --> StatsGrid[StatsGrid.jsx]
        App --> JobCard[JobCard.jsx]
        App --> JobModal[JobModal.jsx Form]
        App --> Styles[index.css Glassmorphism]
    end

    subgraph Backend [Node.js Express Server - Port 8001]
        Server[server.js Entry] --> Router[jobRoutes.js]
        Server --> Scheduler[setInterval Cron Loop]
        Router --> Service[jobService.js]
        Scheduler --> Service
        
        subgraph Scraping Engine
            Service --> Fetchers[BaseFetcher Client]
            Fetchers --> RemoteOK[remoteok.js]
            Fetchers --> Greenhouse[greenhouse.js]
            Fetchers --> Lever[lever.js]
            Fetchers --> Wellfound[wellfound.js]
            Fetchers --> LinkedIn[linkedin.js]
            Fetchers --> Indeed[indeed.js]
            Fetchers --> Naukri[naukri.js]
        end
    end

    subgraph Storage [Database]
        Service --> DBPool[database.js Pool]
        DBPool --> MySQL[(MySQL Table: jobs)]
        Service --> MockDB[(Sandbox In-Memory Array)]
    end

    App -- HTTP Requests --> Router
```

---

## 2. Database Schema (MySQL)

The database schema is defined in [schema.sql](file:///d:/Job_Fetcher/schema.sql). It is automatically validated and created by the Node.js backend startup sequence (`initDb()` helper) if running in production mode.

### Schema Table: `jobs`
| Column Name | Data Type | Modifiers | Description |
|---|---|---|---|
| `id` | `VARCHAR(36)` | `PRIMARY KEY` | UUIDv4 identifier generated in Node.js or Sandbox. |
| `title` | `VARCHAR(255)` | `NOT NULL` | The job listing title (e.g. "Senior React Developer"). |
| `company` | `VARCHAR(255)` | `NOT NULL` | Hiring company name. |
| `location` | `VARCHAR(255)` | `NOT NULL` | Job location (e.g., "Remote", "New York, NY"). |
| `platform` | `VARCHAR(50)` | `NOT NULL` | Scraping source (`RemoteOK`, `Greenhouse`, etc.) or `Manual`. |
| `posted_time` | `DATETIME` | `NOT NULL` | Posting timestamp (stored in UTC). |
| `job_url` | `VARCHAR(512)` | `NOT NULL UNIQUE` | Unique URL to prevent duplicates. |
| `skills` | `JSON` | `NOT NULL` | JSON array containing tech skills / keyword tags. |
| `salary` | `VARCHAR(100)` | `DEFAULT ''` | Salary text range if available. |
| `employment_type`| `VARCHAR(100)` | `DEFAULT 'Full-time'` | Classification (e.g. "Full-time", "Contract"). |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` | Auditing record creation timestamp. |
| `updated_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Self-updating modification timestamp. |

---

## 3. Backend Endpoints (Express REST APIs)

The Node.js backend exposes standard REST routes for client integration on port `8001`:

### 1. Health Diagnostics
- **Endpoint**: `GET /health`
- **Description**: Verifies server uptime, database pool status (Healthy/Degraded), environment mode, and scheduler metadata.
- **Response Format**:
  ```json
  {
    "status": "healthy",
    "timestamp": "2026-05-29T05:27:15.315Z",
    "uptime": { "seconds": 15.3, "formatted": "0h 0m 15s" },
    "database": { "status": "healthy", "details": "Sandbox In-Memory Database (Store Count: 36)" },
    "scheduler": { "status": "idle", "last_run": "2026-05-29T05:26:48.230Z", "next_run": "2026-05-29T06:26:48.230Z" },
    "environment": { "sandbox_mode": true, "greenhouse_monitored_companies": ["stripe", "figma"] }
  }
  ```

### 2. Retrieve Listings (Read)
- **Endpoint**: `GET /jobs`
- **Description**: Fetches normalized job entries sorted by `posted_time` descending.
- **Query Parameters**:
  - `platform` (string, optional) - Filters by platform (e.g. `?platform=greenhouse`)
  - `hours` (integer, optional) - Filters listings posted within the last N hours (e.g. `?hours=24`)
  - `search` (string, optional) - Text query matched against title, company, or skills (e.g. `?search=react`)

### 3. Create Listing (Create)
- **Endpoint**: `POST /jobs`
- **Payload**:
  ```json
  {
    "title": "Staff Backend Engineer",
    "company": "Stripe",
    "location": "Remote (US)",
    "skills": ["Node.js", "Express", "MySQL", "AWS"],
    "salary": "$150,000 - $190,000",
    "employment_type": "Full-time",
    "job_url": "https://stripe.com/careers/staff-backend-eng"
  }
  ```
- **Response**: Returns the created job entry including `id`, `created_at`, `updated_at`.

### 4. Update Listing (Update)
- **Endpoint**: `PUT /jobs/:id`
- **Payload**: Accepts any of the fields in the creation payload to update selectively.
- **Response**: Returns the fully updated job object.

### 5. Delete Listing (Delete)
- **Endpoint**: `DELETE /jobs/:id`
- **Response**: `{"status": "deleted", "message": "Job posting successfully removed."}`

### 6. Dispatch Manual Scrape
- **Endpoint**: `POST /jobs/fetch`
- **Description**: Dispatches the background job scraping cycle immediately. Returns status code `202 Accepted` immediately so the HTTP connection does not block.

---

## 4. Scraping & Aggregation Engine

The backend features a robust background aggregation mechanism that runs periodically:

1. **Scheduling**: Implemented via Express `setInterval` loops configured dynamically from `FETCH_INTERVAL_HOURS` in `.env` (default is hourly). Exposes tracking details (last run, next scheduled run, error statistics) inside the health diagnostics API.
2. **Deduplication**: 
   - **Batch Level**: Concurrently fetches jobs from all fetchers. Groups them by `job_url` in-memory and keeps only the newest listing (deduplicating duplicates inside the incoming batch).
   - **Database Level**: Maps jobs to MySQL using bulk queries (`INSERT ... ON DUPLICATE KEY UPDATE`). A unique index on `job_url` guarantees that collisions overwrite outdated listings rather than throwing key constraint violations.
3. **Resiliency**: The `BaseFetcher` class implements:
   - **Rate Limit Sleep**: Automatically sleeps for the duration requested by target hosts if an HTTP `429 Too Many Requests` is returned (via reading `Retry-After` headers).
   - **Exponential Backoff**: Tries failed requests up to 3 times, doubling the delay (`2s`, `4s`, `8s`) before reporting failure.
   - **Masquerading Headers**: Mimics real browser User-Agent traffic to prevent scrap blockers.

---

## 5. React Frontend (Vite)

The client interface is built with React 19 and custom Glassmorphic CSS:

- **State Engine ([App.jsx](file:///d:/Job_Fetcher/frontend/src/App.jsx))**: Central coordinator handling listings query filters, diagnostics loops, manual scrape dispatches, and CRUD form modal toggles.
- **UI Components**:
  - `StatsGrid.jsx`: Renders active count statistics, database state indicators, and server uptime.
  - `JobCard.jsx`: Displays details (platform color-coded badge, time elapsed, skills, salary) alongside Edit/Delete trigger buttons.
  - `JobModal.jsx`: Form popup representing form actions to manually insert or update job listings with validation.
- **Design Principles**:
  - **Glassmorphism**: Translucent panels (`rgba(17, 24, 39, 0.6)`) with backdrop filters (`blur(16px)`), thin borders, and dark backgrounds to look extremely premium.
  - **Micro-animations**: Subtle button scaling, transition bounces on hover cards, and slide-in toast HUD alerts.

---

## 6. Project Setup & Execution

### Prerequisites
- **Node.js**: Version `18.x` or higher.
- **MySQL**: (Optional, defaults to Sandbox mode which stores data in-memory).

### A. Sandbox Mode (Zero Setup)
1. Navigate to the backend directory, install packages, and start Express:
   ```bash
   cd backend
   npm install
   npm start
   ```
2. Navigate to the frontend directory, install packages, and start Vite:
   ```bash
   cd ../frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173` in your browser.

### B. Production Mode (MySQL Connection)
1. Verify a local or cloud MySQL instance is running on port 3306.
2. Open `backend/.env` and replace `MYSQL_HOST=mock` with your database credentials:
   ```env
   MYSQL_HOST=localhost
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=your_secure_password
   MYSQL_DATABASE=job_fetcher
   ```
3. Restart the backend server. The database helper will automatically check, create the database, compile the table schema, and deploy the required indexes.
