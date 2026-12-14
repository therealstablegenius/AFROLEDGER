# AfroLedger Daily (Axiom0 + Ollama)

Each morning this producer collects real Nucleus facts (merchants, live listings, open intents, built vs. gated rails), checks Axiom0 for a verification signal, and asks your local Ollama model for a short radio script. If Ollama is down, a plain script is written instead. The model has no wallet, payment, trading or shell access.

## Run it

1. Install Ollama and pull a model: `ollama pull llama3.2` (or set `OLLAMA_MODEL` to the model Ezmerelda already uses).
2. From `nucleus/`: `npm install`, then `npm run show`.
3. Optional: `--force` rewrites today, `--audio` makes a WAV with espeak-ng, `--upload` sends the script to The Nucleus as a draft (needs `NUCLEUS_URL` and `STEWARD_TOKEN`).
4. Approve the draft on the Steward desk. Only approved episodes show on the Daily show tab.

Scripts are saved in `daily-show/out/` (ignored by git).

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `NUCLEUS_URL` | none | e.g. https://nucleus.afroledger.org, for live counts and upload |
| `OLLAMA_URL` | http://127.0.0.1:11434 | Ollama server |
| `OLLAMA_MODEL` | llama3.2 | Model name |
| `AXIOM0_READ_URL` | none | Axiom0 read-only status endpoint. Reachability, plus `verifiedMembers` if it returns that number |
| `AFROLEDGER_TZ` | America/Chicago | Sets "today" |
| `STEWARD_TOKEN` | none | Same secret set on the Worker |

## Schedule it (8:00 AM Central example)

Linux/macOS cron:

```
CRON_TZ=America/Chicago
0 8 * * * cd /path/AFROLEDGER/nucleus && NUCLEUS_URL=https://nucleus.afroledger.org STEWARD_TOKEN=... /usr/bin/node daily-show/daily-show.mjs --upload >> daily-show/out/show.log 2>&1
```

Windows Task Scheduler: daily at 8:00 AM, program `node.exe`, arguments `daily-show\daily-show.mjs --upload`, start in `C:\path\AFROLEDGER\nucleus`, with the variables set for that account.

Axiom0's API contract isn't documented in this repo, so the adapter only checks reachability and an optional `verifiedMembers` count. Share the Axiom0 endpoint and it can read more.
