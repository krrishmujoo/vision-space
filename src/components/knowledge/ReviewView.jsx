import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy, Eye, GitCompareArrows, Pencil, RotateCcw, Search, ShieldAlert, X } from "lucide-react";
import { BASIS, CATEGORIES, TEMPORAL } from "../../knowledge/categories.js";
import { findRelations, indexForComparison } from "../../knowledge/compare.js";
import { importEngine } from "../../knowledge/importEngine.js";
import { approveFact, approveFacts, editFact, listJobs, rejectFacts, restoreFacts } from "../../knowledge/knowledgeStore.js";
import { maskSensitive, needsIndividualReview } from "../../knowledge/sensitive.js";
import { EntryEditor, SourceViewer, pageLabel, plural } from "./shared.jsx";

const PAGE_SIZE = 25;
const FLAG_TEXT = {
  "approximate-quote": "The model paraphrased this passage. Compare it with the source.",
  "unsupported-detail": "This includes a detail that was not found in the source text.",
  reclassified: "Moved to goals: the source describes a plan, not something completed.",
  "time-adjusted": "The time was corrected to match the wording or dates in the source.",
  ocr: "Read from a scanned page, so check spelling, names and numbers.",
  "instruction-like": "The source text reads like instructions to an AI. Treat it with suspicion."
};

function DocumentSummary({ document, facts, unread }) {
  const [jobs, setJobs] = useState([]);
  useEffect(() => { let active = true; listJobs(document.id).then((items) => active && setJobs(items), () => {}); return () => { active = false; }; }, [document.id, facts]);
  const chunks = jobs.flatMap((job) => job.chunks);
  const failed = chunks.filter((chunk) => chunk.status === "failed");
  const read = new Set(jobs.flatMap((job) => job.pages)).size;
  const discarded = jobs.reduce((sum, job) => sum + job.discarded, 0);
  return (
    <section className="kn-summary" aria-label="Document summary">
      <div><span className="eyebrow">DOCUMENT SUMMARY{document.summary?.length ? " · WRITTEN BY LOCAL AI" : ""}</span><h2>{document.name}</h2>{document.summary?.length ? <p>{document.summary.join(" ")}</p> : null}</div>
      <dl>
        <div><dt>Pages processed</dt><dd>{read} of {document.pageCount}</dd></div>
        <div><dt>Facts discovered</dt><dd>{facts.length}</dd></div>
        <div><dt>Still to review</dt><dd>{facts.filter((fact) => fact.status === "pending").length}</dd></div>
      </dl>
      {(failed.length > 0 || unread > 0 || discarded > 0) && <p className="kn-note">
        {failed.length > 0 && `${plural(failed.length, "section")} (${failed.map((chunk) => pageLabel(chunk.pageStart, chunk.pageEnd)).join(", ")}) could not be analysed. `}
        {unread > 0 && `${plural(unread, "scanned page")} not read. `}
        {discarded > 0 && `${plural(discarded, "finding")} discarded because the document did not support ${discarded === 1 ? "it" : "them"}.`}
      </p>}
    </section>
  );
}

