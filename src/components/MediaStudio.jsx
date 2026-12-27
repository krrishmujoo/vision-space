import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileAudio, FileText, Film, HardDrive, Image as ImageIcon, Play, Plus, Search, Trash2, Upload, X, Download } from "lucide-react";
import { deleteMediaRecord, getMediaBlob, getMediaStorageEstimate, listMedia, saveMediaFile, updateMediaRecord } from "../lib/mediaStore.js";

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return (bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1) + " " + units[index];
}

function MediaCard({ item, onOpen }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    getMediaBlob(item.id).then((blob) => {
      if (!blob || !active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [item.id]);
  return (
    <button className="media-card" onClick={() => onOpen(item)} type="button">
      <span className="media-card-preview">
        {url && item.kind === "image" && <img src={url} alt="" loading="lazy"/>}
        {url && item.kind === "video" && <video src={url} muted playsInline preload="metadata"/>}
        {item.kind === "audio" && <span className="media-placeholder"><FileAudio size={30}/><small>AUDIO</small></span>}
        {item.kind === "document" && <span className="media-placeholder"><FileText size={30}/><small>DOCUMENT</small></span>}
        {item.kind === "file" && <span className="media-placeholder"><HardDrive size={30}/><small>FILE</small></span>}
        {item.kind === "video" && <span className="media-play"><Play size={16} fill="currentColor"/></span>}
        {item.kind === "image" && !url && <span className="media-placeholder"><ImageIcon size={30}/></span>}
      </span>
      <span className="media-card-meta"><strong title={item.title}>{item.title}</strong><small>{item.collection} · {formatBytes(item.size)}</small></span>
    </button>
  );
}

function MediaViewer({ item, onClose, onSave, onDelete }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState(item.title);
  const [caption, setCaption] = useState(item.caption || "");
  const [collection, setCollection] = useState(item.collection || "Unsorted");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    getMediaBlob(item.id).then((blob) => {
      if (!blob || !active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [item.id]);
  return (
    <div className="media-viewer-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="media-viewer" role="dialog" aria-modal="true" aria-label="Media details">
        <header className="media-viewer-head"><span className="eyebrow">PERSONAL MEDIA / {item.kind.toUpperCase()}</span><button className="icon-btn" onClick={onClose} aria-label="Close media viewer"><X size={18}/></button></header>
        <div className="media-viewer-stage">
          {!url && <span className="media-placeholder"><HardDrive size={30}/><small>LOADING FILE</small></span>}
          {url && item.kind === "image" && <img src={url} alt={title}/>}
          {url && item.kind === "video" && <video src={url} controls playsInline preload="metadata"/>}
          {url && item.kind === "audio" && <div className="media-audio-player"><FileAudio size={42}/><audio src={url} controls/></div>}
          {url && item.kind === "document" && <iframe title={title} src={url}/>}
          {url && item.kind === "file" && <a href={url} download={item.originalName}>Download original file</a>}
        </div>
        <form className="media-details" onSubmit={(event) => { event.preventDefault(); onSave(item.id, { title: title.trim() || item.originalName, caption, collection: collection.trim() || "Unsorted" }); }}>
          <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)}/></label>
          <label>Collection<input value={collection} onChange={(event) => setCollection(event.target.value)} placeholder="e.g. New York 2026"/></label>
          <label>Memory or context<textarea rows="2" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Why does this file matter?"/></label>
          <div className="media-detail-actions">
            {url && <a className="button-quiet" href={url} download={item.originalName}><Download size={14}/> Download original</a>}
            <button type="button" className="button-quiet" onClick={() => onDelete(item)}><Trash2 size={14}/> Delete</button>
            <button type="submit" className="button-primary">Save details</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function MediaStudio() {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [usage, setUsage] = useState({ usage: 0, quota: 0, persisted: false });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function refresh() {
    const [nextItems, estimate] = await Promise.all([listMedia(), getMediaStorageEstimate()]);
    setItems(nextItems);
    setUsage(estimate);
    if (selected) setSelected(nextItems.find((item) => item.id === selected.id) || null);
  }

  useEffect(() => { refresh().catch((error) => setMessage(error.message)); }, []);

  async function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy(true); setMessage("");
    let added = 0;
    try {
      try { await navigator.storage?.persist?.(); } catch {}
      for (const file of files) {
        if (!(file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/") || file.type === "application/pdf")) {
          setMessage("Skipped " + file.name + ": choose an image, video, audio file or PDF.");
          continue;
        }
        if (file.size > 250 * 1024 * 1024) {
          setMessage("Skipped " + file.name + ": the current local import limit is 250 MB per file.");
          continue;
        }
        const estimate = await getMediaStorageEstimate();
        if (estimate.quota && estimate.quota - estimate.usage < file.size * 1.15) {
          setMessage("Not enough browser storage is available for " + file.name + ". Free some device storage or remove an unused file.");
          continue;
        }
        await saveMediaFile(file, { title: file.name, collection: "Unsorted" });
        added += 1;
      }
      await refresh();
      if (added) setMessage(added + (added === 1 ? " file added to this device." : " files added to this device."));
    } catch (error) { setMessage(error.message || "The browser could not save that file."); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ""; }
  }

  async function saveDetails(id, patch) {
    await updateMediaRecord(id, patch);
    await refresh();
    setSelected((current) => current ? { ...current, ...patch } : current);
    setMessage("Media details saved locally.");
  }

  async function removeItem(item) {
    if (!window.confirm("Delete this local media file from Vision Space? This cannot be undone.")) return;
    await deleteMediaRecord(item.id);
    setSelected(null);
    await refresh();
    setMessage("Media file deleted from this device.");
  }

  const filtered = useMemo(() => items.filter((item) => {
    const matchesType = filter === "all" || item.kind === filter;
    const text = (item.title + " " + item.collection + " " + (item.caption || "")).toLowerCase();
    return matchesType && text.includes(search.toLowerCase());
  }), [items, filter, search]);
  const totalBytes = items.reduce((sum, item) => sum + item.size, 0);

  return (
    <section className="media-studio">
      <div className="page-intro media-intro"><span className="eyebrow">YOUR PERSONAL COLLECTION</span><h1>Media <em>studio.</em></h1><p>Keep the photographs, films, recordings and documents that give your chapters texture. Your files stay in this browser on this device for now.</p></div>
      <div className="media-toolbar"><div><span className="eyebrow">LOCAL LIBRARY</span><strong>{items.length} {items.length === 1 ? "item" : "items"} · {formatBytes(totalBytes)}</strong></div><button className="button-primary" onClick={() => inputRef.current?.click()} disabled={busy}><Plus size={15}/> {busy ? "Adding files…" : "Add media"}</button><input ref={inputRef} hidden type="file" multiple accept="image/*,video/*,audio/*,application/pdf" onChange={(event) => addFiles(event.target.files)}/></div>
      <div className="media-storage-note"><HardDrive size={15}/><span>Stored locally in IndexedDB · not uploaded to cloud · not included in the JSON workspace backup</span></div>
      <div className="media-filters"><label className="media-search"><Search size={15}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your collection"/></label><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter media"><option value="all">Everything</option><option value="image">Photographs</option><option value="video">Videos</option><option value="audio">Audio</option><option value="document">Documents</option></select></div>
      {message && <p className="media-message" role="status">{message}</p>}
      {filtered.length === 0 ? <div className="media-empty"><div className="empty-orbit"><Film size={34}/></div><h2>{items.length ? "Nothing matches that search." : "A place for your moving images."}</h2><p>{items.length ? "Try another search or choose a different media type." : "Add a video from your Mac, choose photographs from your iPhone library, or keep an audio recording close to the chapter it belongs to."}</p><button className="button-quiet" onClick={() => inputRef.current?.click()}><Upload size={15}/> Choose files</button></div> : <div className="media-grid">{filtered.map((item) => <MediaCard key={item.id} item={item} onOpen={setSelected}/>)}</div>}
      <div className="media-footnote"><span>LOCAL BROWSER STORAGE</span><span>{usage.quota ? formatBytes(usage.usage) + " / " + formatBytes(usage.quota) + " browser storage used" : "Storage estimate unavailable"}</span></div>
      {selected && <MediaViewer item={selected} onClose={() => setSelected(null)} onSave={saveDetails} onDelete={removeItem}/>}
    </section>
  );
}
