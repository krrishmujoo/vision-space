# Architecture

## Status and scope

The knowledge importer added in v0.4 has its own document: [KNOWLEDGE_IMPORTER.md](KNOWLEDGE_IMPORTER.md).

This document distinguishes the implemented v0.3 local-first foundation from optional services that require owner setup. The browser app includes an IndexedDB media library, a local Ollama bridge, and a manual Supabase workspace snapshot client. Cloud snapshots are inactive until a Supabase project is configured; media binaries remain local.

## Current system

```mermaid
flowchart TD
  User --> React[React SPA]
  React --> State[React state]
  State --> Local[(localStorage)]
  React --> Media[Media Studio]
  Media --> IDB[(IndexedDB file blobs)]
  React --> Knowledge[Knowledge importer]
  Knowledge --> KDB[(IndexedDB documents, facts, memories)]
  Knowledge --> Bridge
  KDB -->|approved only| Companion
  React --> Cloud[Optional manual Supabase snapshot]
  Cloud --> DB[(user_workspaces with RLS)]
  React --> Companion[Local companion UI]
  Companion --> Bridge[127.0.0.1 Node bridge]
  Bridge --> Ollama[Ollama / Qwen3 1.7B]
  State --> Backup[JSON export / import]
  SW[Service worker] -. app shell caching .-> React
```

### Runtime sequence

- `src/main.jsx` mounts the React application.
- `src/App.jsx` initializes state from `localStorage`, falling back to generic seed content when no saved state exists.
- User interactions update React state.
- A persistence effect serializes the current state to the browser's `localStorage`.
- Import/export serializes the same state object as JSON.
- The service worker is registered only in production builds.

### Current limitations

`localStorage` is synchronous, browser-profile-specific, quota-limited, and not a synchronization protocol. It has no account identity, access-control boundary, multi-device conflict resolution, or server backup. The prototype's compressed image data URLs share the same storage budget as text records.

The current single application component is an intentional prototype shortcut. Before cloud sync or AI work begins, separate the application into modules with explicit responsibilities.

## Widget-like chapter surfaces

The v0.2 web client treats each vision section as a content entity that can be presented in two ways: as a compact card in the vision grid, and as an expanded chapter surface when selected. Both presentations read the same section record; the expanded surface does not create a second copy of the content. Editing returns to the existing section editor, so there is one source of truth for the chapter.

The current expanded surface is a responsive web overlay with CSS-driven entrance and artwork motion. It is not a native desktop or phone widget, does not run independently of the web app, and does not synchronize data between devices.

For future native surfaces, keep the platform layer separate from the domain model. A shared widget descriptor can identify the entity, supported size, visual variant, refresh policy, and deep link. The web app can render that descriptor as a responsive card or expanded surface; iOS and macOS targets can render an appropriately constrained snapshot through WidgetKit. Native widgets should deep-link into the full app for editing rather than trying to reproduce the entire editor inside a widget extension. They should read from the same authenticated, user-scoped data source introduced with cloud sync.

## Proposed client boundaries

```mermaid
flowchart LR
  Views[Views and components] --> Domain[Domain operations and validation]
  Domain --> Repo[Repository interface]
  Repo --> LocalRepo[Local repository adapter]
  Repo --> CloudRepo[Supabase repository adapter]
  Views --> Companion[Companion interface]
  Companion --> API[Trusted application API]
```

The repository interface should expose domain operations such as `listSections`, `saveSection`, `archiveGoal`, and `createMemory`. Views should not contain Supabase query logic. This allows the app to keep a local mode and later add a cloud mode without rewriting the visual interface.

## Proposed cloud architecture

```mermaid
flowchart TB
  Browser[Browser / PWA]
  Auth[Supabase Auth]
  DB[(Postgres)]
  Storage[(Object Storage)]
  Edge[Trusted Edge Functions / API]
  OpenAI[AI provider]
  OAuth[OAuth providers]
  Review[User review queue]
  Browser --> Auth
  Browser <--> DB
  Browser <--> Storage
  Browser <--> Edge
  Edge <--> OpenAI
  Edge <--> OAuth
  Edge --> Review
  Review --> DB
```

### Responsibility boundaries

