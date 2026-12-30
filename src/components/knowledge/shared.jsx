import React, { useEffect, useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import { CATEGORIES, TEMPORAL } from "../../knowledge/categories.js";
import { getDocument, getDocumentFile, getPages } from "../../knowledge/knowledgeStore.js";
import { normalize, normalizeWithMap } from "../../knowledge/text.js";

export function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return (bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1) + " " + units[index];
}
export const plural = (count, one, many = one + "s") => `${count} ${count === 1 ? one : many}`;
export const pageLabel = (from, to) => (from === to ? `page ${from}` : `pages ${from}–${to}`);

export function Dialog({ eyebrow, title, onClose, wide = false, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") { close.current(); return; }
      if (event.key !== "Tab") return;
      const items = [...ref.current.querySelectorAll("button, input, select, textarea, a[href]")].filter((item) => !item.disabled);
      if (!items.length) return;
      if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === ref.current)) { event.preventDefault(); items[items.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, []);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={"modal kn-dialog" + (wide ? " kn-dialog-wide" : "")} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="modal-head"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
        {children}
      </section>
    </div>
  );
}

export function EntryEditor({ entry, onSave, onCancel, saveLabel = "Save changes" }) {
  const [draft, setDraft] = useState({ title: entry.title, content: entry.content, category: entry.category, temporal: entry.temporal, date: entry.date || "" });
  const [error, setError] = useState("");
  const set = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    try { await onSave(draft); } catch (reason) { setError(reason.message); }
  }
  return (
    <form className="edit-form kn-editor" onSubmit={submit}>
      <label>Title<input value={draft.title} onChange={set("title")} maxLength={120} autoFocus/></label>
      <label>What should be remembered<textarea rows="3" value={draft.content} onChange={set("content")} maxLength={700}/></label>
      <div className="kn-editor-row">
        <label>Category<select value={draft.category} onChange={set("category")}>{CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
        <label>Time<select value={draft.temporal} onChange={set("temporal")}>{Object.entries(TEMPORAL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Date or period<input value={draft.date} onChange={set("date")} maxLength={40} placeholder="If known"/></label>
      </div>
      {error && <p className="kn-alert" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button-quiet" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">{saveLabel}</button></div>
    </form>
  );
}

function highlight(text, excerpt) {
  const needle = normalize(excerpt);
  const source = normalizeWithMap(text);
  const at = needle ? source.text.indexOf(needle) : -1;
  if (at < 0) return text;
  const start = source.map[at];
  const end = source.map[at + needle.length - 1] + 1;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

/** Shows an excerpt inside the page it came from. */
export function SourceViewer({ source, onClose }) {
  const [state, setState] = useState({ loading: true });
  const [fileUrl, setFileUrl] = useState("");
  useEffect(() => {
    let active = true;
    let url = "";
    (async () => {
      const [document, pages, blob] = await Promise.all([getDocument(source.documentId), getPages(source.documentId, Math.max(1, source.pageStart - 1), source.pageEnd + 1), getDocumentFile(source.documentId)]);
      if (!active) return;
      setState({ document, pages });
      // The type is fixed to PDF so the browser never renders a stored file as a web page.
      if (blob) { url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" })); setFileUrl(url); }
    })().catch((error) => active && setState({ error: error.message }));
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [source.documentId, source.pageStart, source.pageEnd]);
  return (
    <Dialog wide eyebrow={`SOURCE / ${pageLabel(source.pageStart, source.pageEnd).toUpperCase()}`} title={state.document?.name || "Original context"} onClose={onClose}>
      {state.loading && <p className="kn-muted">Opening the page…</p>}
      {(state.error || (!state.loading && !state.document)) && <p className="kn-alert">{state.error || "The source document is no longer stored in this browser."}</p>}
      {state.pages?.map((page) => (
        <section className="kn-page" key={page.page}>
          <span className="eyebrow">PAGE {page.page}{page.method === "ocr" ? " · READ BY LOCAL OCR" : ""}</span>
          <p>{page.text ? highlight(page.text, source.excerpt) : "No text on this page."}</p>
        </section>
      ))}
      {fileUrl && <div className="modal-actions"><a className="button-quiet kn-link-button" href={`${fileUrl}#page=${source.pageStart}`} target="_blank" rel="noreferrer"><FileText size={14}/> Open original PDF</a></div>}
    </Dialog>
  );
}
