import React, { useEffect, useRef, useState } from "react";
import {
  Archive, ArrowDown, ArrowRight, ArrowUp, BookOpen, Check, Compass, Download, UserRound,
  Ellipsis, ImagePlus, Moon, Orbit, Plus, Search, Settings2, Sparkles,
  Sun, Upload, X, Trash2, Film, Cloud
} from "lucide-react";
import MediaStudio from "./components/MediaStudio.jsx";
import CompanionPanel from "./components/CompanionPanel.jsx";
import CloudSyncPanel from "./components/CloudSyncPanel.jsx";
import KnowledgeStudio from "./components/KnowledgeStudio.jsx";
import ProfileStudio from "./components/ProfileStudio.jsx";
import { importEngine } from "./knowledge/importEngine.js";
import { createEmptyProfile, normalizeProfile } from "./lib/profileSchema.js";

const STORAGE_KEY = "vision-space-public-v01";

const seed = {
  version: 1,
  appearance: "light",
  activeTab: "vision",
  sections: [
    { id: "build", number: "01", title: "Build", subtitle: "Make things that matter.", body: "Engineering, AI, meaningful products and a career built on substance.", tone: "dark", image: "", category: "Work & craft" },
    { id: "create", number: "02", title: "Create", subtitle: "Keep making things.", body: "Music, visual storytelling, experimentation and the freedom to create.", tone: "light", image: "", category: "Creative life" },
    { id: "explore", number: "03", title: "Explore", subtitle: "Stay curious about the world.", body: "Places, cultures, experiences and a world beyond the everyday.", tone: "dark", image: "", category: "Experiences" },
    { id: "connect", number: "04", title: "Connect", subtitle: "Make room for your people.", body: "Family, relationships, memories and people who make life meaningful.", tone: "light", image: "", category: "People" },
    { id: "become", number: "05", title: "Become", subtitle: "Build a life that feels like your own.", body: "Independence, personal growth, confidence and a life designed with intention.", tone: "light", image: "", category: "Personal growth" }
  ],
  goals: [
    { id: cryptoId(), title: "Build a meaningful body of work", category: "Craft & career", note: "Choose projects that develop skill, judgement and a point of view.", status: "Direction" },
    { id: cryptoId(), title: "Keep learning beyond the syllabus", category: "Learning", note: "Follow curiosity, study difficult ideas and turn knowledge into practice.", status: "Direction" },
    { id: cryptoId(), title: "Make space for creative practice", category: "Creative life", note: "Protect time for making, experimenting and expressing ideas.", status: "Direction" },
    { id: cryptoId(), title: "Explore places and perspectives", category: "Experiences", note: "Stay open to new environments, cultures and ways of seeing the world.", status: "Direction" },
    { id: cryptoId(), title: "Invest in meaningful relationships", category: "People", note: "Give attention to the people, communities and relationships that matter.", status: "Direction" }
  ],
  memories: [],
  archived: [],
  profile: createEmptyProfile()
};

function cryptoId() {
  return globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.version === 1) return { ...seed, ...saved, profile: normalizeProfile(saved.profile) };
  } catch {}
  return seed;
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function OrbitMark({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M20 4.5C28.6 4.5 35.5 11.4 35.5 20S28.6 35.5 20 35.5 4.5 28.6 4.5 20" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
      <path d="M10 9.8C15.7 4.9 24.4 5.4 29.6 11.1C34.8 16.8 34.3 25.5 28.6 30.7" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity=".55" />
      <circle cx="20" cy="20" r="2.2" fill="currentColor" />
    </svg>
  );
}

