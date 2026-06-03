-- MySQL Database Schema for Job Fetcher

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS job_fetcher;
USE job_fetcher;

-- Create jobs table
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
