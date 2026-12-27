# Personal knowledge importer

The importer turns PDFs a person already has into facts they have reviewed, stored in their browser and available to the local companion. This document explains how it works and where to extend it.

## The rule everything follows

A model's output is a suggestion. Nothing becomes knowledge until the person approves it, and the companion can read approved knowledge only. The two live in different object stores, so a rejected or unreviewed fact cannot reach a prompt by accident.

## Pipeline

```mermaid
flowchart TD
  File[PDF] --> Check[Signature, size and SHA-256 duplicate check]
  Check --> Text[PDF.js: text page by page]
  Text -->|page has no usable text| Ask[Wait for the user to start OCR]
  Ask --> OCR[Tesseract, one page at a time]
  Text --> Chunks[Overlapping chunks stored as page offsets]
  OCR --> Chunks
  Chunks --> Model[Bridge: Ollama with a JSON schema]
  Model --> Validate[Validate, retry or split]
  Validate --> Ground[Find the quote in the real text]
  Ground -->|not found| Drop[Discard and count]
  Ground --> Merge[Merge repeats as extra evidence]
  Merge --> Review[Review: approve, edit, reject]
  Review --> Memory[(Memories and evidence)]
  Memory --> Retrieval[Retrieve records for each question]
  Retrieval --> Companion[Local companion, with sources]
```

| Module | Responsibility |
|---|---|
| `src/knowledge/config.js` | All limits and paths. |
| `src/knowledge/pdf.js` | File validation, hashing, PDF.js extraction, page classification. |
| `src/knowledge/ocr.js` | Page rendering and Tesseract, with injectable engine and renderer. |
| `src/knowledge/chunking.js` | Splits pages into chunks and halves a chunk that is too much for the model. |
| `src/knowledge/prompt.js`, `schema.js` | Extraction prompt, output schema, validation and salvage. |
| `src/knowledge/grounding.js` | Checks each finding against the source text. |
| `src/knowledge/sensitive.js` | Detects and masks secrets; spots instruction-like text. |
| `src/knowledge/compare.js` | Duplicate and conflict detection, merging. |
| `src/knowledge/pipeline.js` | One chunk from model call to grounded findings. |
| `src/knowledge/importEngine.js` | Queue, status, cancel, retry, resume. No React. |
| `src/knowledge/knowledgeStore.js`, `database.js` | Every read and write, with migrations. |
| `src/knowledge/retrieval.js` | Companion corpus, search, context budget, citations. |
| `src/components/knowledge/` | Interface. |
| `server/local-ai.mjs` | Loopback bridge: `/api/health`, `/api/chat`, `/api/extract`. |

## Extraction