function ArtMark() {
  return (
    <svg className="hero-art" viewBox="0 0 640 480" role="img" aria-label="Abstract orbital sculpture and topographic forms">
      <defs>
        <linearGradient id="orb" x1="130" y1="70" x2="510" y2="410" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D7B99A" />
          <stop offset=".45" stopColor="#8C5360" />
          <stop offset="1" stopColor="#476D86" />
        </linearGradient>
        <linearGradient id="glass" x1="280" y1="60" x2="490" y2="390" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E7D8C5" stopOpacity=".85" />
          <stop offset="1" stopColor="#7192A5" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#D6C6B1" strokeOpacity=".2">
        {Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx="330" cy="245" rx={95 + i * 17} ry={38 + i * 11} transform={`rotate(-24 330 245)`} />)}
      </g>
      <path d="M286 84C359 37 472 86 491 180C510 273 438 370 350 382C261 393 190 330 194 241C198 169 232 119 286 84Z" fill="url(#glass)" stroke="#E8D9C7" strokeOpacity=".55" />
      <path d="M335 94C400 118 445 178 435 239C426 300 365 342 303 325C241 308 214 244 238 186C259 136 292 110 335 94Z" fill="url(#orb)" fillOpacity=".58" />
      <path d="M84 332C174 260 243 257 326 292C405 326 480 326 557 270" stroke="#D7B99A" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M74 354C174 282 246 281 326 316C409 352 484 350 564 294" stroke="#D7B99A" strokeOpacity=".5" strokeWidth="1" strokeLinecap="round" />
      <path d="M104 376C194 315 251 308 328 338C406 369 482 372 546 328" stroke="#D7B99A" strokeOpacity=".3" strokeWidth="1" strokeLinecap="round" />
      <circle cx="455" cy="116" r="5" fill="#D7B99A" />
      <circle cx="173" cy="151" r="2.5" fill="#D7B99A" opacity=".8" />
    </svg>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><div><span className="eyebrow">PERSONAL SPACE</span><h2>{title}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
        {children}
      </section>
    </div>
  );
}

function ChapterWidget({ section, onClose, onEdit }) {
  return (
    <div className="widget-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={"chapter-widget " + (section.tone === "dark" ? "chapter-widget-dark" : "chapter-widget-light")} role="dialog" aria-modal="true" aria-labelledby="chapter-widget-title">
        <div className="chapter-widget-topline">
          <span className="eyebrow">VISION CHAPTER / {section.number || "—"}</span>
          <button className="icon-btn" onClick={onClose} aria-label="Close chapter"><X size={18}/></button>
        </div>
        <div className="chapter-widget-content">
          <div className="chapter-widget-art">
            {section.image ? <img src={section.image} alt="" /> : <div className={"card-art card-art-" + section.id} aria-hidden="true"><span className="contour contour-a"/><span className="contour contour-b"/><span className="contour contour-c"/><span className="art-orbit"><OrbitMark size={70}/></span></div>}
          </div>
          <div className="chapter-widget-copy">
            <span className="eyebrow">{section.category || "A PERSONAL DIRECTION"}</span>
            <h2 id="chapter-widget-title">{section.title}</h2>
            <p className="chapter-widget-subtitle">{section.subtitle}</p>
            <p className="chapter-widget-body">{section.body}</p>
            <div className="chapter-widget-actions">
              <button className="button-primary" onClick={onEdit}><Settings2 size={15}/> Edit chapter</button>
              <button className="button-quiet" onClick={onClose}>Back to overview</button>
            </div>
          </div>
        </div>
        <div className="chapter-widget-foot"><span>THE PERSONAL ATLAS</span><OrbitMark size={17}/></div>
      </section>
    </div>
  );
}

