import React, { useEffect, useState, useSyncExternalStore } from "react";
import { LockKeyhole } from "lucide-react";
import { importEngine } from "../knowledge/importEngine.js";
import { listDocuments, listFacts, listMemories } from "../knowledge/knowledgeStore.js";
import DocumentsView from "./knowledge/DocumentsView.jsx";
import KnowledgeBaseView from "./knowledge/KnowledgeBaseView.jsx";
import ReviewView from "./knowledge/ReviewView.jsx";

async function loadAll() {
  const [documents, facts, memories] = await Promise.all([listDocuments(), listFacts(), listMemories()]);
  return { documents, facts, memories };
}

export default function KnowledgeStudio({ notify }) {
  const { revision, progress } = useSyncExternalStore(importEngine.subscribe, importEngine.getSnapshot);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("documents");
  const [documentId, setDocumentId] = useState("");

  useEffect(() => {
    let active = true;
    // Collapses bursts of updates while a document is being processed into one reload.
    const timer = setTimeout(() => loadAll().then((next) => { if (active) { setData(next); setError(""); } }, (reason) => active && setError(reason.message)), 60);
    return () => { active = false; clearTimeout(timer); };
  }, [revision]);
  useEffect(() => { if (data && documentId && !data.documents.some((document) => document.id === documentId)) setDocumentId(""); }, [data, documentId]);

  const pending = data?.facts.filter((fact) => fact.status === "pending").length || 0;
  const tabs = [["documents", "Documents", data?.documents.length || 0], ["review", "Review", pending], ["knowledge", "Knowledge base", data?.memories.length || 0]];
  return (
    <div className="page kn-studio">
      <div className="page-intro"><span className="eyebrow">DOCUMENTS INTO MEMORY</span><h1>Import your <em>knowledge.</em></h1><p>Add documents you already have. Vision Space finds the facts, and you decide what is worth remembering.</p></div>
      <div className="media-storage-note"><LockKeyhole size={15}/><span>Reading, OCR and AI all run on this device. Documents and knowledge stay in this browser and are not part of cloud sync or the JSON backup.</span></div>
      <nav className="kn-tabs" aria-label="Knowledge sections">{tabs.map(([id, label, count]) => <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}>{label}{count > 0 && <span>{count}</span>}</button>)}</nav>
      {error && <p className="kn-alert" role="alert">{error}</p>}
      {data && view === "documents" && <DocumentsView {...data} progress={progress} notify={notify} onReview={(id) => { setDocumentId(id); setView("review"); }}/>}
      {data && view === "review" && <ReviewView {...data} documentId={documentId} onDocument={setDocumentId} notify={notify}/>}
      {data && view === "knowledge" && <KnowledgeBaseView memories={data.memories} notify={notify}/>}
    </div>
  );
}
