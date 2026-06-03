# TalentStream | Modern Job Aggregator Dashboard (React & Node.js)

TalentStream is a full-stack, production-grade application designed to fetch, aggregate, deduplicate, and manage job listings. It features a modern **React (Vite) Frontend** and a **Node.js (Express) Backend** connected to a **MySQL Database**.

The project supports both **automated background job scraping** (from RemoteOK, Greenhouse, Lever, and Wellfound) and provides a **full CRUD administrative interface** for managing listings manually.

For detailed architecture specs, see the [DOCUMENTATION.md](file:///d:/Job_Fetcher/DOCUMENTATION.md) file. For step-by-step launch and usage instructions, see the [OPERATING_GUIDE.md](file:///d:/Job_Fetcher/OPERATING_GUIDE.md) manual.

---

## 🚀 Key Features

1. **Vibrant Glassmorphic UI**: Translucent dashboards, visual metrics grid, and smooth cascading entry animations.
2. **Scraper Sync Engine**: Concurrently scrapes Greenhouse, Lever, RemoteOK, and Wellfound (AngelList) boards with built-in rate-limit protection and exponential retry logic.
3. **Database Auto-Initialization**: Automatically checks, creates, and initializes the MySQL database schema and indexes at backend startup.
4. **Full CRUD Control**: An interactive admin panel allowing you to manually add, edit, and delete job postings directly from the dashboard.
5. **No-Friction Sandbox Mode**: Defaults to in-memory database storage if no MySQL credentials are provided, enabling immediate evaluation out-of-the-box.

---

## 📁 Directory Structure

```text
Job_Fetcher/
├── backend/            # Node.js Express Backend
│   ├── fetchers/       # Scraping modules (axios, exponential backoff)
│   ├── routes/         # REST API routers (CRUD & diagnostics)
│   ├── services/       # Aggregation & deduplication service
│   ├── database.js     # MySQL pool & DDL auto-initializer
│   └── server.js       # Express app & scheduler entry
│
├── frontend/           # React Client (Vite)
│   ├── src/
│   │   ├── components/ # StatsGrid, JobCard, JobModal UI
│   │   ├── App.jsx     # State machine & fetch triggers
│   │   └── index.css   # Theme styling variables & layout rules
│   └── index.html      # Asset mount & Google Fonts
│
├── schema.sql          # MySQL Schema reference script
├── DOCUMENTATION.md    # Detailed technical specs doc
└── OPERATING_GUIDE.md  # Detailed user operations manual
```

---

## 🛠️ Quick Start (Sandbox Mode)

No database setup is required to run the project in sandbox mode. By default, the application runs using an in-memory database simulation.

### 1. Launch the Backend Server
```bash
cd backend
npm install
npm start
```
The server will start on port `8001` and launch an initial scraping cycle automatically.

### 2. Launch the React Client
```bash
cd frontend
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## ⚙️ Production MySQL Configuration

1. Ensure a MySQL server is running on your machine (default port `3306`).
2. Open the [backend/.env](file:///d:/Job_Fetcher/backend/.env) file.
3. Change `MYSQL_HOST=mock` to your host address and add your connection credentials:
   ```env
   MYSQL_HOST=localhost
   MYSQL_PORT=3306
   MYSQL_USER=your_username
   MYSQL_PASSWORD=your_password
   MYSQL_DATABASE=job_fetcher
   ```
4. Restart the backend server. The database initializer will automatically deploy the schema tables and configure performance indexes.
