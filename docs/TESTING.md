# Testing and quality checks

## Current status

The knowledge importer, storage layer, local AI bridge and companion retrieval have automated tests. The older vision, journey and archive screens do not, and rely on the manual checklist below.

| Command | What it covers |
|---|---|
| `npm test` | PDF extraction, empty, encrypted, damaged and oversized files, OCR failure and cancellation, chunking, output validation, grounding, duplicates, conflicts, review, IndexedDB, migrations, deletion, profile, retrieval and the bridge. |
| `npm run test:e2e` | The importer journey plus a Companion scrolling regression in Chromium. Covers real PDF.js, OCR, IndexedDB, the local bridge, long chat histories, desktop/mobile drawer scrolling and offline processing. Uses a scripted model. Needs this copy's app and bridge ports free. |
| `npm run test:isolation -- <path>` | Runs this checkout and another together in one browser profile. Checks that profile, reflections, media, documents, approved memories and chat in one never appear in the other, and that each bridge refuses the other app. Needs all four ports free. |
| `npm run check:parity -- <path>` | Optional manual comparison when explicitly synchronizing shared files; independent development may produce differences. |

Both suites use generated, synthetic documents. A scripted model cannot show how well a real one extracts facts, so also check by hand after changing the prompt, the chunk size or the default model:

- [ ] With Ollama running, import a synthetic multi-page CV and compare the facts with the text.
- [ ] Confirm a sentence beginning "I hope to" is filed under goals.
- [ ] Approve a few facts and ask the companion about one approved and one rejected fact.

## Manual smoke checks

### Initial load and persistence

- [ ] Open the app in a clean browser profile; generic starter content appears.
- [ ] Refresh the page; changes remain in the same browser profile.
- [ ] Open the app in a different browser profile; it does not appear to share data.
- [ ] Export a JSON backup and confirm a file is downloaded.
- [ ] Import that backup into a clean profile and confirm sections, goals, memories, and images are restored.
- [ ] Attempt to import invalid JSON; current data remains intact and an error is shown.

### Vision sections

- [ ] Edit a section title, statement, description, and category.
- [ ] Change a section's light/dark tone.
- [ ] Upload an image and confirm it appears in the section.
- [ ] Remove the uploaded image.
- [ ] Archive a section and restore it from the archive.

### Journey

- [ ] Add a direction with a title and category.
- [ ] Edit its title, note, category, and status.
- [ ] Move it up and down in the list.
- [ ] Archive it and restore it.
- [ ] Confirm permanent deletion requires confirmation, where that action is available.

### Archive

- [ ] Add a reflection, achievement, experience, or idea.
- [ ] Confirm it appears in the archive with a date.
- [ ] Archive and restore a memory.

### Responsive and accessibility checks

- [ ] Use the main navigation at desktop width.
- [ ] Use the bottom navigation at a narrow mobile width.
- [ ] Complete primary flows using only a keyboard.
- [ ] Confirm focus indicators are visible.
- [ ] Confirm dialog close behavior and Escape key behavior.
- [ ] Check text contrast in light and dark appearances.
- [ ] Check layout at 320px, 390px, 768px, and desktop widths.

### PWA checks

- [ ] Deploy to HTTPS and confirm the manifest loads.
- [ ] Confirm the service worker registers in a production build.
- [ ] Install on supported desktop browsers.
- [ ] Add to Home Screen on iOS Safari.
- [ ] Verify refresh and offline fallback behavior after a successful first load.

## Automated test plan for Phase 0.2

Prioritize domain behavior over snapshot-heavy UI tests:

1. State schema parsing and version migration.
2. Create/update/archive/restore operations for each record type.
3. Import validation and export round-trip.
4. Image validation and quota-error handling.
5. Keyboard-accessible modal and contextual-menu interactions.
6. Responsive smoke tests for primary navigation and editing.

For the cloud phase, add integration tests for row-level security, cross-user isolation, sync conflicts, revoked sessions, and file access policies.

## Continuous integration

GitHub Actions runs unit tests, a production build, the importer browser suite and the Companion scrolling suite on pushes to `main` and `feature/personal-knowledge-import`, and on pull requests targeting `main`. The public repository runs its own checks without requiring access to the private repository. Shared-file parity is an optional manual comparison when intentionally synchronizing changes. These checks do not merge branches or publish a deployment.