- **Browser:** renders the product, validates ordinary form input, and uses user-scoped sessions. It must not contain service-role credentials or provider secrets.
- **Supabase Auth:** establishes user identity.
- **Postgres:** stores structured user-owned records.
- **Object Storage:** stores image binaries; database rows store object paths and metadata, not large base64 payloads.
- **Trusted API / edge functions:** performs privileged operations, handles provider tokens, calls AI services, and validates requests.
- **AI orchestration:** summarizes and classifies supplied context; it does not independently assert facts or mark goals complete.
- **Review queue:** presents candidate memories with evidence and lets the user confirm, edit, or dismiss them.

## Core entities

| Entity | Purpose | Important fields |
|---|---|---|
| Profile | User identity and preferences | `id`, `display_name`, timestamps |
| Vision section | A meaningful life area | `user_id`, `title`, `subtitle`, `body`, `category`, `theme`, `image_path`, `position` |
| Goal | A direction or intention | `user_id`, `title`, `category`, `note`, `status`, `target_date`, `position` |
| Memory | A user-visible archive record | `user_id`, `title`, `body`, `memory_type`, `source_type`, `source_reference`, `occurred_at` |
| Agent memory | Structured context used by the companion | `user_id`, `memory_key`, `memory_value`, `source_type`, `confidence`, `verified_at` |
| Source connection | An opt-in external account connection | `user_id`, `provider`, `scopes`, `status`, `revoked_at` |

The initial SQL in `supabase/schema.sql` is not a complete production schema. It needs migration tooling, indexes, storage policies, audit strategy, and integration-specific token handling before deployment.

## Memory and provenance model

A durable memory should distinguish at least three stages:

1. **Observation:** a source or user input contains information that may be relevant.
2. **Suggestion:** the system proposes a structured memory with source context and uncertainty.
3. **Confirmation:** the user accepts or edits the proposed record.

A source event is not automatically a personal achievement. A calendar event can show attendance was planned, not that it occurred. A GitHub commit can show a change was authored by an account, not the user's contribution context or impact. The product must preserve these distinctions.

## Synchronization strategy

Cloud synchronization should be introduced only after domain operations are separated from UI state. A first implementation can use server-authoritative records with optimistic UI updates and explicit error recovery. If offline editing is later supported, add a local outbox, stable IDs, update timestamps, and conflict rules. Do not silently overwrite one device's newer edits with stale data from another.

## Security boundaries

- Enable row-level security on every user-owned table.
- Test both allowed and denied cross-user access.
- Keep service-role keys and OAuth secrets server-side.
- Request only the scopes needed for each connector.
- Encrypt provider tokens at rest and restrict token access to connector services.
- Record source provenance and connection revocation.
- Make export and deletion part of the product, not an afterthought.

See [SECURITY.md](SECURITY.md) and [supabase/schema.sql](../supabase/schema.sql).


## v0.3 local media and AI boundaries

- `src/lib/mediaStore.js` stores binary media in IndexedDB, not localStorage.
- `src/components/MediaStudio.jsx` imports images, videos, audio and PDFs from the browser file picker. Preview URLs are temporary and revoked when the component unmounts.
- `server/local-ai.mjs` is a Node bridge bound to `127.0.0.1`. It accepts only the origins of this copy's development app (see `instance.config.js`) and forwards requests to Ollama on the same Mac.
- `src/components/CompanionPanel.jsx` retrieves the approved memories, profile text, directions, reflections and chapters relevant to each question and sends a bounded selection to the local model. It cannot inspect external accounts or arbitrary files.
- Conversation history is stored in browser localStorage and can be cleared by the user.
- The local companion is not available remotely from an iPhone unless a separate secure remote-serving design is implemented. Do not expose the local bridge to a LAN or the public internet.

## Optional Supabase workspace snapshots

The browser client in `src/lib/cloudSync.js` uses Supabase Auth and PostgREST with the project's public anon/publishable key and the signed-in user's access token. The `user_workspaces` table stores one JSON snapshot per user. RLS checks `auth.uid() = user_id`.

Push and restore are user-triggered. Push replaces the previous snapshot; restore replaces the current local workspace after confirmation. This avoids silent last-write-wins behavior while conflict resolution is not implemented. The snapshot does not include IndexedDB media blobs or companion chat history.

Supabase Free has quotas and may pause inactive projects. No paid plan or billing configuration is created by this repository. Cloud media is a later phase; use local IndexedDB until object storage and a hard quota strategy are configured.