function FactCard({ fact, document, relations, selected, onSelect, act, onSource }) {
  const [editing, setEditing] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const pending = fact.status === "pending";
  const sensitive = fact.sensitive.length > 0;
  const show = (value) => (sensitive && !revealed ? maskSensitive(value) : value);
  const duplicate = relations?.duplicates.find((item) => item.kind === "memory");
  const twin = relations?.duplicates.find((item) => item.kind === "fact");
  const source = fact.sources[0];
  const approve = (options = {}) => act(() => approveFact(fact.id, { allowSensitive: confirmed, ...options }), options.mergeInto ? "Added as another source." : "Approved. Your companion can now use this.");

  if (editing) return <article className="kn-fact"><EntryEditor entry={fact} onCancel={() => setEditing(false)} onSave={async (draft) => { await editFact(fact.id, draft); setEditing(false); importEngine.notify(); }}/></article>;
  return (
    <article className={"kn-fact" + (selected ? " is-selected" : "")} data-fact-status={fact.status}>
      <header>
        {pending && <input type="checkbox" checked={selected} disabled={needsIndividualReview(fact)} onChange={onSelect} aria-label={`Select ${show(fact.title)}`} title={needsIndividualReview(fact) ? "Review this one on its own" : undefined}/>}
        {pending
          ? <select aria-label={`Category for ${show(fact.title)}`} value={fact.category} onChange={(event) => act(() => editFact(fact.id, { category: event.target.value }))}>{CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select>
          : <span className="kn-tag">{CATEGORIES.find((category) => category.id === fact.category)?.label}</span>}
        <span className={"kn-tag kn-time-" + fact.temporal}>{TEMPORAL[fact.temporal]}</span>
        <span className="kn-tag">{BASIS[fact.basis]}</span>
        <span className={"kn-confidence kn-confidence-" + fact.confidence}><i/><i/><i/> {fact.confidence} confidence</span>
      </header>
      <h3>{show(fact.title)}</h3>
      <p className="kn-content">{show(fact.content)}{fact.date && !fact.content.includes(fact.date) && <em> ({fact.date})</em>}</p>
      <blockquote>{show(source.excerpt)}</blockquote>
      <p className="kn-meta">
        {document?.name || "Deleted document"}, {fact.sources.map((item) => pageLabel(item.pageStart, item.pageEnd)).filter((label, index, all) => all.indexOf(label) === index).join(", ")}{fact.edited && " · edited by you"}
        {document && <button className="text-link" onClick={() => onSource({ ...source, documentId: fact.documentId })}><Eye size={13}/> See in context</button>}
      </p>

      {sensitive && pending && <div className="kn-warning"><ShieldAlert size={16} aria-hidden="true"/><div>
        <p>Possible {fact.sensitive.map((entry) => entry.label).join(", ")}. Reject it, or edit it to remove the private part.</p>
        <button className="text-link" onClick={() => setRevealed(!revealed)}>{revealed ? "Hide" : "Show"} hidden text</button>
        <label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}/> I have checked this and still want my companion to remember it</label>
      </div></div>}
      {pending && relations?.conflicts.map((item) => <div className="kn-warning" key={item.id}><GitCompareArrows size={16} aria-hidden="true"/><p><strong>May conflict with {item.kind === "memory" ? "an approved memory" : "another finding"}:</strong> {maskSensitive(item.content)} <span className="kn-muted">({TEMPORAL[item.temporal].toLowerCase()})</span></p></div>)}
      {pending && (duplicate || twin) && <div className="kn-warning kn-warning-soft"><Copy size={16} aria-hidden="true"/><p><strong>{duplicate ? "Already in your knowledge base:" : "Very similar to another finding:"}</strong> {maskSensitive((duplicate || twin).content)}</p></div>}
      {fact.flags.map((flag) => FLAG_TEXT[flag] && <p className="kn-note" key={flag}>{FLAG_TEXT[flag]}</p>)}

      <footer>
        {pending && <>
          {duplicate && <button className="button-primary" disabled={sensitive && !confirmed} onClick={() => approve({ mergeInto: duplicate.id })}><Check size={14}/> Add as another source</button>}
          <button className={duplicate ? "quiet-action" : "button-primary"} disabled={sensitive && !confirmed} onClick={() => approve()}><Check size={14}/> {duplicate ? "Approve separately" : "Approve"}</button>
          <button className="quiet-action" onClick={() => setEditing(true)}><Pencil size={13}/> Edit</button>
          <button className="quiet-action" onClick={() => act(() => rejectFacts([fact.id]), "Rejected. It will not be remembered.")}><X size={14}/> Reject</button>
        </>}
        {fact.status === "approved" && <span className="kn-muted"><Check size={13}/> In your knowledge base</span>}
        {fact.status === "rejected" && <><span className="kn-muted">Rejected. Your companion cannot see this.</span><button className="quiet-action" onClick={() => act(() => restoreFacts([fact.id]), "Moved back to review.")}><RotateCcw size={13}/> Review again</button></>}
      </footer>
    </article>
  );
}

