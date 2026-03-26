-- FORGE D1 Schema

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, processing, completed, failed, queued
  input_key TEXT,                           -- R2 key for input file
  input_name TEXT,                          -- Original filename or title
  input_type TEXT,                          -- MIME type or source type
  input_size INTEGER DEFAULT 0,
  source_url TEXT,                          -- For YouTube/URL ingests
  progress INTEGER DEFAULT 0,              -- 0-100
  progress_msg TEXT DEFAULT '',
  outputs TEXT DEFAULT '[]',               -- JSON array of output descriptors
  error TEXT,
  created_at TEXT,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS library (
  id TEXT PRIMARY KEY,
  job_id TEXT,
  title TEXT NOT NULL,
  format TEXT NOT NULL,                    -- MD, MP3, HTML, TXT, etc.
  word_count INTEGER DEFAULT 0,
  r2_key TEXT NOT NULL,                    -- R2 storage key
  size INTEGER DEFAULT 0,
  created_at TEXT,
  FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created_at);
CREATE INDEX IF NOT EXISTS idx_library_job ON library(job_id);
CREATE INDEX IF NOT EXISTS idx_library_format ON library(format);
