import React, { useEffect, useRef, useState } from "react";
import { FileText, FileUp, LoaderCircle, RefreshCw, RotateCcw, ScanText, Square, Trash2 } from "lucide-react";
import { KNOWLEDGE_LIMITS } from "../../knowledge/config.js";
import { ACTIVE_STATUSES, importEngine } from "../../knowledge/importEngine.js";
import { getDeletionImpact } from "../../knowledge/knowledgeStore.js";
import { Dialog, formatBytes, plural } from "./shared.jsx";

const STATUS = {
  queued: "Waiting its turn",
  extracting: "Reading pages",
  ocr: "Reading scanned pages",
  analysing: "Finding facts",
  ready: "Ready to review",
  partial: "Partly analysed",
  "needs-ocr": "Scanned document",
  "waiting-ai": "Waiting for local AI",
  interrupted: "Paused",
  cancelled: "Cancelled",
  failed: "Could not be read",
  "no-text": "Nothing to read"
};

function DropZone({ onFiles }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const drop = (event) => { event.preventDefault(); setOver(false); onFiles([...event.dataTransfer.files]); };
  return (
    <div className={"kn-drop" + (over ? " is-over" : "")} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false); }} onDrop={drop}>
      <FileUp size={30} aria-hidden="true"/>
      <h2>Drop PDFs here</h2>
      <p>CVs, transcripts, journals, project notes. Up to {Math.round(KNOWLEDGE_LIMITS.maxFileBytes / 1048576)} MB and {KNOWLEDGE_LIMITS.maxPages} pages each.</p>
      <button className="button-primary" type="button" onClick={() => input.current?.click()}>Browse files</button>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden aria-label="Choose PDF files" onChange={(event) => { onFiles([...event.target.files]); event.target.value = ""; }}/>
    </div>
  );
}

function Progress({ progress }) {
  if (!progress) return null;
  const { done, total, stage } = progress;
  const unit = stage === "analysing" ? "section" : "page";
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="kn-progress">
      <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Import progress"><i style={{ width: `${percent}%` }}/></div>
      <small>{Math.floor(done)} of {plural(total, unit)}</small>
    </div>
  );
}

