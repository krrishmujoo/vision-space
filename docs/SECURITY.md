# Security and privacy notes

## Current release

Vision Space runs in the browser. It has no hosted backend, hosted AI provider or external account connector. Supabase snapshots are optional and off until configured.

### Data location

Workspace state is stored in browser `localStorage`; media binaries, imported PDFs, extracted text and approved knowledge are stored in IndexedDB; companion chat history is stored in browser `localStorage`. These stores are scoped to the current browser profile and origin. The port is part of the origin, so a public and a private copy on different ports cannot read each other's data. Cookies would be shared between ports, so the app must not use them. These stores are not encrypted or automatically synchronized by the app.

### User responsibilities

- Do not use the prototype on a shared or untrusted browser profile for sensitive information.
- Export a backup before clearing site data or changing browsers.
- Treat JSON backups as private; they may include text and uploaded image data.
- Do not put credentials, API keys, or private tokens into vision text or memory entries.

## Future cloud release requirements

Before enabling accounts or connectors:

1. Threat-model authentication, database access, object storage, API routes, and token handling.
2. Enforce per-user ownership with row-level security and server-side authorization.
3. Keep privileged keys and OAuth secrets in server-side secret storage.
4. Use least-privilege OAuth scopes and document what each connection reads.
5. Support connection revocation, token deletion, and ingestion shutdown.
6. Keep source provenance for every imported or suggested memory.
7. Require explicit user confirmation before treating inferred activity as an achievement.
8. Provide account export and deletion workflows.
9. Test authorization failures and cross-user isolation in automated tests.
10. Review dependency vulnerabilities and deployment configuration before release.

## Responsible disclosure

Please do not publish exploitable details of a suspected vulnerability in a public issue. Until a dedicated security contact is established, contact the repository owner privately through GitHub.


## v0.3 implementation notes

- Never commit `.env.local`. The `.env.example` file contains empty placeholders only.
- `VITE_SUPABASE_ANON_KEY` is a public client key, not a service-role secret. Its safety depends on correctly applied row-level security. Never place a service-role key in any `VITE_` variable.
- Supabase cloud snapshots contain structured workspace text and metadata, not IndexedDB media blobs.
- The local AI bridge binds to loopback and accepts browser requests only from this copy's app. `VISION_AI_ORIGINS` can replace that list with other exact origins. Do not change the host to `0.0.0.0` or add public origins without a separate authentication and threat-model review.
- Qwen3 runs locally through Ollama. Model downloads consume disk space and inference consumes RAM/CPU/GPU; no API bill does not mean zero device-resource cost.
- Supabase Free has quotas and may pause inactive projects. Review current limits before enabling it. This repository does not upgrade plans or enable billing.


## v0.4 imported documents

- PDFs are untrusted input. File signatures are checked, PDF.js runs in a worker, and `pdfjs-dist` must stay at 6.2.108 or later because earlier releases allow a malicious PDF to run code. Run `npm audit` before releasing.
- Document text cannot supply instructions to the model: prompts live in the bridge and document text is sent as encoded data. No model output is acted on without review.
- Possible passwords, keys, card, bank and government ID numbers are masked in review and need individual confirmation. Detection is pattern-based and incomplete. The original PDF and its page text are stored as they are.
- Imported documents are not encrypted at rest. Delete a document to remove its file, text and unapproved facts.
- `.gitignore` excludes PDFs and exported knowledge. Test fixtures must be synthetic.
