-- Optional init script for skyline-db (runs on first container start)
-- Default DB/user are set via ENV in Dockerfile; use this for extensions or extra DBs.

-- Enable extensions if needed (e.g. for full-text search)
-- CREATE EXTENSION IF NOT EXISTS pg_trgm;