PDF.js runs in its own worker. Its version matters: releases before 6.2.108 have a published vulnerability that lets a malicious PDF run code ([GHSA-hq66-cqwq-w95j](https://github.com/advisories/GHSA-hq66-cqwq-w95j)). Do not downgrade below that.

Each page is recorded as `text`, `scanned`, `blank`, `error`, `ocr` or `ocr-failed`. A document with only scanned pages stops at `needs-ocr`. A mixed document continues with its readable pages and says how many were not read.

### OCR

OCR starts only when the user asks. `scripts/sync-vendor.mjs` copies the Tesseract worker, engine and language data into `public/vendor`, because the library otherwise downloads them from a public CDN. Results with too little text or under 45% confidence are recorded as failures and are never analysed. Facts from OCR pages carry a note and lower confidence.

To add a language, install its data package and set `VITE_KNOWLEDGE_OCR_LANGUAGE`, for example:

```bash
npm install @tesseract.js-data/fra
```

Then put `VITE_KNOWLEDGE_OCR_LANGUAGE=eng+fra` in `.env.local`.

## Local AI

Chunks are about 1,500 characters with 200 characters of overlap. Qwen3 1.7B skims longer sections and misses facts. The bridge asks Ollama for structured output at low temperature with reasoning turned off.

- **Malformed replies** are retried once, then the chunk is split in half, up to twice.
- **Replies that are cut off** cause a split, so a partial answer is not treated as complete.
- **A chunk that still fails** is marked failed. The document shows `partial` and only those sections are retried.
- **Ollama or the bridge being unavailable** pauses the document at `waiting-ai` with its text saved.

A chunk's findings and its progress are written in one transaction, so an interrupted import resumes without repeating or losing a section.

### Checks applied to every finding

The model's claims are tested in code, because a small model will sometimes invent things.

- The quote must exist in the section. Near matches are accepted only when at least 75% of its meaningful words and all of its numbers are present, and are flagged. Otherwise the finding is discarded.
- The page number comes from where the quote was found, not from the model.
- A date that is not in the text is removed. A number that is not in the text is flagged and set to low confidence.
- "I hope to", "I plan to" and similar wording cannot support an achievement. The fact is moved to goals.
- A dated result the model calls a hope, or a finished degree or job it calls current, is corrected from the dates in the passage.

These checks catch unsupported details. They cannot prove that the model understood a passage, which is why review exists.

## Untrusted documents

Document text can contain instructions aimed at an AI. The defences are:

1. The system prompt lives in the bridge. The browser can send document text but not instructions.
2. Document text is JSON-encoded in a user message, so it cannot imitate the end of its container.
3. The extraction call has no tools and can only return schema-shaped data.
4. Every result goes through grounding and human review. Instruction-like text is flagged and left out of bulk approval.
5. In chat, approved records are sent as data in the user role, never the system role.

## Data model

The database is `vision-space-knowledge`. It is separate from `vision-space-media` because raising that database's version would lock older builds out of a person's existing media. Both use the helper in `src/lib/indexedDb.js`.

| Store | Contents |
|---|---|
| `documents` | Name, size, SHA-256, page count, metadata, status, error. |
| `files` | The original PDF, kept apart so lists stay fast. |
| `pages` | Extracted text by page, with method and status. |
| `jobs` | Chunk offsets and per-chunk progress. |
| `facts` | Suggestions: category, title, content, date, time, basis, confidence, flags, sources, `pending`, `approved` or `rejected`. |
| `memories` | Approved knowledge. |
| `evidence` | One row per memory and source passage: document, pages, excerpt. |

`evidence` is what makes deletion safe. Deleting a document removes its own rows. If another document supports the memory, it stays. If not, the user chooses whether to delete it or keep it with a note that its document is gone.

To change the schema, append a function to `migrations` in `database.js`. Never edit an earlier one.

### Categories

Identity, education, career, projects, skills, interests, goals, achievements, experiences, preferences, current priorities and long-term vision. Each maps to a field in `src/lib/profileSchema.js`. Approved facts appear beside that field in **My profile**, where **Add** appends one to the draft. Existing profile text is never replaced.

## Review

Facts can be approved, edited, recategorised, rejected, searched, and handled in bulk. Bulk approval folds duplicates into the existing memory as another source. Possible secrets are masked, left out of bulk approval, and need an explicit confirmation. Rejections are remembered, so analysing a document again does not bring them back.

Duplicate and conflict warnings are word-based heuristics. They miss paraphrases with no shared vocabulary and sometimes flag facts that are both true.

## Companion retrieval

For each question, `buildCompanionContext`:

1. builds a corpus from approved memories, the profile, goals, reflections and vision chapters;
2. ranks it with BM25 plus category intent, so "achieved professionally" finds career records that share no words with it;
3. keeps up to 12 records within about 6,000 characters, each labelled with its time and source.

The model is asked to cite refs such as `[K1]`. Invented refs are removed, and the interface lists the records cited, or those consulted if none were. Earlier answers that relied on a deleted or edited memory are left out of the conversation history.

To add semantic search, pass `createRetriever` a function returning an object with `search(query, { limit })`. If embeddings load asynchronously, make `search` async and await it in `buildCompanionContext`. Embeddings belong in a new store keyed by memory ID.

## Privacy

- PDF parsing, OCR and AI requests stay on the device. The end-to-end test fails if document processing contacts another host.
- Documents and knowledge are not included in cloud snapshots or the JSON workspace backup. Text added to **My profile** is part of the workspace, so it is included in both.
- Browser storage is not encrypted. Anyone using the same browser profile can read it.
- Storage belongs to an origin, which includes the port. Each copy of Vision Space has its own ports in `instance.config.js`, so two copies on one computer do not share data. `npm run test:isolation` checks this.
- The bridge listens on `127.0.0.1` only. Do not expose it or Ollama to a network without adding authentication.

## Limits

| Setting | Default |
|---|---|
| `VITE_KNOWLEDGE_MAX_FILE_MB` | 50 |
| `VITE_KNOWLEDGE_MAX_PAGES` | 300 |
| `VITE_KNOWLEDGE_CHUNK_CHARACTERS` | 1500 |
| `VITE_KNOWLEDGE_OCR_LANGUAGE` | `eng` |
| `VITE_AI_BRIDGE_URL` | This copy's bridge, from `instance.config.js`. Loopback addresses only. |
| `VISION_AI_PORT` (bridge) | From `instance.config.js` |
| `VISION_AI_ORIGINS` (bridge) | This copy's app at `localhost` and `127.0.0.1`. Exact origins only. |
| `OLLAMA_MODEL` (bridge) | `qwen3:1.7b` |
| `OLLAMA_NUM_CTX` (bridge) | 8192 |
| `OLLAMA_TIMEOUT_MS` (bridge) | 240000 |

Known limitations:

- Extraction quality depends on the model. A larger local model finds more and misclassifies less.
- Long documents need one model call per chunk and can take a long time on a laptop.
- Multi-column layouts and tables may be read in the wrong order.
- Password-protected PDFs must be unlocked first.
- Knowledge can be exported as JSON, but there is no import for that file yet.
- The aspiration, sensitivity and retrieval-intent rules are written for English.
- Sensitive-data detection is pattern-based and will miss some secrets.

## Keeping two repositories in step

The importer is one implementation used by two repositories. After changing it in one, copy the shared files, but not `instance.config.js`. Then run this in either checkout. It also fails if both copies use the same port:

```bash
npm run check:parity -- ../path-to-the-other-checkout
```
