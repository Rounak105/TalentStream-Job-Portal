const mysql = require('mysql2/promise');
const config = require('./config');

let pool = null;

if (!config.isSandboxMode) {
  pool = mysql.createPool({
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });
}

async function initDb() {
  if (config.isSandboxMode) {
    console.log('[Database] Running in SANDBOX MODE. In-memory data structures active. Skipping MySQL setup.');
    return;
  }

  console.log('[Database] Validating database & schema setup...');
  
  // 1. Establish connection to server (no DB name) to create DB
  try {
    const tempConn = await mysql.createConnection({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.user,
      password: config.mysql.password
    });
    
    await tempConn.query(`CREATE DATABASE IF NOT EXISTS \`${config.mysql.database}\`;`);
    await tempConn.end();
    console.log(`[Database] Database '${config.mysql.database}' verified/created.`);
  } catch (err) {
    console.error('[Database] Failed to verify/create database:', err.message);
    throw err;
  }

  // 2. Establish connection to DB and create table
  try {
    const conn = await pool.getConnection();
    try {
      await conn.query(`
        CREATE TABLE IF NOT EXISTS jobs (
          id VARCHAR(36) PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          company VARCHAR(255) NOT NULL,
          location VARCHAR(255) NOT NULL,
          platform VARCHAR(50) NOT NULL,
          posted_time DATETIME NOT NULL,
          job_url VARCHAR(512) NOT NULL,
          skills JSON NOT NULL,
          salary VARCHAR(100) DEFAULT '',
          employment_type VARCHAR(100) DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_jobs_url (job_url),
          INDEX idx_jobs_platform (platform),
          INDEX idx_jobs_posted_time (posted_time)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
      console.log('[Database] jobs table and indexes validated.');
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error('[Database] Failed to verify/create tables:', err.message);
    throw err;
  }
}

module.exports = {
  pool,
  initDb
};
