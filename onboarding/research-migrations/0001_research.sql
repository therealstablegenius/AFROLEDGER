CREATE TABLE research_responses (
 subject TEXT NOT NULL, study TEXT NOT NULL, version TEXT NOT NULL, consent_version TEXT NOT NULL,
 answers TEXT NOT NULL CHECK(json_valid(answers)), created_at INTEGER NOT NULL,
 PRIMARY KEY(subject,study,version)
);
CREATE INDEX research_study ON research_responses(study,version,consent_version);
CREATE TABLE research_releases(study TEXT NOT NULL,version TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),operator TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(study,version));
CREATE TABLE research_export_audit(id TEXT PRIMARY KEY,study TEXT NOT NULL,version TEXT NOT NULL,operator TEXT NOT NULL,created_at INTEGER NOT NULL);
