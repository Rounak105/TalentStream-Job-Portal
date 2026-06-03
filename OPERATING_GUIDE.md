# TalentStream | User Operations Guide

This guide walks you through configuring, running, and managing the TalentStream Job Aggregator application.

---

## 1. Environment Configurations

TalentStream operates in two distinct database modes depending on the settings specified in [backend/.env](file:///d:/Job_Fetcher/backend/.env):

### Option A: Sandbox Mode (Default - Zero Database Setup)
To evaluate the application instantly using an in-memory database simulation, configure your `.env` as follows:
```env
PORT=8001
MYSQL_HOST=mock
```
*Note: Any jobs scraped or manually added/edited in Sandbox mode are stored in the server's RAM and will reset when the backend process is restarted.*

### Option B: Production Mode (MySQL Backend)
To persist listings permanently, connect to a running MySQL instance (default port `3306`) and update `.env` with your credentials:
```env
PORT=8001
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=your_mysql_username
MYSQL_PASSWORD=your_mysql_password
MYSQL_DATABASE=job_fetcher
```
*Note: The backend auto-initializes upon launch—you do not need to create the table structure manually.*

---

## 2. Launching the Services

You must launch both the backend Express server and the frontend React server concurrently:

### Step 1: Start the Backend (Express API)
1. Open a terminal and navigate to the `backend` folder:
   ```bash
   cd backend
   ```
2. Install dependencies (if not done yet):
   ```bash
   npm install
   ```
3. Boot the server:
   ```bash
   npm start
   ```
   *The console should print database validation logs and initialize the first scraping tick (which takes ~10 seconds to scrape live jobs).*

### Step 2: Start the Frontend (React Client)
1. Open a second terminal window and navigate to the `frontend` folder:
   ```bash
   cd frontend
   ```
2. Install dependencies (if not done yet):
   ```bash
   npm install
   ```
3. Launch the Vite development server:
   ```bash
   npm run dev
   ```
4. Click or navigate to [http://localhost:5173](http://localhost:5173) in your browser.

---

## 3. Dashboard Interface & Operations

Once the dashboard loads, you can perform several core actions:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ TalentStream Logo                                             Engine Active │
├─────────────────────────────────────────────────────────────────────────────┤
│  [Active Listings]    [DB Adapter]        [Uptime]        [Top Scraper Source] │
│        262           Healthy(Sandbox)     0h 2m 14s         Greenhouse (153)   │
├─────────────────────────────────────────────────────────────────────────────┤
│  [🔍 Search input...]                      [+ Add Job Listing]  [Sync Now]  │
│                                                                             │
│  Platform: [All] [Greenhouse] [Lever] [Wellfound] [RemoteOK] [LinkedIn]     │
│            [Indeed] [Naukri] [Manual]                                       │
│  Age: [Last 24 Hours  ▼]                                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌────────────────────────┐  ┌────────────────────────┐  ┌────────────────┐ │
│  │ OpenAI card            │  │ Supabase card          │  │ manual card... │ │
│  │ [Apply]   [Edit] [Del] │  │ [Apply]   [Edit] [Del] │  │ [Apply]...     │ │
│  └────────────────────────┘  └────────────────────────┘  └────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1. View & Filter Postings (Read)
- **Search Bar**: Type any text to instantly filter jobs by title, company, or tech stack skills on the fly.
- **Platform Pills**: Click on a source pill (e.g. `LinkedIn`, `Indeed`, `Naukri`, `Lever`, `Greenhouse`, `Manual`) to display only jobs sourced from that platform.
- **Age Filter Dropdown**: Choose to display postings from the `Last 12 Hours`, `Last 24 Hours`, `Last 3 Days`, or `All Postings`.

### 2. Manual Scraping (Sync)
- Click the purple **`Sync Now`** button.
- The button will display a spinning animation, and a notification badge will report `"Concurrently fetching resources..."`.
- The system scrapes active Greenhouse, Lever, RemoteOK, Wellfound, LinkedIn, Indeed, and Naukri feeds. Once complete, a toast notification will report the count of newly persisted jobs, and the dashboard metrics cards will update.

---

## 4. Administrative CRUD Actions

TalentStream allows manual creation and editing of job postings:

### A. Add a Job Listing (Create)
1. Click the **`+ Add Job Listing`** button in the control bar.
2. Fill out the fields in the glassmorphic modal popup:
   - **Job Title** (Required): e.g. `Senior React Engineer`
   - **Company Name** (Required): e.g. `Acme Corp`
   - **Location**: e.g. `Remote (US)` or `New York, NY`
   - **Employment Type**: Select from Full-time, Part-time, Contract, or Internship.
   - **Salary Range**: e.g. `$110,000 - $140,000`
   - **Required Skills**: Add comma-separated tags (e.g. `React, Javascript, CSS`).
   - **Job Posting URL**: Webpage link for candidates.
3. Click **Publish Listing**. A success notification will confirm the operation, and the new manual card will slide into the dashboard.

### B. Edit a Job Listing (Update)
1. Find the target card in the grid.
2. Click the yellow **pencil icon** in the bottom right of the card.
3. The modal form will populate with the job's current values.
4. Modify the required fields and click **Save Changes**. The details update instantly on screen.

### C. Delete a Job Listing (Delete)
1. Find the target card in the grid.
2. Click the red **trash bin icon** in the bottom right of the card.
3. Confirm the deletion prompt in your browser. The card will dissolve and delete from the database.

---

## 5. Troubleshooting Guide

### Issue 1: "Sync Failed: Failed to Fetch"
- **Cause**: The backend server is not running, or there is an active process blocking port `8001`.
- **Solution**: Open your task manager/terminal and stop any other node or python server processes. Ensure the backend terminal shows:
  `Job Fetcher Node.js Server listening on port 8001`.

### Issue 2: MySQL Connection Denied or Unknown Database
- **Cause**: MySQL connection details in `backend/.env` are incorrect, or the user lacks privilege.
- **Solution**: Verify database credentials (user, password, port). If you do not have MySQL installed, set `MYSQL_HOST=mock` to default back to Sandbox Mode.