function DeleteDialog({ document, onClose, onDeleted }) {
  const [impact, setImpact] = useState(null);
  const [doomed, setDoomed] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { getDeletionImpact(document.id).then(setImpact, (reason) => setError(reason.message)); }, [document.id]);
  const toggle = (id) => setDoomed((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  async function confirm() {
    setBusy(true);
    try { await importEngine.remove(document.id, { deleteMemoryIds: [...doomed] }); onDeleted(doomed.size); } catch (reason) { setError(reason.message); setBusy(false); }
  }
  const only = impact?.onlySource || [];
  return (
    <Dialog eyebrow="DELETE DOCUMENT" title={document.name} onClose={onClose}>
      <p className="kn-body">This removes the PDF, its extracted text and any facts you have not approved. It cannot be undone.</p>
      {only.length > 0 && <>
        <p className="kn-body"><strong>{plural(only.length, "memory", "memories")} came only from this document.</strong> Tick any you want to delete with it. The rest are kept, marked as having no stored source.</p>
        <button type="button" className="text-link" onClick={() => setDoomed(doomed.size === only.length ? new Set() : new Set(only.map((memory) => memory.id)))}>{doomed.size === only.length ? "Keep all" : "Tick all"}</button>
        <ul className="kn-impact">{only.map((memory) => <li key={memory.id}><label><input type="checkbox" checked={doomed.has(memory.id)} onChange={() => toggle(memory.id)}/><span><strong>{memory.title}</strong>{memory.content}</span></label></li>)}</ul>
      </>}
      {impact?.alsoElsewhere.length > 0 && <p className="kn-body">{plural(impact.alsoElsewhere.length, "memory is", "memories are")} also supported by another document and will stay.</p>}
      {error && <p className="kn-alert" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button-quiet" onClick={onClose}>Keep document</button><button className="button-primary kn-danger" onClick={confirm} disabled={!impact || busy}><Trash2 size={14}/> {doomed.size ? `Delete document and ${plural(doomed.size, "memory", "memories")}` : "Delete document"}</button></div>
    </Dialog>
  );
}

function DocumentRow({ document, stats, progress, onReview, onDelete }) {
  const active = ACTIVE_STATUSES.has(document.status);
  const canRetry = ["failed", "cancelled", "interrupted", "waiting-ai", "partial"].includes(document.status) && document.error?.code !== "ENCRYPTED" && document.error?.code !== "TOO_MANY_PAGES";
  const unread = stats.unread;
  return (
    <article className="kn-document" data-status={document.status}>
      <FileText size={22} aria-hidden="true"/>
      <div className="kn-document-main">
        <h3>{document.name}</h3>
        <p className="kn-meta">{formatBytes(document.size)}{document.pageCount ? ` · ${plural(document.pageCount, "page")}` : ""} · added {new Date(document.createdAt).toLocaleDateString()}</p>
        <p className="kn-status">{active && <LoaderCircle size={13} className="kn-spin" aria-hidden="true"/>}<strong>{STATUS[document.status] || document.status}</strong>{stats.pending > 0 && ` · ${plural(stats.pending, "fact")} to review`}{document.status === "ready" && stats.total === 0 && " · no personal facts found"}</p>
        {active && <Progress progress={progress}/>}
        {document.error?.message && <p className={document.status === "failed" || document.status === "no-text" ? "kn-alert" : "kn-note"}>{document.error.message}</p>}
        {document.status === "waiting-ai" && <p className="kn-note">The extracted text is saved, so nothing has to be read again.</p>}
        {document.status === "needs-ocr" && <p className="kn-note">These pages are images. OCR reads them on this device and can take several seconds a page.</p>}
        {!active && document.status !== "needs-ocr" && unread > 0 && <p className="kn-note">{plural(unread, "scanned page has", "scanned pages have")} not been read and {unread === 1 ? "is" : "are"} not included.</p>}
      </div>
      <div className="kn-document-actions">
        {stats.total > 0 && <button className="button-primary" onClick={onReview}>{stats.pending ? "Review facts" : "View facts"}</button>}
        {!active && unread > 0 && <button className={document.status === "needs-ocr" ? "button-primary" : "quiet-action"} onClick={() => importEngine.startOcr(document.id)}><ScanText size={14}/> Read with OCR</button>}
        {canRetry && <button className="quiet-action" onClick={() => importEngine.retry(document.id)}><RotateCcw size={14}/> {document.status === "interrupted" || document.status === "cancelled" ? "Continue" : "Retry"}</button>}
        {document.status === "ready" && <button className="quiet-action" onClick={() => importEngine.analyseAgain(document.id)} title="Replaces facts you have not decided on"><RefreshCw size={14}/> Analyse again</button>}
        {active && <button className="quiet-action" onClick={() => importEngine.cancel(document.id)}><Square size={12}/> Cancel</button>}
        <button className="icon-btn" onClick={onDelete} aria-label={`Delete ${document.name}`} title="Delete document"><Trash2 size={16}/></button>
      </div>
    </article>
  );
}

export default function DocumentsView({ documents, facts, progress, onReview, notify }) {
  const [notices, setNotices] = useState([]);
  const [deleting, setDeleting] = useState(null);
  async function addFiles(files) {
    if (!files.length) return;
    setNotices((await importEngine.addFiles(files)).filter((result) => result.outcome !== "added"));
  }
  const statsFor = (document) => {
    const own = facts.filter((fact) => fact.documentId === document.id);
    return { total: own.length, pending: own.filter((fact) => fact.status === "pending").length, unread: document.unreadPages || 0 };
  };
  return (
    <>
      <DropZone onFiles={addFiles}/>
      {notices.length > 0 && <ul className="kn-notices" role="status">{notices.map((notice, index) => <li key={index}><strong>{notice.name}</strong> {notice.message}</li>)}</ul>}
      <div className="kn-documents" aria-live="polite">
        {documents.map((document) => <DocumentRow key={document.id} document={document} stats={statsFor(document)} progress={progress[document.id]} onReview={() => onReview(document.id)} onDelete={() => setDeleting(document)}/>)}
      </div>
      {deleting && <DeleteDialog document={deleting} onClose={() => setDeleting(null)} onDeleted={(count) => { setDeleting(null); notify(count ? `Document and ${plural(count, "memory", "memories")} deleted.` : "Document deleted."); }}/>}
    </>
  );
}
