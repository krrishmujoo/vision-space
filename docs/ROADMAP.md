# Roadmap and release strategy

## Release principle

Build in dependency order. The vision experience must be stable and useful without an AI companion. Cross-device storage must be reliable before personal intelligence depends on it. External connectors must be permissioned and auditable before any automatic discovery is introduced.

## Phase 0.1 — Local-first visual prototype

**Goal:** validate the product's central interaction and visual direction without backend complexity.

Included:
- Vision sections with direct editing and optional images.
- Journey list with add, edit, archive, restore, and reorder operations.
- Archive for manually entered reflections and milestones.
- Local autosave and JSON backup/restore.
- Responsive layout and PWA scaffolding.

Exit checks:
- A new user can add and edit a section.
- A goal can be added, reordered, archived, and restored.
- A reflection can be saved and restored after archive.
- Exported JSON can be imported into a fresh browser profile.
- Mobile and desktop layouts remain usable.
- Documentation accurately describes local-only persistence and placeholder functionality.

## Phase 0.2 — Frontend hardening

**Goal:** make the codebase easier to extend and safer to maintain before introducing remote data.

Work:
- Split views, shared components, domain operations, and persistence into separate modules.
- Define and validate a versioned application-state schema.
- Add automated tests for create/update/archive/restore/import/export flows.
- Add accessible labels, keyboard interaction, focus management, and reduced-motion support.
- Add loading, empty, error, and storage-quota states.
- Add data migration behavior when the local schema changes.

Exit checks:
- Core domain operations are tested independently of the UI.
- Invalid imported data is rejected without replacing current data.
- Keyboard-only users can complete primary flows.
- State migrations are tested with at least one previous schema fixture.

## Phase 0.3 — Accounts and cloud sync

**Goal:** allow the same user's content to follow them between devices.

Work:
- Create Supabase project and authentication flow.
- Implement user-owned database records and storage buckets.
- Enable and test row-level security.
- Add repository adapter so UI code is independent of local versus cloud persistence.
- Add conflict-aware sync, error recovery, and account-level export/delete.

Exit checks:
- User A cannot read or mutate User B's records or files.
- Changes made on one device appear on another after sync.
- Network failure does not silently discard edits.
- Sign-out removes access to user-scoped data in the client.
- User can export and delete their data.

## Phase 0.4 — Companion foundation

**Goal:** introduce a useful assistant without allowing it to become the product's main interface.

Work:
- Add a server-side AI orchestration endpoint.
- Keep provider API keys out of browser bundles.
- Define explicit context selection and conversation retention behavior.
- Separate conversation history from durable memory.
- Add memory provenance, review, correction, and deletion.
- Allow the companion to summarize user-provided goals and reflections.

Exit checks:
- Every durable agent memory has a source type and timestamp.
- The user can inspect, edit, and delete stored memories.
- The assistant does not mark achievements complete without user confirmation.
- AI failure does not block editing the vision board.
- No API secret is exposed in client assets or browser network responses.

## Knowledge importer (delivered in v0.4)

PDF import, review, provenance and companion retrieval are implemented; see [KNOWLEDGE_IMPORTER.md](KNOWLEDGE_IMPORTER.md). Next candidates are semantic search, more document types, and importing exported knowledge.

## Phase 0.5 — Optional source connections

**Goal:** help the user notice potentially relevant progress in selected services.

Candidate sources:
- Gmail for selected messages and commitments.
- Google Calendar for plans and attended events where evidence exists.
- Google Drive for selected documents and project artifacts.
- GitHub for repositories, pull requests, issues, and contributions.

Work:
- Separate OAuth authorization for each provider.
- Explain scopes before consent.
- Store tokens securely on the server.
- Provide disconnect and revocation controls.
- Ingest only selected data and show source references.
- Present discoveries as suggestions, not confirmed facts.

Exit checks:
- Each provider can be disconnected independently.
- Revoked connections stop further ingestion.
- Every suggested memory displays its source and confidence/uncertainty.
- The user must approve or edit a suggestion before it becomes a confirmed achievement.

## Phase 1.0 — Stable public release

**Goal:** publish a dependable, documented, deployable application starter.

Release gate:
- Automated test suite passes.
- Build and deployment workflow is reproducible.
- Database migrations and rollback strategy are documented.
- Security and privacy review is complete.
- Accessibility review is complete.
- Data export, deletion, and account disconnection work.
- README and setup instructions match the released code.
- Known limitations and supported browsers are documented.

## What is intentionally not on the near-term roadmap

- Public social feeds or leaderboards.
- Competitive productivity scoring.
- Automatic goal completion based only on activity signals.
- Broad, always-on collection of every connected account.
- A chat-first redesign that hides the vision canvas.
