import React, { useEffect, useRef, useState } from "react";
import { Bot, LoaderCircle, RefreshCw, Send, ShieldCheck, Trash2, X, ArrowRight } from "lucide-react";
import { TEMPORAL } from "../knowledge/categories.js";
import { AI_BRIDGE } from "../knowledge/config.js";
import { listMemories } from "../knowledge/knowledgeStore.js";
import { buildCompanionContext, resolveCitations, usableHistory } from "../knowledge/retrieval.js";
import { PROFILE_FIELDS } from "../lib/profileSchema.js";

const CHAT_KEY = "vision-space-local-companion-v1";

function Sources({ sources }) {
  if (!sources?.length) return null;
  const cited = sources.filter((source) => source.cited);
  const list = cited.length ? cited : sources;
  return (
    <details className="companion-sources" open={cited.length > 0}>
      <summary>{cited.length ? `Sources cited (${cited.length})` : `Records consulted (${sources.length}), none cited directly`}</summary>
      <ul>{list.map((source) => <li key={source.ref}><strong>{source.ref}</strong> {source.title}{source.temporal && <em> {TEMPORAL[source.temporal]}</em>}<small>{source.source}</small></li>)}</ul>
    </details>
  );
}

function readMessages() {
  try {
    const value = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]");
    return Array.isArray(value) ? value.slice(-24) : [];
  } catch { return []; }
}

export default function CompanionPanel({ onClose, workspace, onSaveMemory }) {
  const [messages, setMessages] = useState(readMessages);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState({ checking: true, available: false, modelInstalled: false, model: "qwen3:1.7b" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const threadRef = useRef(null);

  useEffect(() => { try { localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-24))); } catch {} }, [messages]);
  useEffect(() => { checkConnection(); }, []);
  useEffect(() => { if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight; }, [messages, busy]);

  async function checkConnection() {
    setStatus((current) => ({ ...current, checking: true }));
    try {
      const response = await fetch(AI_BRIDGE + "/api/health", { signal: AbortSignal.timeout(4500) });
      const data = await response.json();
      setStatus({ checking: false, available: !!data.available, modelInstalled: !!data.modelInstalled, model: data.model || "qwen3:1.7b" });
    } catch { setStatus({ checking: false, available: false, modelInstalled: false, model: "qwen3:1.7b" }); }
  }

  async function sendMessage(event) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || busy || !status.available || !status.modelInstalled) return;
    const userMessage = { role: "user", content: text, id: crypto.randomUUID() };
    setMessages((current) => [...current, userMessage]);
    setDraft(""); setBusy(true); setError("");
    try {
      // Read at question time, so approvals, edits and deletions apply immediately.
      const memories = await listMemories();
      const previousQuestion = [...messages].reverse().find((message) => message.role === "user")?.content || "";
      const context = buildCompanionContext(text, { ...workspace, memories, profileFields: PROFILE_FIELDS }, { previousQuestion });
      const prior = usableHistory(messages, memories).slice(-8).map(({ role, content }) => ({ role, content }));
      const response = await fetch(AI_BRIDGE + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: prior, context }),
        signal: AbortSignal.timeout(245000)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The local model could not respond.");
      const answer = resolveCitations(data.reply, context.records);
      setMessages((current) => [...current, { role: "assistant", content: answer.text, sources: answer.sources, model: data.model, createdAt: new Date().toISOString(), id: crypto.randomUUID() }]);
    } catch (requestError) { setError(requestError.message || "Couldn't reach the local model."); }
    finally { setBusy(false); }
  }

  const latestAnswer = [...messages].reverse().find((message) => message.role === "assistant");
  return (
    <>
      <div className="companion-head"><span className="companion-symbol"><Bot size={24}/></span><div><span className="eyebrow">LOCAL PERSONAL INTELLIGENCE</span><h2>Your companion</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close companion"><X size={18}/></button></div>
      <div className="companion-status"><span className={status.available && status.modelInstalled ? "status-dot" : "status-dot status-dot-muted"}/><span>{status.checking ? "Checking local model…" : status.available && status.modelInstalled ? "Running locally · " + status.model : status.available ? "Ollama is running · model not installed" : "Local AI is not connected"}</span><button className="icon-btn" onClick={checkConnection} title="Check connection"><RefreshCw size={14}/></button></div>
      <div className="companion-thread" ref={threadRef} tabIndex={0} role="region" aria-label="Companion conversation">
        {messages.length === 0 && <div className="companion-intro"><span className="eyebrow">A QUIET PRESENCE</span><h3>A place to think out loud.</h3><p>Your companion runs on your Mac using a small open model. It draws on your chapters, directions, reflections, profile and the facts you approved from imported documents, and shows which it used. It cannot see facts you rejected or have not reviewed, or read Gmail, Calendar or other apps.</p></div>}
        {messages.map((message) => <article className={"assistant-message " + message.role} key={message.id}><span className="eyebrow">{message.role === "assistant" ? "VISION COMPANION" : "YOU"}</span><p>{message.content}</p><Sources sources={message.sources}/></article>)}
        {busy && <div className="assistant-thinking"><LoaderCircle size={16}/> Thinking on your Mac…</div>}
        {error && <div className="assistant-error" role="alert">{error}</div>}
      </div>
      {!status.available || !status.modelInstalled ? <div className="assistant-setup"><span className="eyebrow">ONE-TIME LOCAL SETUP</span><p>{!status.available ? "Install and open Ollama, then start the Vision Space local AI bridge." : "Ollama is ready. Download the recommended small model to continue."}</p><code>ollama pull qwen3:1.7b</code><small>Then, in a second Terminal window inside your Vision Space folder, run:</small><code>npm run ai:server</code><a href="https://ollama.com/download/mac" target="_blank" rel="noreferrer">Install Ollama for Mac <ArrowRight size={13}/></a></div> : <form className="assistant-composer" onSubmit={sendMessage}><textarea rows="2" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask about your goals, reflect, or think through a decision…" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }}/><button className="button-primary" type="submit" disabled={!draft.trim() || busy}><Send size={15}/> Send</button></form>}
      <div className="companion-footer"><span><ShieldCheck size={13}/> Your messages stay on this Mac</span>{latestAnswer && <button className="text-link" onClick={() => onSaveMemory("Companion reflection", latestAnswer.content)}>Save latest answer <ArrowRight size={13}/></button>}<button className="icon-btn" title="Clear local conversation" onClick={() => { if (window.confirm("Clear this local companion conversation?")) setMessages([]); }}><Trash2 size={14}/></button></div>
    </>
  );
}
