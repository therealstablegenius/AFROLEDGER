# AfroLedger enterprise cloud migration

Founder direction, 2026-12-13: move the platform to AWS or Azure once membership reaches 1,000. Provider selection remains open. This is a planning milestone, not a platform capacity limit or a completed deployment.

## Trigger and measurement
Proposed operational definition: 1,000 distinct active member accounts with verified wallet control, deduplicated by internal member ID, excluding test/suspended accounts. This does not establish 1,000 distinct people or eligibility for reparations; implement human identity verification separately if that is the intended threshold. Count AFK/GDK participation once per member. Add a restricted operator metric, not a public wallet list. Begin rehearsal at 750 and cut over after reaching 1,000 only when readiness gates pass.

## Portable architecture
- Keep current Cloudflare Workers and D1 for incubation. Keep Cloudflare DNS/CDN/WAF at cutover if desired.
- Separate HTTP handlers, wallet authentication, membership business logic, SQL repository, session storage, RPC verification, and provider adapters. Current D1 batch API, rate limiter, and scheduled handler are platform-specific; refactor and test, do not assume the Worker can run unchanged in Node.
- Use PostgreSQL as the enterprise target on either Amazon RDS or Azure Database for PostgreSQL flexible server. Maintain an equivalent PostgreSQL schema, transactional semantics, unique constraints, and parameterized queries. SQLite/D1 SQL exports require transformation rather than direct restore to PostgreSQL.
- Package portable Node services in OCI containers; use ECS/Fargate or Azure Container Apps. Manage infrastructure with reviewed IaC and separate staging/production environments.
- AWS candidates: RDS PostgreSQL, ECS/Fargate, S3, KMS/Secrets Manager, CloudWatch, SQS. Azure candidates: PostgreSQL flexible server, Container Apps, Blob Storage, Key Vault, Azure Monitor, Service Bus.
- Preserve member UUIDs, chain IDs, wallet addresses, AFK/GDK program associations and verified attestation references. No wallet seed phrases, new token allocations, or on-chain transfer is required for a cloud migration. Do not conflate the pilot testnet with a production-chain launch.
- Keep sensitive records off-chain. Use private database networking, least privilege, encrypted backups, access audit trails, restore tests, and explicit retention/deletion rules. Keep signing keys independent of application servers.
- NEAR, Bittensor, Virtuals, Olas, Render, Akash, io.net, Venice and Fetch.ai/ASI remain optional provider adapters. No sensitive member records are sent to them. No live integration until security, cost and human approval gates pass.

## Rehearsal and cutover
1. Benchmark both cloud providers on expected traffic, security, reliability, staffing, region and full cost. Select one before cutover.
2. Build and test the PostgreSQL adapter and container deployment with synthetic records. Include replay, concurrency, authorization, session invalidation and smart-contract RPC tests.
3. Export D1 schema/data securely (wrangler d1 export); convert and load into private staging PostgreSQL. Exclude expired challenges/sessions; force fresh wallet sign-in after cutover. Never commit exports to GitHub.
4. Reconcile table counts, per-member program associations, uniqueness, referential integrity and sampled attestation validity. Test backups, restores, load, monitoring, incident response and rollback.
5. Freeze writes for final export or implement a tested replication method; avoid two writable sources of truth. Switch the existing domain routes only after final reconciliation. Preserve wallet identity and URLs. Communicate maintenance and fresh sign-in to members.
6. Monitor errors and latency. Roll back routing only with a tested plan to reconcile writes made after cutover. Retain the old database as restricted read-only backup for the approved retention period.

Proposed later milestones: 10,000 members (agent/compute expansion), 100,000 (institutional scaling), 1,000,000 (multiregion evaluation). These are planning suggestions, not guaranteed adoption, token price or returns.

References:
- https://developers.cloudflare.com/d1/best-practices/import-export-data/
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_PostgreSQL.html
- https://learn.microsoft.com/azure/postgresql/flexible-server/overview

Status: documented only; no AWS/Azure resources provisioned, no migration executed, no member threshold monitor implemented.
