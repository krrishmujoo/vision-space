# Changelog

Notable changes to Vision Space are documented here.

## 0.2.0 — Expressive chapter interactions

- Make vision chapters open into an expanded, responsive chapter surface.
- Keep chapter editing in the existing contextual editor so each chapter has one source of truth.
- Add restrained card entrance, hover-lift, ambient artwork, and overlay motion.
- Respect the operating system's reduced-motion preference.
- Document the distinction between web chapter surfaces and future native iOS/macOS widgets.
- Keep persistence local-first; cloud sync, AI, connected sources, and native widgets remain future work.

## 0.1.0 — Initial public prototype

- Introduce the local-first vision, journey, and archive experience.
- Add contextual editing, local persistence, import/export, responsive navigation, and light/dark appearance.
- Publish product philosophy, architecture, security boundaries, and contribution guidance.


## 0.3.0 — Local media, local AI and optional cloud snapshots

- Add a browser IndexedDB media studio for photos, videos, audio and PDFs.
- Add a local Ollama companion bridge bound to loopback; default model is Qwen3 1.7B.
- Add optional manual Supabase workspace push/restore with user-scoped RLS.
- Add workspace snapshot and media metadata tables to the SQL schema.
- Keep media binaries local and exclude them from JSON workspace backups.
- Add setup and privacy documentation; no API keys or service credentials are committed.

## 0.4.0 — Personal knowledge importer

- Import PDFs, read them locally, and review facts found by a local model before anything is remembered.
- Add optional local OCR for scanned pages, with all files served by the app.
- Keep every approved memory linked to its document, page and passage, including when documents are deleted.
- Warn about duplicates, conflicts and possible secrets.
- Give the companion retrieval over approved knowledge, with cited sources. Images on vision chapters no longer make its requests too large.
- Show approved facts beside the matching area of the personal profile.
- Keep the current profile when restoring a backup made before profiles existed.
- Add unit, integration and end-to-end tests. Node.js 22.13 or newer is now required.
- Give the public and private copies separate, fixed ports so that they never share browser data, and make the AI bridge address and its allowed origins configurable.
