# Testing and quality checks

## Current status

v0.1 has no automated test suite yet. The checklist below is a manual smoke-test plan for the current prototype. Automated coverage is a Phase 0.2 deliverable.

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