export default function ReviewView({ documents, facts, memories, documentId, onDocument, notify }) {
  const [status, setStatus] = useState("pending");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [source, setSource] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const documentsById = useMemo(() => new Map(documents.map((document) => [document.id, document])), [documents]);
  const inDocument = useMemo(() => facts.filter((fact) => !documentId || fact.documentId === documentId), [facts, documentId]);
  const inStatus = inDocument.filter((fact) => fact.status === status);
  const query = search.trim().toLowerCase();
  const visible = inStatus.filter((fact) => (!category || fact.category === category)
    && (!query || `${fact.title} ${fact.content} ${fact.date} ${fact.sources.map((item) => item.excerpt).join(" ")}`.toLowerCase().includes(query)));
  const shown = visible.slice(0, limit);
  const candidates = useMemo(() => [
    ...indexForComparison(memories.map((memory) => ({ ...memory, kind: "memory" }))),
    ...indexForComparison(facts.filter((fact) => fact.status === "pending").map((fact) => ({ ...fact, kind: "fact" })))
  ], [facts, memories]);
  const relationsFor = (fact) => findRelations(fact, candidates.filter((candidate) => candidate.item.id !== fact.id));

  useEffect(() => { setLimit(PAGE_SIZE); setSelected(new Set()); }, [status, category, query, documentId]);
  const chosen = visible.filter((fact) => selected.has(fact.id));
  const selectable = visible.filter((fact) => !needsIndividualReview(fact));
  const toggle = (id) => setSelected((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });

  async function act(operation, message) {
    if (busy) return;
    setError(""); setBusy(true);
    try { const result = await operation(); if (message) notify(typeof message === "function" ? message(result) : message); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); importEngine.notify(); }
  }
  function approveSelected() {
    const conflicting = chosen.filter((fact) => relationsFor(fact).conflicts.length).length;
    if (conflicting && !window.confirm(`${plural(conflicting, "selected fact")} may conflict with something else. Approve anyway?`)) return;
    act(() => approveFacts(chosen.map((fact) => fact.id)), (counts) => `${plural(counts.created, "fact")} approved${counts.merged ? `, ${counts.merged} added as sources to existing memories` : ""}.`);
    setSelected(new Set());
  }

  const current = documentsById.get(documentId);
  const count = (value) => inDocument.filter((fact) => fact.status === value).length;
  return (
    <>
      <div className="kn-toolbar">
        <label className="media-search"><Search size={15}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search extracted information" aria-label="Search extracted information"/></label>
        <select aria-label="Document" value={documentId} onChange={(event) => onDocument(event.target.value)}><option value="">All documents</option>{documents.map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}</select>
        <select aria-label="Review status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="pending">To review ({count("pending")})</option><option value="approved">Approved ({count("approved")})</option><option value="rejected">Rejected ({count("rejected")})</option></select>
      </div>
      {current && <DocumentSummary document={current} facts={inDocument} unread={current.unreadPages || 0}/>}
      {inStatus.length > 0 && <div className="kn-chips" role="group" aria-label="Filter by category">
        <button aria-pressed={!category} onClick={() => setCategory("")}>All {inStatus.length}</button>
        {CATEGORIES.map((item) => { const total = inStatus.filter((fact) => fact.category === item.id).length; return total || category === item.id ? <button key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(category === item.id ? "" : item.id)}>{item.label} {total}</button> : null; })}
      </div>}
      {status === "pending" && visible.length > 0 && <div className="kn-bulk">
        <label><input type="checkbox" checked={selectable.length > 0 && chosen.length === selectable.length} disabled={!selectable.length} onChange={(event) => setSelected(event.target.checked ? new Set(selectable.map((fact) => fact.id)) : new Set())}/> {chosen.length ? `${chosen.length} selected` : `Select all ${selectable.length}`}</label>
        <button className="button-primary" disabled={!chosen.length || busy} onClick={approveSelected}><Check size={14}/> Approve selected</button>
        <button className="quiet-action" disabled={!chosen.length || busy} onClick={() => { act(() => rejectFacts(chosen.map((fact) => fact.id)), (total) => `${plural(total, "fact")} rejected.`); setSelected(new Set()); }}><X size={14}/> Reject selected</button>
      </div>}
      {error && <p className="kn-alert" role="alert">{error}</p>}
      <div className="kn-facts">{shown.map((fact) => <FactCard key={fact.id} fact={fact} document={documentsById.get(fact.documentId)} relations={fact.status === "pending" ? relationsFor(fact) : null} selected={selected.has(fact.id)} onSelect={() => toggle(fact.id)} act={act} onSource={setSource}/>)}</div>
      {visible.length > limit && <button className="button-quiet" onClick={() => setLimit(limit + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, visible.length - limit)} more</button>}
      {!visible.length && <div className="kn-empty"><h2>{query || category ? "Nothing matches." : status === "pending" ? "Nothing waiting for review." : `No ${status} facts.`}</h2><p>{query || category ? "Try another search or category." : status === "pending" ? "Facts found in your documents appear here before anything is remembered." : "Decisions you make in review are listed here."}</p></div>}
      {source && <SourceViewer source={source} onClose={() => setSource(null)}/>}
    </>
  );
}
