# Security and privacy notes

## Current release: v0.1

Vision Space v0.1 is a browser-only prototype. It has no login, backend, AI provider, or external account connector.

### Data location

Application state is stored in the browser's `localStorage` under the key `vision-space-public-v01`. This is scoped to the browser profile and site origin. It is not synchronized or encrypted by this application.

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
