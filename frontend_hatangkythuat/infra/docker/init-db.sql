-- Init DB script: Create schemas and enable extensions
-- This runs automatically when PostgreSQL container starts for the first time

CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE SCHEMA IF NOT EXISTS shared;
CREATE SCHEMA IF NOT EXISTS admin;
CREATE SCHEMA IF NOT EXISTS app_a;
CREATE SCHEMA IF NOT EXISTS app_b;
