# Vision Space

**A personal environment for visualizing direction, keeping a record of becoming, and making room for what matters.**

Vision Space is an open-source, customizable starting point for a personal vision application. It brings a visual vision board, an editable set of life directions, and a personal archive into one calm interface. The long-term product direction is to add an optional AI companion and user-authorized connections to personal information sources, without allowing automation to displace the user's own judgement.

> **Project status: v0.4.** Vision Space includes a personal knowledge importer that reads PDFs on your device, a local media library, an optional Ollama-powered companion, and optional manual Supabase workspace snapshots. The importer and companion need Ollama and a model on the same computer. Continuous sync, cloud media, native widgets and connected-account ingestion are not implemented.

<p align="center">
  <img src="docs/assets/vision-space-concept.svg" alt="Vision Space visual identity: an abstract orbital form over a quiet editorial canvas" width="100%" />
</p>

## Contents

- [Why Vision Space exists](#why-vision-space-exists)
- [Product philosophy](#product-philosophy)
- [What the prototype does today](#what-the-prototype-does-today)
- [Import your knowledge](#import-your-knowledge)
- [What it deliberately does not do yet](#what-the-prototype-deliberately-does-not-do-yet)
- [Product architecture](#product-architecture)
- [Data model and information flow](#data-model-and-information-flow)
- [Technology choices](#technology-choices)
- [Testing and quality checks](#testing-and-quality-checks)
- [Run the project locally](#run-the-project-locally)
- [Install it on a device](#install-it-on-a-device)
- [Privacy and security](#privacy-and-security)
- [Designing the next releases](#designing-the-next-releases)
- [Contributing](#contributing)
- [License](#license)

## Why Vision Space exists

Many personal planning tools organize life around tasks, deadlines, streaks, and productivity metrics. Those tools can be useful, but they do not always answer a more foundational set of questions:

- What kind of life am I trying to build?
- Which areas of my life deserve attention?
- What am I moving towards, and why does it matter?
- What have I experienced or achieved that I do not want to forget?
- How should my plans change as I learn more about myself?

Vision Space starts with those questions. It treats a person's future as a set of evolving directions rather than a fixed checklist. The interface gives those directions a visual home, gives editable goals a practical place to live, and gives memories a place to accumulate over time.

The project is intentionally not positioned as a replacement for a calendar, project tracker, journal, or task manager. It is a personal layer above those tools: a place to connect day-to-day activity with a wider sense of direction.

## Product philosophy

### 1. The vision is the primary interface

The first screen should feel like entering a personal environment, not opening an analytics console. Visual chapters, short statements, and a small number of meaningful images establish the emotional and conceptual shape of the space. The product should not lead with charts, counters, productivity scores, or an AI chat window.

### 2. Organic futurism, not a generic technology dashboard

The visual language combines editorial typography, warm paper-like surfaces, deep ink tones, restrained metallic or mineral accents, abstract orbital forms, and generous negative space. It should feel contemporary and quietly technological without looking like a monitoring dashboard or a sci-fi control panel.

The design uses contrast deliberately: light and dark surfaces can coexist across sections, rather than forcing every part of the product into one uniform theme. Imagery should be sparse and intentional. It should add atmosphere or meaning, not become decoration that competes with the content.

### 3. Personal expression without interface friction

A person should be able to change a title, rewrite a statement, add an image, archive a section, or add a new direction without navigating a complicated settings system. Editing is contextual and close to the content being changed. The interface should make personal maintenance feel lightweight.

### 4. The companion is a supporting presence

The AI companion is optional, and is not the product's main screen. It should be available when invited: to help reflect, organize thoughts, notice patterns, and prepare a review of possible achievements. It should not interrupt the user, turn every reflection into a task, or claim to know more than its evidence supports.

### 5. Memory needs provenance and user control

A future personal intelligence layer may learn from manual entries, conversations, and connected sources. These sources must remain distinguishable. A repository event, email, or calendar item can suggest that something happened; it should not automatically become a confirmed achievement. Suggested memories should be reviewable, editable, dismissible, and traceable to their source.

### 6. The user remains the authority

The user decides what matters, which goals remain relevant, what counts as an achievement, and which sources the application may access. The system should support reflection rather than prescribe a life plan.

## What the prototype does today

The prototype is deliberately small enough to understand and run locally while testing the visual language and core interactions.

| Area | Available | Current behavior |
|---|---|---|
| Vision | Yes | Create, edit, and archive visual chapters; open a chapter in an animated expanded surface; change section tone; add a personal image. |
| Journey | Yes | Add, edit, archive, and reorder directions; edit category, notes, and status. |
| Archive | Yes | Save reflections and milestones; archive and restore items. |
| Contextual editing | Yes | Edit content from its section or item rather than through a separate administration area. |
| Responsive layout | Yes | Desktop sidebar and compact mobile navigation. |
| Appearance and motion | Yes | Light and dark appearance, individual section tones, restrained card entrance/hover motion, ambient artwork movement, and reduced-motion support. |
| Media Studio | Yes | Import photos, videos, audio and PDFs into browser IndexedDB; preview/play supported media; edit titles, collections and captions. Files remain on this device. |
| Knowledge importer | Yes | Import PDFs, find facts with a local model, review them, and keep approved ones with their sources. See [Import your knowledge](#import-your-knowledge). |
| Personal profile | Yes | Nine editable areas the companion can draw on. Approved facts can be added to them. |
| Local companion | Optional | A local Node bridge connects the app to Ollama on the same Mac. Qwen3 1.7B is the documented starting model. No hosted AI API is called. |
| Cloud workspace snapshots | Optional | Sign up/sign in to a user-owned Supabase project and manually upload or restore one JSON workspace snapshot under RLS. This is not continuous background sync. |
| Local persistence | Yes | Automatically saves application state in the current browser's `localStorage`. |
| Data portability | Yes | Export and import a JSON backup. Uploaded images are included as data URLs. |
| PWA foundation | Partial | Web app manifest and service worker are included. Install behavior depends on browser and HTTPS support; native home-screen widgets are not included. |
| Multi-device sync | No | Browser storage is local to one browser profile and origin. |

### Chapter interactions and motion

Vision chapters are interactive surfaces rather than static tiles. Selecting a chapter opens an expanded, editorial view with its own artwork, context, and direct route into editing. Card lift, staggered entrance, orbital artwork movement, and the expanded view transition use CSS so the interaction remains lightweight. The interface honors `prefers-reduced-motion` and reduces nonessential movement when a user has requested it.

This is a web/PWA interaction model, not a native widget implementation. The expanded chapter surface is the first reusable interaction pattern; future iOS and macOS home-screen widgets will need platform-specific WidgetKit targets and a shared, authenticated data source.

### Why start local-first?

A local-first prototype makes the central interaction testable before introducing accounts, remote storage, OAuth permissions, or AI costs. It also makes the first run simple: clone the project, install dependencies, and open the application. The trade-off is explicit: data does not follow the user between devices until a synchronization layer is implemented.

## Import your knowledge

Most of what a companion would need to know about you is already written down: in a CV, a transcript, a project report, a journal. The importer reads those PDFs so you do not have to retype them. You decide what is remembered.

**How it works**

1. **Import.** Drop PDFs into **Knowledge**. Each file is checked, fingerprinted to catch duplicates, and stored in your browser.
2. **Read.** [PDF.js](https://mozilla.github.io/pdf.js/) extracts the text page by page. If pages are scans, you can start OCR, which runs locally with [Tesseract.js](https://github.com/naptha/tesseract.js).
3. **Find facts.** The text is split into sections and sent to your local Ollama model, which returns structured facts. Each one must quote the document. If the quote is not really there, the fact is discarded.
4. **Classify.** Facts are sorted into 12 categories, from education and career to goals and achievements, and marked as current, historical, an aspiration or uncertain. A hope is never recorded as an achievement.
5. **Review.** Approve, edit or reject each fact, or work in bulk. You see the source passage, a confidence level, and warnings about duplicates, conflicts and possible secrets.
6. **Use.** Approved facts join your knowledge base. The companion retrieves the ones relevant to each question and shows where they came from.

Rejected and unreviewed facts are never sent to the companion.

**Storage and privacy.** Documents, text, facts and approved memories are kept in IndexedDB in this browser. They are not uploaded, and are not part of cloud snapshots or the JSON backup. Text you add to **My profile** is part of your workspace and is included in both. Deleting a document lets you choose what happens to memories that came only from it. Memories that another document supports are kept.

**Set up the local model**

Install [Ollama](https://ollama.com/download), then download the default model:

```bash
ollama pull qwen3:1.7b
```

With the app running in one terminal, start the bridge in a second one:

```bash
npm run ai:server
```

To use a larger model, which finds more and makes fewer mistakes, pull it and name it when starting the bridge:

```bash
OLLAMA_MODEL=qwen3:8b npm run ai:server
```

You can import before Ollama is running. The text is saved and the document waits until you press **Retry**.

**Current limitations.** Results depend on the model, so read each fact before approving it. Long documents take one model call per section and can be slow. Tables and multi-column pages may be read out of order. Password-protected PDFs must be unlocked first. OCR is set up for English, and other languages can be added.

The architecture, data model, checks, settings and extension points, including how to add semantic search, are in [KNOWLEDGE_IMPORTER.md](docs/KNOWLEDGE_IMPORTER.md).

## What the prototype deliberately does not do yet

The following are not implemented and must not be inferred from the UI or roadmap:

- No account is needed. Supabase sign-in is used only for optional manual snapshots.
- No continuous cross-device synchronization.
- No hosted AI. Model calls go only to Ollama on your own computer.
- No Gmail, Calendar, Drive, or GitHub access.
- No background monitoring or automatic achievement detection.
- No encrypted cloud vault or multi-user sharing model.
- No production backup service or guaranteed recovery mechanism.

The companion does not read account data or contact a hosted AI provider.

## Product architecture

### Browser state

The app is a React single-page application served by Vite. The browser owns the interface and the persisted state. The diagram covers the workspace itself; media and knowledge use IndexedDB, and local AI goes through a bridge on your computer.

```mermaid
flowchart TD
    U[User] --> UI[React interface]
    UI --> S[In-memory React state]
    S --> LS[(Browser localStorage)]
    UI --> IMG[Image compression in browser]
    IMG --> S
    S --> EXP[JSON export / import]
    SW[Service worker + web manifest] -. supports installation and cached app shell .-> UI
```

**Typical write flow**

1. The user edits a vision section or creates a direction.
2. A controlled React form updates component state.
3. The state update re-renders the relevant view.
4. A persistence effect serializes the complete state object into `localStorage`.
5. On a later visit in the same browser profile, the app reads that saved object and restores it.

**Image flow**

1. The user selects an image file.
2. The browser decodes it and scales it down when its width exceeds the prototype's size limit.
3. The browser converts it to a JPEG data URL.
4. The data URL is stored in the same local state object as the section.

This keeps the prototype self-contained, but it is not a scalable image-storage design. Large images can exceed browser storage limits. A future cloud version should store image objects separately and keep only their storage paths and metadata in the database.

### Source file responsibilities

| Path | Responsibility |
|---|---|
| `src/main.jsx` | React entry point, root rendering, and production service-worker registration. |
| `src/App.jsx` | Prototype application shell, navigation, vision/journey/archive views, editing flows, local state, and import/export. |
| `src/knowledge/` | Knowledge importer and companion retrieval, independent of React. |
| `src/components/KnowledgeStudio.jsx`, `src/components/knowledge/` | Import, review and knowledge base screens. |
| `src/components/ProfileStudio.jsx` | Personal profile editor. |
| `src/lib/indexedDb.js` | Shared IndexedDB helper used by media and knowledge. |
| `server/local-ai.mjs` | Local bridge between the app and Ollama. |
| `instance.config.js` | This copy's ports. The only code file that differs between copies. |
| `scripts/sync-vendor.mjs` | Copies PDF.js and OCR files into the app so they are not loaded from a CDN. |
| `src/styles.css` | Design tokens, typography, editorial layout, responsive behavior, section tones, and dark appearance. |
| `public/manifest.webmanifest` | PWA name, start URL, display mode, colors, and app icon declaration. |
| `public/sw.js` | Minimal same-origin app-shell caching and offline fallback. |
| `public/icon.svg` | Application mark. |
| `supabase/schema.sql` | Relational schema and row-level security policies for optional cloud snapshots. |
| `docs/PRODUCT_VISION.md` | Product intent, principles, audience, and non-goals. |
| `docs/ARCHITECTURE.md` | Current architecture and proposed evolution. |
| `docs/ROADMAP.md` | Phased implementation plan and acceptance criteria. |
| `docs/SECURITY.md` | Current privacy boundaries and future security requirements. |
| `docs/DECISIONS.md` | Important product and engineering decisions with their trade-offs. |
| `docs/TESTING.md` | Automated tests and manual checks. |
| `docs/KNOWLEDGE_IMPORTER.md` | Importer architecture, data model and extension points. |

The prototype keeps most UI and state logic in `App.jsx` to make the first build easy to follow. This is a deliberate early-stage simplification, not the intended long-term module boundary. Before adding cloud synchronization and the companion, the application should be separated into domain modules, reusable components, persistence adapters, and integration services.

### Intended architecture as the product grows

The future architecture separates the visual application from persistence and external intelligence. The UI should not need to know whether a record is stored locally, synchronized through Supabase, or suggested by an AI workflow.

```mermaid
flowchart TB
    subgraph Client[Client application]
      V[Vision interface]
      J[Journey and archive]
      C[Discreet companion UI]
      D[Domain state and validation]
      P[Persistence adapter]
      V --> D
      J --> D
      C --> D
      D --> P
    end
    P <--> DB[(Supabase Postgres)]
    P <--> ST[(Supabase Storage)]
    AUTH[Supabase Auth] --> Client
    subgraph Server[Trusted server-side services]
      API[Application API / edge functions]
      AI[AI orchestration]
      CON[OAuth connector services]
      REVIEW[Suggestion and review queue]
      API --> AI
      API --> CON
      AI --> REVIEW
      CON --> REVIEW
    end
    C <--> API
    REVIEW --> DB
```

This is a target design, not a deployed system. The key boundary is that provider credentials and privileged operations belong on trusted server-side services, not in browser code. The client should use authenticated, user-scoped access and should not receive a service-role key or a raw OpenAI secret.

## Data model and information flow

The current prototype keeps one versioned state object with four main collections:

- **Vision sections:** named areas of life with a short statement, description, category, visual tone, and optional image.
- **Goals / directions:** editable intentions with a category, note, status, and display order.
- **Memories:** user-authored reflections, achievements, experiences, and ideas.
- **Archive:** sections, directions, and memories that the user has removed from the active view but may want to restore.

The future database schema introduces separate user-owned tables for profiles, sections, goals, memories, agent memories, and source connections. It includes `user_id` ownership fields and row-level security policies. The SQL is a starting point for review, not a production migration. Policies, indexes, storage rules, and migration behavior must be tested before deployment.

### Proposed memory provenance

A future memory record should preserve at least:

- who owns it;
- what the memory says;
- when the event occurred, if known;
- when it was recorded;
- whether it was entered manually or suggested from a connected source;
- the source reference, when available;
- whether the user has reviewed or confirmed it.

This prevents an inference from silently becoming a fact. For example, a merged GitHub pull request may be evidence of a code contribution, but it does not by itself establish the user's exact role, impact, or personal interpretation of that work.

## Technology choices

| Technology | Why it is used now | Boundary / trade-off |
|---|---|---|
| React | Component-driven interactive interface and local state. | The first prototype still has a large application component that should be decomposed. |
| Vite | Fast development server and static production build. | It is a frontend build tool, not a backend. |
| JavaScript | Keeps the starter approachable and minimizes setup. | TypeScript and runtime validation are candidates for a later hardening pass. |
| CSS | Fine-grained control over editorial typography, layout, themes, and responsive behavior. | Design tokens and component styles need further modularization as the UI expands. |
| `localStorage` | Simple persistence without accounts or infrastructure. | Limited capacity, browser/device scope, and no built-in synchronization. |
| PWA manifest + service worker | Provides an installable-app foundation and basic same-origin caching. | Offline behavior must be tested across browsers; external fonts may not be available offline. |
| Supabase (planned) | Candidate backend for authentication, relational data, and image storage. | Not connected in v0.1. Requires policy, migration, and sync design. |
| PDF.js | Reads PDFs in the browser, in a worker. | Column and table order can be lost. Keep it up to date: it parses untrusted files. |
| Tesseract.js | Local OCR for scanned pages. | Slower and less accurate than a text layer. |
| Ollama | Runs an open model on your computer for extraction and chat. | Quality and speed depend on the model and the machine. |

## Run the project locally

### Requirements

- Node.js 22.13 or newer.
- [Ollama](https://ollama.com/download), for the companion and for finding facts in documents.
- npm.
- A modern browser.

### Setup

```bash
git clone https://github.com/<your-username>/vision-space.git
cd vision-space
npm install
npm run dev
```

Open `http://localhost:5173`. To use the companion or import documents, also start the AI bridge in a second terminal, as described in [Import your knowledge](#import-your-knowledge):

```bash
npm run ai:server
```

### Running a public and a private copy

Browsers keep stored data separate for each address, including the port. Each copy therefore has its own fixed ports, set in `instance.config.js`:

| | App | AI bridge | `npm run preview` |
|---|---|---|---|
| Public | `http://localhost:5173` | `127.0.0.1:4174` | `http://localhost:4173` |
| Private | `http://localhost:5174` | `127.0.0.1:4175` | `http://localhost:4183` |

This is the **public** copy. Both can run at once, each with its own `npm run dev` and `npm run ai:server`. If a port is taken, the server stops with an error and does not move to another port. Each bridge refuses requests from the other copy.

- Always use `localhost`. The browser treats `127.0.0.1` as a different address with separate data.
- A preview has its own data, and the bridge does not accept it unless you add its address to `VISION_AI_ORIGINS`.
- Both copies can use the same Ollama. It keeps no conversation history for the app.
- If you use cloud snapshots, give each copy its own Supabase project. With the same project and account, both would write to the same snapshot.

**If you used a private copy at port 5173 before.** That data was not moved or deleted. It is still at `http://localhost:5173`, where the public copy can show it. To move it:

1. Open `http://localhost:5173` and choose **Export backup**. This covers your profile, chapters, directions and archive.
2. Open `http://localhost:5174` and choose **Import backup**. This replaces the workspace there.
3. Media, imported documents, approved facts and chat history are not in the backup. Download media you want to keep and add it again, and import your PDFs again.
4. Once everything you need is in the private copy, clear the site data for `localhost:5173` in your browser. This is permanent, and it also removes anything you saved in the public copy.

### Production build

```bash
npm run build
npm run preview
```

The static production output is written to `dist/`. It can be deployed to a static hosting provider. Configure the host to serve the single-page app entry point for application routes if routes are added later.

### Environment variables

No environment variables are required. `.env.example` lists the optional ones, including the AI bridge address (`VITE_AI_BRIDGE_URL`), its port (`VISION_AI_PORT`) and the app origins it accepts (`VISION_AI_ORIGINS`). Put your own values in `.env.local`, which both the app and the bridge read, and restart both. Do not add real secrets to frontend environment variables: values prefixed with `VITE_` are bundled into client-side code and must be treated as public.

## Install it on a device

### iPhone / iPad

1. Deploy the application to an HTTPS URL.
2. Open that URL in Safari.
3. Open the Share menu.
4. Choose **Add to Home Screen**.
5. Launch Vision Space from the new home-screen icon.

### Desktop

Use the browser's install option when it is offered. Availability and wording vary by browser and operating system.

The PWA setup is a foundation. Installation, update behavior, and offline use should be verified on the target browsers before calling a release production-ready.

## Privacy and security

### Current prototype

- The app stores workspace text in the current browser's `localStorage`, and media, imported documents and approved knowledge in IndexedDB.
- There is no third-party AI request. Cloud snapshots happen only if you configure Supabase and press upload.
- Exported JSON backups may contain all user-entered text and uploaded image data. Treat them as private files.
- Browser storage is not a substitute for an encrypted backup. Anyone with access to the same unlocked browser profile may be able to access the app's stored data.
- Clearing site data or changing browser profiles can remove or hide locally stored content. Export a backup before clearing browser data.

### Requirements before cloud release

- Use per-user authentication and enforce ownership in database policies.
- Keep service-role keys, OAuth client secrets, and AI provider keys on the server only.
- Request the minimum OAuth scopes needed for each connector and explain them before authorization.
- Support disconnect and revocation, and stop scheduled ingestion after revocation.
- Store connector tokens securely and restrict access to them.
- Make memory provenance visible and require user confirmation for achievement suggestions.
- Provide data export and deletion paths.
- Add tests for cross-user access, row-level security, authorization failures, and revoked connections.

See [SECURITY.md](docs/SECURITY.md) for the current threat boundaries and planned controls.

## Designing the next releases

The roadmap is intentionally staged. Each layer should be reliable before the next one depends on it.

| Phase | Focus | Exit condition |
|---|---|---|
| 0.1 | Local-first visual prototype | Core editing, local persistence, import/export, responsive layout, and truthful feature boundaries are documented. |
| 0.2 | Expressive interaction layer | Chapter expansion, restrained motion, light/dark art direction, responsive interaction, and reduced-motion support are implemented. |
| 0.3 | Local media and intelligence foundation | IndexedDB media library, local Ollama bridge, optional manual Supabase snapshots, and documented privacy boundaries. |
| 0.4 | Personal knowledge importer | PDFs are read locally, facts are reviewed with their sources, and the companion answers from approved knowledge. |
| 0.5 | Cloud media and conflict-aware sync | Optional object storage, per-user media metadata, conflict detection, and multi-device tests. |
| 0.6 | Personal intelligence | Semantic search over approved knowledge, more document types and knowledge import. |
| 0.7 | Optional connected sources and native widgets | OAuth integrations are opt-in and revocable; platform-specific widget targets consume the same user-authorized data model. |
| 1.0 | Stable public release | Deployment, migrations, backups, monitoring, accessibility, security review, documentation, and release checks are complete. |

More detailed acceptance criteria live in [ROADMAP.md](docs/ROADMAP.md).

## Testing and quality checks

Unit and integration tests cover the importer, storage, bridge and companion retrieval:

```bash
npm test
```

The end-to-end test drives the real app in Chromium with real PDF reading and OCR and a scripted model:

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

To prove that two copies on one computer cannot see each other's data, stop both and run:

```bash
npm run test:isolation -- ../path-to-the-other-checkout
```

The older vision, journey and archive screens still rely on the manual checks in [TESTING.md](docs/TESTING.md). Cloud authentication and RLS must be tested against a real Supabase project before personal data is used.

## Contributing

Contributions are welcome, especially around accessibility, responsive behavior, maintainable component boundaries, tests, and documentation. Before submitting a substantial feature, open an issue describing the user problem, proposed behavior, and any data or privacy implications.

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, branch, commit, and pull-request expectations.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for the full terms. Third-party packages retain their own licences; see their respective package metadata and notices.

---

**Vision Space is designed to evolve with its owner.** The code should make that evolution possible without pretending that planned intelligence, synchronization, or integrations already exist.
