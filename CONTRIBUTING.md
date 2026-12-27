# Contributing to Vision Space

Thank you for considering a contribution. The project is early, so clear problem statements and small, reviewable changes are especially helpful.

## Before starting

- Read the [product vision](docs/PRODUCT_VISION.md) and [architecture](docs/ARCHITECTURE.md).
- Check existing issues and pull requests for overlapping work.
- For substantial changes, open an issue first and describe the user problem, proposed behavior, and any privacy or data-model impact.
- Avoid adding a feature only because it is easy to implement. It should support the product's visual-first, user-controlled philosophy.

## Local setup

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
npm run preview
```

## Contribution expectations

- Keep the vision canvas primary; the companion should remain optional and discreet.
- Preserve direct editing and low-friction content management.
- Avoid introducing unnecessary dashboards, gamification, or always-on collection.
- Do not add real user data, credentials, tokens, or personal screenshots to the repository.
- Keep feature claims in the README aligned with what is implemented.
- Update documentation when behavior, architecture, setup, or privacy boundaries change.
- Include tests for new domain behavior as the test suite is introduced.
- Consider keyboard navigation, screen-reader labels, responsive layout, and reduced motion.

## Pull requests

A useful pull request includes:

1. The problem it addresses.
2. The design or architecture decision and why it was chosen.
3. A concise summary of implementation details.
4. How it was tested, including browser and device where relevant.
5. Screenshots or a short recording for visual changes.
6. Known limitations or follow-up work.

Keep pull requests focused. Avoid bundling unrelated refactors with feature work.

## Commit messages

Use short, descriptive messages. A lightweight convention is encouraged:

- `feat: add section image controls`
- `fix: restore archived memories correctly`
- `docs: clarify local persistence boundaries`
- `refactor: separate goal domain operations`
- `test: cover archive restore flow`

This convention is guidance, not a release requirement.
