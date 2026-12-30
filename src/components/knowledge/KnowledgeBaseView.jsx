import React, { useState } from "react";
import { Download, Eye, Pencil, Search, Trash2 } from "lucide-react";
import { CATEGORIES, TEMPORAL } from "../../knowledge/categories.js";
import { importEngine } from "../../knowledge/importEngine.js";
import { deleteMemory, exportKnowledge, updateMemory } from "../../knowledge/knowledgeStore.js";
import { EntryEditor, SourceViewer, pageLabel, plural } from "./shared.jsx";

function MemoryRow({ memory, onSource, notify }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <article className="kn-fact"><EntryEditor entry={memory} onCancel={() => setEditing(false)} onSave={async (draft) => { await updateMemory(memory.id, draft); setEditing(false); importEngine.notify(); }}/></article>;
  async function remove() {
    if (!window.confirm(`Delete “${memory.title}” from your knowledge base? Your companion will no longer know it.`)) return;
    try { await deleteMemory(memory.id); notify("Memory deleted."); } catch (error) { notify(error.message); }
    importEngine.notify();
  }
  return (
    <article className="kn-memory">
      <div>
        <h3>{memory.title}</h3>
        <p className="kn-content">{memory.content}{memory.date && !memory.content.includes(memory.date) && <em> ({memory.date})</em>}</p>
        <p className="kn-meta"><span className={"kn-tag kn-time-" + memory.temporal}>{TEMPORAL[memory.temporal]}</span>{memory.basis === "interpreted" && <span className="kn-tag">AI interpretation, approved by you</span>}{memory.edited && " Edited by you"}</p>
        <ul className="kn-sources">{memory.sources.map((source) => <li key={source.id}>{source.sourceDeleted
          ? <span className="kn-muted">{source.documentName}, {pageLabel(source.pageStart, source.pageEnd)} (document deleted)</span>
          : <button className="text-link" onClick={() => onSource(source)}><Eye size={13}/> {source.documentName}, {pageLabel(source.pageStart, source.pageEnd)}</button>}</li>)}</ul>
      </div>
      <div className="kn-memory-actions"><button className="icon-btn" onClick={() => setEditing(true)} aria-label={`Edit ${memory.title}`} title="Edit"><Pencil size={15}/></button><button className="icon-btn" onClick={remove} aria-label={`Delete ${memory.title}`} title="Delete"><Trash2 size={15}/></button></div>
    </article>
  );
}

export default function KnowledgeBaseView({ memories, notify }) {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState(null);
  const query = search.trim().toLowerCase();
  const visible = memories.filter((memory) => !query || `${memory.title} ${memory.content} ${memory.date} ${memory.sources.map((item) => item.documentName).join(" ")}`.toLowerCase().includes(query));

  async function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await exportKnowledge(), null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "vision-space-knowledge.json"; anchor.click();
    URL.revokeObjectURL(url);
    notify("Knowledge exported. Treat the file as private.");
  }
  if (!memories.length) return <div className="kn-empty"><h2>Nothing confirmed yet.</h2><p>Facts you approve in review live here, and only these are shared with your companion.</p></div>;
  return (
    <>
      <div className="kn-toolbar">
        <label className="media-search"><Search size={15}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your knowledge" aria-label="Search your knowledge"/></label>
        <button className="quiet-action" onClick={download}><Download size={14}/> Export</button>
      </div>
      {CATEGORIES.map((category) => {
        const items = visible.filter((memory) => memory.category === category.id);
        return items.length ? <section className="kn-category" key={category.id}><header><h2>{category.label}</h2><span className="eyebrow">{plural(items.length, "memory", "memories")}</span></header>{items.map((memory) => <MemoryRow key={memory.id} memory={memory} onSource={setSource} notify={notify}/>)}</section> : null;
      })}
      {!visible.length && <div className="kn-empty"><h2>Nothing matches.</h2><p>Try another search.</p></div>}
      {source && <SourceViewer source={source} onClose={() => setSource(null)}/>}
    </>
  );
}
