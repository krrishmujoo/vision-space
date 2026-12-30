import React from "react";
import { Plus } from "lucide-react";
import { TEMPORAL, getCategory } from "../knowledge/categories.js";
import { normalize } from "../knowledge/text.js";

const LABELS = { aspiration: "Hoped for: ", historical: "Past: ", uncertain: "To confirm: ", current: "" };
export const profileLine = (memory) => `${LABELS[memory.temporal] ?? ""}${memory.content}${memory.date && !memory.content.includes(memory.date) ? ` (${memory.date})` : ""}`;

/** Appends to what the user wrote; existing profile text is never replaced. */
export function appendToProfile(text, memory, limit = 12000) {
  const line = profileLine(memory);
  if (normalize(text).includes(normalize(memory.content))) return text;
  const next = text.trim() ? `${text.trimEnd()}\n${line}` : line;
  if (next.length > limit) throw new Error("This profile area is full. Shorten it before adding more.");
  return next;
}

/** Approved knowledge that belongs beside one profile field. */
export default function ProfileKnowledge({ field, text, memories, onAdd }) {
  const related = memories.filter((memory) => getCategory(memory.category)?.profileField === field.key);
  if (!related.length) return null;
  const current = normalize(text);
  return (
    <details className="kn-profile">
      <summary>{related.length} approved from your documents</summary>
      <ul>{related.map((memory) => (
        <li key={memory.id}>
          <span>{memory.content} <small>{TEMPORAL[memory.temporal]}{memory.sources[0] ? ` · ${memory.sources[0].documentName}, p. ${memory.sources[0].pageStart}` : ""}</small></span>
          {current.includes(normalize(memory.content)) ? <small>In profile</small> : <button type="button" className="text-link" onClick={() => onAdd(memory)}><Plus size={13}/> Add</button>}
        </li>
      ))}</ul>
    </details>
  );
}
