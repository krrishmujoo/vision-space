// The knowledge base has its own database rather than new stores inside "vision-space-media".
// Raising the media database's version would lock earlier builds of the app out of a person's
// existing photos and videos if they ever switched back.
export const KNOWLEDGE_DATABASE = {
  name: "vision-space-knowledge",
  migrations: [
    // Version 1
    (db) => {
      const documents = db.createObjectStore("documents", { keyPath: "id" });
      documents.createIndex("hash", "hash", { unique: true });
      // Binary originals are separate so listing documents never loads whole PDFs into memory.
      db.createObjectStore("files", { keyPath: "documentId" });
      const pages = db.createObjectStore("pages", { keyPath: ["documentId", "page"] });
      pages.createIndex("documentId", "documentId");
      const jobs = db.createObjectStore("jobs", { keyPath: "id" });
      jobs.createIndex("documentId", "documentId");
      const facts = db.createObjectStore("facts", { keyPath: "id" });
      facts.createIndex("documentId", "documentId");
      facts.createIndex("memoryId", "memoryId");
      db.createObjectStore("memories", { keyPath: "id" });
      // One row per memory/source pair: this is the many-to-many provenance link.
      const evidence = db.createObjectStore("evidence", { keyPath: "id" });
      evidence.createIndex("memoryId", "memoryId");
      evidence.createIndex("documentId", "documentId");
    }
  ]
};

export const RECORD_VERSION = 1;