function App() {
  const [state, setState] = useState(loadState);
  const [menuFor, setMenuFor] = useState(null);
  const [activeWidget, setActiveWidget] = useState(null);
  const [modal, setModal] = useState(null);
  const [draft, setDraft] = useState({});
  const [quickAdd, setQuickAdd] = useState(false);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [installPrompt, setInstallPrompt] = useState(null);
  const importRef = useRef(null);

  useEffect(() => {
    const ok = saveState(state);
    if (!ok) showToast("Storage is full. Export a backup and remove a large image.");
  }, [state]);

  useEffect(() => {
    const handler = (event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    const close = (event) => {
      if (event.key === "Escape") { setModal(null); setActiveWidget(null); setMenuFor(null); setQuickAdd(false); setCompanionOpen(false); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  // Picks up any import that was cut short when the app was last closed.
  useEffect(() => { importEngine.recover().catch(() => {}); }, []);

  // Backups made before profiles existed must not erase the current one.
  function restoreWorkspace(payload) {
    setState((current) => ({ ...payload, profile: payload.profile ? normalizeProfile(payload.profile) : current.profile }));
  }

  function showToast(message) {
    setToast(message);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(""), 2600);
  }

  function update(patch) {
    setState((current) => ({ ...current, ...patch }));
  }

  function editSection(section) {
    setDraft({ ...section });
    setModal({ type: "section", id: section.id });
    setMenuFor(null);
  }

  function saveSection(event) {
    event.preventDefault();
    update({ sections: state.sections.map((s) => s.id === draft.id ? { ...s, ...draft } : s) });
    setModal(null);
    showToast("Your changes are saved on this device.");
  }

  function editGoal(goal) {
    setDraft({ ...goal });
    setModal({ type: "goal", id: goal.id });
    setMenuFor(null);
  }

  function saveGoal(event) {
    event.preventDefault();
    update({ goals: state.goals.map((g) => g.id === draft.id ? { ...g, ...draft } : g) });
    setModal(null);
    showToast("Goal updated.");
  }

  function addGoal(event) {
    event.preventDefault();
    const goal = { id: cryptoId(), title: draft.title?.trim(), category: draft.category || "Personal", note: draft.note || "", status: "Direction" };
    if (!goal.title) return;
    update({ goals: [...state.goals, goal] });
    setModal(null);
    setDraft({});
    showToast("Added to your journey.");
  }

  function addMemory(event) {
    event.preventDefault();
    const memory = { id: cryptoId(), title: draft.title?.trim(), body: draft.body || "", createdAt: new Date().toISOString(), type: draft.type || "Reflection" };
    if (!memory.title) return;
    update({ memories: [memory, ...state.memories] });
    setModal(null);
    setDraft({});
    showToast("Saved to your archive.");
  }

  async function imageToDataUrl(file) {
    if (!file) return "";
    if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  }

  async function handleImage(event) {
    try {
      const image = await imageToDataUrl(event.target.files?.[0]);
      if (image) setDraft((d) => ({ ...d, image }));
    } catch (error) {
      showToast(error.message || "Couldn't read that image.");
    }
  }

  function archiveSection(section) {
    update({ sections: state.sections.filter((s) => s.id !== section.id), archived: [...state.archived, { ...section, archivedAt: new Date().toISOString() }] });
    setMenuFor(null);
    showToast("Moved to archive. You can restore it later.");
  }

  function deleteGoal(goal) {
    update({ goals: state.goals.filter((g) => g.id !== goal.id), archived: [...state.archived, { ...goal, archivedAt: new Date().toISOString(), archivedType: "goal" }] });
    setMenuFor(null);
    showToast("Moved to archive.");
  }

  function deleteGoalPermanently(goal) {
    if (!window.confirm("Permanently delete this direction? This cannot be undone.")) return;
    update({ goals: state.goals.filter((g) => g.id !== goal.id) });
    showToast("Direction deleted.");
  }

  function deleteSectionPermanently(section) {
    if (!window.confirm("Permanently delete this vision section? This cannot be undone.")) return;
    update({ sections: state.sections.filter((s) => s.id !== section.id) });
    setMenuFor(null);
    showToast("Section deleted.");
  }

  function restoreItem(item) {
    const { archivedAt, archivedType, ...restored } = item;
    if (archivedType === "goal") {
      update({ goals: [...state.goals, restored], archived: state.archived.filter((x) => x.id !== item.id) });
    } else if (archivedType === "memory") {
      update({ memories: [restored, ...state.memories], archived: state.archived.filter((x) => x.id !== item.id) });
    } else {
      update({ sections: [...state.sections, restored], archived: state.archived.filter((x) => x.id !== item.id) });
    }
    showToast("Restored.");
  }

  function reorderGoal(index, delta) {
    const next = [...state.goals];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ goals: next });
    setMenuFor(null);
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "vision-space-backup.json"; a.click();
    URL.revokeObjectURL(url);
    showToast("Backup exported.");
  }

  function importBackup(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed?.version !== 1 || !Array.isArray(parsed.sections) || !Array.isArray(parsed.goals)) throw new Error();
        restoreWorkspace(parsed);
        showToast("Backup restored.");
      } catch { showToast("That backup file isn't valid."); }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  async function installApp() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  const activeTab = state.activeTab;
  const currentDate = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date());
  const activeSections = state.sections;

  return (
    <div className={`app-shell ${state.appearance === "dark" ? "dark" : ""}`}>
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={() => update({ activeTab: "vision" })}>
          <span className="brand-mark"><OrbitMark size={26}/></span>
          <span><strong>VISION SPACE</strong><small>A PERSONAL ENVIRONMENT / 01</small></span>
        </a>
        <div className="side-label">YOUR WORLD</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={activeTab === "vision" ? "nav-item active" : "nav-item"} onClick={() => update({ activeTab: "vision" })}><Compass size={17}/> <span>Vision</span><i/></button>
          <button className={activeTab === "journey" ? "nav-item active" : "nav-item"} onClick={() => update({ activeTab: "journey" })}><Orbit size={17}/> <span>Journey</span></button>
          <button className={activeTab === "archive" ? "nav-item active" : "nav-item"} onClick={() => update({ activeTab: "archive" })}><Archive size={17}/> <span>Archive</span></button>
          <button className={activeTab === "media" ? "nav-item active" : "nav-item"} onClick={() => update({ activeTab: "media" })}><Film size={17}/> <span>Media studio</span></button>
          <button className={activeTab === "knowledge" ? "nav-item active" : "nav-item"} onClick={() => update({ activeTab: "knowledge" })}><BookOpen size={17}/> <span>Knowledge</span></button>
          <button className={activeTab === "profile" ? "nav-item active" : "nav-item"} onClick={() => update({ activeTab: "profile" })}><UserRound size={17}/> <span>My profile</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="orbit-note"><span className="orbit-note-mark"><OrbitMark size={20}/></span><p>Still becoming.<br/><em>Always in progress.</em></p></div>
          <button className="nav-item" onClick={() => setCloudOpen(true)}><Cloud size={16}/> <span>Cloud sync</span></button>
          <button className="nav-item" onClick={exportBackup}><Download size={16}/> <span>Export backup</span></button>
          <button className="nav-item" onClick={() => importRef.current?.click()}><Upload size={16}/> <span>Import backup</span></button>
          {installPrompt && <button className="nav-item install-item" onClick={installApp}><Download size={16}/> <span>Install app</span></button>}
          <div className="storage-note"><span className="status-dot"/> Saved on this device</div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand"><OrbitMark size={22}/><span>VISION SPACE</span></div>
          <div className="breadcrumb">PERSONAL SPACE <span>/</span> {activeTab.toUpperCase()}</div>
          <div className="top-actions">
            <button className="icon-btn" title="Search is coming in a later build" onClick={() => showToast("Search is planned for the next build.")}><Search size={17}/></button>
            <button className="icon-btn" title="Appearance" onClick={() => update({ appearance: state.appearance === "dark" ? "light" : "dark" })}>{state.appearance === "dark" ? <Sun size={17}/> : <Moon size={17}/>}</button>
            <button className="companion-trigger" onClick={() => setCompanionOpen(true)}><OrbitMark size={17}/><span>Companion</span></button>
          </div>
        </header>

        {activeTab === "vision" && (
          <div className="page page-vision">
            <section className="hero-panel">
              <div className="hero-copy">
                <span className="eyebrow light-eyebrow"><span className="tiny-orbit"/> AN UNFINISHED STORY · {currentDate.toUpperCase()}</span>
                <h1>Build a life<br/><em>that feels like your own.</em></h1>
                <p>A space for everything you are, everything you create, and everything you hope to become.</p>
                <button className="text-link light-link" onClick={() => update({ activeTab: "journey" })}>Explore your journey <ArrowRight size={15}/></button>
              </div>
              <div className="hero-art-wrap"><ArtMark/></div>
              <span className="hero-index">FIELD NOTES / 001</span>
            </section>

            <div className="section-heading">
              <div><span className="eyebrow">THE BIGGER PICTURE</span><h2>What matters to me.</h2></div>
              <button className="quiet-action" onClick={() => setQuickAdd(true)}><Plus size={16}/> Add something</button>
            </div>

            <section className="vision-grid">
              {activeSections.map((section, index) => (
                <article key={section.id} className={"vision-card tone-" + section.tone + (index === 0 ? " feature-card" : "")} tabIndex={0} aria-label={"Open " + section.title + " chapter"} onClick={(event) => { if (!event.target.closest("button")) setActiveWidget(section); }} onKeyDown={(event) => { if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) { event.preventDefault(); setActiveWidget(section); } }} onContextMenu={(e) => { e.preventDefault(); setMenuFor(section.id); }}>
                  <div className="card-topline"><span>{section.number} / {section.category.toUpperCase()}</span><button className="card-menu-btn" aria-label={`Options for ${section.title}`} onClick={(event) => { event.stopPropagation(); setMenuFor(menuFor === section.id ? null : section.id); }}><Ellipsis size={18}/></button></div>
                  {section.image ? <div className="card-image" style={{ backgroundImage: `url("${section.image}")` }}/> : <div className={`card-art card-art-${section.id}`} aria-hidden="true"><span className="contour contour-a"/><span className="contour contour-b"/><span className="contour contour-c"/><span className="art-orbit"><OrbitMark size={52}/></span></div>}
                  <div className="card-copy">
                    <span className="card-kicker">{section.subtitle}</span>
                    <h3 onDoubleClick={() => editSection(section)} title="Double-click to edit">{section.title}</h3>
                    <p>{section.body}</p>
                    <button className="card-open" onClick={(event) => { event.stopPropagation(); setActiveWidget(section); }}>Open chapter <ArrowRight size={14}/></button>
                  </div>
                  {menuFor === section.id && <div className="context-menu">
                    <button onClick={() => editSection(section)}><Settings2 size={14}/> Edit details</button>
                    <button onClick={() => { update({ sections: state.sections.map(s => s.id === section.id ? { ...s, tone: s.tone === "dark" ? "light" : "dark" } : s) }); setMenuFor(null); }}><Sun size={14}/> Switch section theme</button>
                    <button onClick={() => archiveSection(section)}><Archive size={14}/> Archive section</button>
                    <button onClick={() => deleteSectionPermanently(section)}><Trash2 size={14}/> Delete permanently</button>
                  </div>}
                </article>
              ))}
            </section>
            <div className="page-footnote"><span>THE PERSONAL ATLAS</span><span>01 — 05</span></div>
          </div>
        )}

        {activeTab === "journey" && (
          <div className="page">
            <div className="page-intro"><span className="eyebrow">DIRECTIONS, NOT DEADLINES</span><h1>My <em>journey.</em></h1><p>Ambitions can change. Keep the ones that still feel true, and let the rest evolve.</p></div>
            <div className="list-toolbar"><span>{state.goals.length} DIRECTIONS</span><button className="quiet-action" onClick={() => { setDraft({ category: "Personal" }); setModal({ type: "new-goal" }); }}><Plus size={16}/> Add a direction</button></div>
            <div className="goal-list">
              {state.goals.map((goal, index) => <article className="goal-row" key={goal.id}>
                <div className="goal-number">{String(index + 1).padStart(2, "0")}</div>
                <div className="goal-content"><span className="eyebrow">{goal.category}</span><h3>{goal.title}</h3>{goal.note && <p>{goal.note}</p>}<span className="goal-status">{goal.status}</span></div>
                <div className="goal-actions"><button className="icon-btn" onClick={() => editGoal(goal)} title="Edit"><Settings2 size={16}/></button><button className="icon-btn" onClick={() => deleteGoal(goal)} title="Archive"><Archive size={16}/></button><button className="icon-btn" onClick={() => deleteGoalPermanently(goal)} title="Delete permanently"><Trash2 size={16}/></button><button className="icon-btn" onClick={() => reorderGoal(index, -1)} title="Move up"><ArrowUp size={16}/></button><button className="icon-btn" onClick={() => reorderGoal(index, 1)} title="Move down"><ArrowDown size={16}/></button></div>
              </article>)}
            </div>
          </div>
        )}

        {activeTab === "media" && <div className="page"><MediaStudio /></div>}

        {activeTab === "knowledge" && <KnowledgeStudio notify={showToast} />}

        {activeTab === "profile" && <ProfileStudio profile={state.profile} onSave={(profile) => update({ profile })} />}

        {activeTab === "archive" && (
          <div className="page">
            <div className="page-intro"><span className="eyebrow">A RECORD OF BECOMING</span><h1>The <em>archive.</em></h1><p>Small moments, meaningful milestones and things you don't want to lose.</p></div>
            <div className="archive-toolbar"><span className="eyebrow">PERSONAL NOTES & REFLECTIONS</span><button className="quiet-action" onClick={() => { setDraft({ type: "Reflection" }); setModal({ type: "new-memory" }); }}><Plus size={16}/> Save a memory</button></div>
            {state.memories.length === 0 && state.archived.length === 0 ? <div className="empty-archive"><div className="empty-orbit"><OrbitMark size={42}/></div><h2>Room for the moments ahead.</h2><p>Your archive is empty for now. Add a reflection, save a milestone or keep a note for your future self.</p><button className="button-primary" onClick={() => { setDraft({ type: "Reflection" }); setModal({ type: "new-memory" }); }}><Plus size={16}/> Add your first memory</button></div> : <>
              {state.memories.map((memory) => <article className="memory-card" key={memory.id}><div><span className="eyebrow">{memory.type} · {new Date(memory.createdAt).toLocaleDateString()}</span><h3>{memory.title}</h3><p>{memory.body}</p></div><button className="icon-btn" onClick={() => update({ memories: state.memories.filter(m => m.id !== memory.id), archived: [...state.archived, { ...memory, archivedAt: new Date().toISOString(), archivedType: "memory" }] })}><Archive size={16}/></button></article>)}
              {state.archived.length > 0 && <><div className="archive-toolbar"><span className="eyebrow">ARCHIVED ITEMS</span></div>{state.archived.map((item) => <article className="archived-row" key={item.id}><span>{item.title}</span><button className="text-link" onClick={() => restoreItem(item)}>Restore <ArrowRight size={14}/></button></article>)}</>}
            </>}
          </div>
        )}

        <footer className="main-footer"><span>AN UNFINISHED STORY.</span><span>MADE TO EVOLVE WITH YOU <OrbitMark size={15}/></span></footer>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={activeTab === "vision" ? "selected" : ""} onClick={() => update({ activeTab: "vision" })}><Compass size={19}/><span>Vision</span></button>
        <button className={activeTab === "journey" ? "selected" : ""} onClick={() => update({ activeTab: "journey" })}><Orbit size={19}/><span>Journey</span></button>
        <button className="mobile-add" onClick={() => setQuickAdd(true)}><Plus size={21}/></button>
        <button className={activeTab === "media" ? "selected" : ""} onClick={() => update({ activeTab: "media" })}><Film size={19}/><span>Media</span></button>
        <button className={activeTab === "archive" ? "selected" : ""} onClick={() => update({ activeTab: "archive" })}><Archive size={19}/><span>Archive</span></button>
        <button onClick={() => setCompanionOpen(true)}><Sparkles size={19}/><span>Companion</span></button>
      </nav>

      <button className="floating-add" onClick={() => setQuickAdd(true)} aria-label="Add to personal space"><Plus size={21}/></button>

      {quickAdd && <div className="quick-add-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setQuickAdd(false)}><div className="quick-add-menu"><div className="quick-add-head"><span className="eyebrow">ADD TO YOUR SPACE</span><button className="icon-btn" onClick={() => setQuickAdd(false)}><X size={17}/></button></div><button onClick={() => { setQuickAdd(false); setDraft({ category: "Personal" }); setModal({ type: "new-goal" }); }}><Compass size={18}/><span><strong>A direction</strong><small>Add a goal or ambition</small></span></button><button onClick={() => { setQuickAdd(false); setDraft({ type: "Reflection" }); setModal({ type: "new-memory" }); }}><Archive size={18}/><span><strong>A memory</strong><small>Save a thought or milestone</small></span></button><button onClick={() => { setQuickAdd(false); const newSection = { id: cryptoId(), number: String(state.sections.length + 1).padStart(2,"0"), title: "New chapter", subtitle: "Give this space a direction.", body: "Add a few words about what matters here.", tone: "light", image: "", category: "New chapter" }; update({ sections: [...state.sections, newSection] }); editSection(newSection); }}><ImagePlus size={18}/><span><strong>A vision section</strong><small>Create a new visual chapter</small></span></button><button onClick={() => { setQuickAdd(false); update({ activeTab: "media" }); }}><Film size={18}/><span><strong>Photos, video or audio</strong><small>Add a file to your media library</small></span></button><button onClick={() => { setQuickAdd(false); update({ activeTab: "knowledge" }); }}><BookOpen size={18}/><span><strong>Knowledge from a PDF</strong><small>Turn a document into reviewed memories</small></span></button></div></div>}

      {activeWidget && <ChapterWidget section={activeWidget} onClose={() => setActiveWidget(null)} onEdit={() => { const section = activeWidget; setActiveWidget(null); editSection(section); }} />}

      {modal?.type === "section" && <Modal title="Edit your vision" onClose={() => setModal(null)}><form onSubmit={saveSection} className="edit-form"><label>Section title<input value={draft.title || ""} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label><label>Short statement<input value={draft.subtitle || ""} onChange={e => setDraft({ ...draft, subtitle: e.target.value })}/></label><label>Description<textarea rows="3" value={draft.body || ""} onChange={e => setDraft({ ...draft, body: e.target.value })}/></label><label>Category<input value={draft.category || ""} onChange={e => setDraft({ ...draft, category: e.target.value })}/></label><label className="file-picker"><ImagePlus size={16}/> {draft.image ? "Replace image" : "Add a personal image"}<input type="file" accept="image/*" onChange={handleImage}/></label>{draft.image && <button type="button" className="text-link" onClick={() => setDraft({ ...draft, image: "" })}>Remove image</button>}<div className="modal-actions"><button type="button" className="button-quiet" onClick={() => setModal(null)}>Cancel</button><button className="button-primary" type="submit"><Check size={16}/> Save changes</button></div></form></Modal>}

      {modal?.type === "goal" && <Modal title="Edit your direction" onClose={() => setModal(null)}><form onSubmit={saveGoal} className="edit-form"><label>Title<input value={draft.title || ""} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label><label>Category<input value={draft.category || ""} onChange={e => setDraft({ ...draft, category: e.target.value })}/></label><label>Notes<textarea rows="3" value={draft.note || ""} onChange={e => setDraft({ ...draft, note: e.target.value })}/></label><label>Status<select value={draft.status || "Direction"} onChange={e => setDraft({ ...draft, status: e.target.value })}><option>Direction</option><option>In progress</option><option>Paused</option><option>Completed</option></select></label><div className="modal-actions"><button type="button" className="button-quiet" onClick={() => setModal(null)}>Cancel</button><button className="button-primary" type="submit"><Check size={16}/> Save changes</button></div></form></Modal>}

      {modal?.type === "new-goal" && <Modal title="Add a direction" onClose={() => setModal(null)}><form onSubmit={addGoal} className="edit-form"><label>What do you want to work towards?<input autoFocus value={draft.title || ""} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="A goal, ambition or dream"/></label><label>Category<input value={draft.category || ""} onChange={e => setDraft({ ...draft, category: e.target.value })}/></label><label>Why does it matter?<textarea rows="3" value={draft.note || ""} onChange={e => setDraft({ ...draft, note: e.target.value })} placeholder="Optional context"/></label><div className="modal-actions"><button type="button" className="button-quiet" onClick={() => setModal(null)}>Cancel</button><button className="button-primary" type="submit"><Plus size={16}/> Add direction</button></div></form></Modal>}

      {modal?.type === "new-memory" && <Modal title="Keep this moment" onClose={() => setModal(null)}><form onSubmit={addMemory} className="edit-form"><label>What should you remember?<input autoFocus value={draft.title || ""} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="Give this memory a title"/></label><label>Your note<textarea rows="4" value={draft.body || ""} onChange={e => setDraft({ ...draft, body: e.target.value })} placeholder="Write a reflection, milestone or moment..."/></label><label>Type<select value={draft.type || "Reflection"} onChange={e => setDraft({ ...draft, type: e.target.value })}><option>Reflection</option><option>Achievement</option><option>Experience</option><option>Idea</option></select></label><div className="modal-actions"><button type="button" className="button-quiet" onClick={() => setModal(null)}>Cancel</button><button className="button-primary" type="submit"><Archive size={16}/> Save memory</button></div></form></Modal>}

      {companionOpen && <div className="companion-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setCompanionOpen(false)}><aside className="companion-panel"><CompanionPanel onClose={() => setCompanionOpen(false)} workspace={{ profile: state.profile, sections: state.sections, goals: state.goals, reflections: state.memories }} onSaveMemory={(title, body) => { update({ memories: [{ id: cryptoId(), title, body, createdAt: new Date().toISOString(), type: "Reflection" }, ...state.memories] }); showToast("Saved to your archive."); }}/></aside></div>}
      {cloudOpen && <CloudSyncPanel workspace={state} onClose={() => setCloudOpen(false)} onRestore={(payload) => { restoreWorkspace(payload); setCloudOpen(false); showToast("Cloud workspace restored on this device."); }}/>}

      <input ref={importRef} type="file" accept="application/json" hidden onChange={importBackup}/>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export default App;