# Product and engineering decisions

This document records decisions that shape Vision Space. It is intentionally short and practical: the purpose is to explain why a choice was made, what it costs, and when it should be reconsidered.

## D-001: The vision canvas is the primary experience

**Decision:** The first screen is a visual canvas organized around meaningful areas of life. The companion is a secondary, intentional surface.

**Reasoning:** The product's distinctive purpose is to help a person see direction and meaning across life areas. A chat-first interface would make it feel like a generic AI assistant and hide the product's central visual idea.

**Trade-off:** The canvas may be less efficient than a dense list for users who only want task management. That is acceptable; Vision Space is not intended to replace a task manager.

**Revisit when:** Usability research shows that users cannot find or maintain their important directions through the visual-first structure.

## D-002: Use an organic-futurist editorial visual language

**Decision:** Combine editorial typography, restrained color, warm and dark surfaces, abstract orbital imagery, and generous spacing.

**Reasoning:** The visual identity should feel personal, timeless, and technologically literate without resembling an enterprise analytics dashboard or a generic sci-fi interface.

**Trade-off:** A more art-directed interface requires care with contrast, responsive behavior, and accessibility. Visual expression cannot take priority over readable content or usable controls.

**Revisit when:** Device testing or accessibility review identifies patterns that make content difficult to read or edit.

## D-003: Start with local persistence

**Decision:** v0.1 stores its versioned state in browser `localStorage` and supports JSON export/import.

**Reasoning:** It keeps the first prototype easy to run and lets the team validate the interaction model before adding authentication, backend operations, and synchronization complexity.

**Trade-off:** Data is limited to one browser profile and origin, storage capacity is constrained, and there is no cloud recovery or multi-device sync.

**Revisit when:** The visual and editing flows are stable enough to justify a cloud persistence adapter.

## D-004: Keep domain operations independent from future storage

**Decision:** The next frontend hardening phase will introduce a repository interface between UI/domain behavior and storage implementations.

**Reasoning:** The interface should not need to know whether a record is stored locally or in Supabase. A clear boundary makes migration, testing, and offline behavior easier to reason about.

**Trade-off:** This adds abstraction before multiple adapters exist. It should remain small and based on actual domain operations rather than a generic framework.

**Revisit when:** The first cloud synchronization implementation reveals that the proposed interface does not fit real usage.

## D-005: Supabase is the proposed backend, not a v0.1 dependency

**Decision:** Supabase is the candidate for authentication, Postgres, and object storage in the cloud phase.

**Reasoning:** It provides a cohesive backend foundation while allowing the project to use standard relational data and explicit row-level security.

**Trade-off:** It introduces vendor-specific auth, storage, and deployment details. The app should isolate those details behind repository and service boundaries.

**Revisit when:** Requirements around deployment, data residency, pricing, or provider portability make another backend a better fit.

## D-006: AI suggestions are not confirmed memories

**Decision:** The future companion may identify candidate achievements or patterns, but it must present them for user review before creating confirmed memories.

**Reasoning:** Source activity is incomplete evidence. An email, calendar event, or GitHub event can be ambiguous or misattributed. The user owns the meaning of their own history.

**Trade-off:** A review step makes the system less automatic, but materially improves trust and correction.

**Revisit when:** Never remove user control. The exact review experience may evolve, but inferred events must remain distinguishable from user-confirmed facts.

## D-007: MIT for the public starter

**Decision:** Publish the public starter under the MIT License.

**Reasoning:** The goal is broad reuse, modification, learning, and adoption. MIT is short and permissive and requires downstream redistributions to preserve the copyright and licence notice.

**Trade-off:** People can build proprietary or commercial derivatives without publishing their modifications or contributing them back.

**Revisit when:** The project's goals change toward requiring derivative works to remain under reciprocal open-source terms. A different licence would need to be chosen before making that promise.

## D-008: Only approved facts are knowledge

**Decision:** The importer stores suggestions and approved memories separately, and the companion reads only the second.

**Reasoning:** A small local model makes mistakes. Checking quotes in code removes unsupported claims, but only the person can confirm meaning. This applies D-006 to documents.

**Trade-off:** Importing takes effort after the model finishes. Bulk approval reduces it, except for sensitive facts.

**Revisit when:** Never remove user approval. The review screen can become faster.

## D-009: Keyword retrieval before embeddings

**Decision:** The companion finds records with local keyword ranking and category intent.

**Reasoning:** It needs no second model, is instant for a personal knowledge base, and its results can be explained and tested.

**Trade-off:** It can miss a record that shares neither words nor category with the question.

**Revisit when:** Real questions regularly miss relevant memories. The retriever is a replaceable function.
