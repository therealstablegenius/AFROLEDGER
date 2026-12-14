-- The Nucleus autopilot: run history for the hands-off operators. Additive only.
CREATE TABLE IF NOT EXISTS ops_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operator TEXT NOT NULL,             -- reviewer | reports | watchdog | janitor | show | digest
  started_at INTEGER NOT NULL,
  finished_at INTEGER NOT NULL,
  ok INTEGER NOT NULL,                -- 1 = ran, 0 = failed
  summary TEXT NOT NULL               -- JSON of what it did
);
CREATE INDEX IF NOT EXISTS ops_runs_op ON ops_runs(operator, id);
CREATE INDEX IF NOT EXISTS ops_runs_at ON ops_runs(started_at);
