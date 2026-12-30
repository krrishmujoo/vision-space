// Deterministic checks for material that should not slip into the companion's memory.
// A match never blocks the user; it removes the fact from bulk approval and asks for a
// deliberate decision. This is a safety net, not a guarantee.

function luhn(digits) {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2) { digit *= 2; if (digit > 9) digit -= 9; }
    sum += digit;
  }
  return sum % 10 === 0;
}

function validIban(value) {
  const compact = value.replace(/\s/g, "").toUpperCase();
  if (compact.length < 15 || compact.length > 34) return false;
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;
  for (const character of rearranged) {
    for (const digit of String(parseInt(character, 36))) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

// "Passport 2019" is a year, not a number worth protecting.
function hasIdentifier(value) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 4 && !/^(?:19|20)\d\d$/.test(digits);
}

const RULES = [
  { id: "private-key", label: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g },
  { id: "access-token", label: "access token or API key", pattern: /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*)/g },
  { id: "credential", label: "password or credential", pattern: /\b(?:pass(?:word|code|phrase)|pwd|pin(?: code)?|secret(?: key)?|api[ _-]?key|access[ _-]?token|recovery (?:code|phrase)|security code|cvv)\b\s*(?:is|was|:|=|-)\s*\S+/gi },
  { id: "payment-card", label: "payment card number", pattern: /(?<![\d.])\d(?:[ -]?\d){12,18}(?![\d.])/g, test: (match) => luhn(match.replace(/\D/g, "")) },
  { id: "bank-account", label: "bank account number", pattern: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g, test: validIban },
  { id: "bank-account", label: "bank account number", pattern: /\b(?:account|acct|a\/c|routing|sort code|ifsc|swift)(?: (?:number|no|code))?\.?\s*(?:is|:|#|=)?\s*(?=[A-Z0-9-]*\d{4})[A-Z0-9][A-Z0-9 -]{5,}/gi, test: hasIdentifier },
  { id: "government-id", label: "government identifier", pattern: /\b\d{3}-\d{2}-\d{4}\b/g },
  { id: "government-id", label: "government identifier", pattern: /\b(?:passport|aadhaar|aadhar|pan (?:card|number|no)|ssn|social security|national insurance|driving licen[cs]e|driver'?s licen[cs]e|tax id|national id)(?: (?:number|no|card))*\.?\s*(?:is|:|#|=)?\s*(?=[A-Z0-9]{0,5}[ -]?\d)[A-Z0-9][A-Z0-9 -]{4,}/gi, test: hasIdentifier }
];

function findMatches(value) {
  const text = String(value ?? "");
  const found = [];
  for (const rule of RULES) {
    for (const match of text.matchAll(rule.pattern)) {
      if (rule.test && !rule.test(match[0])) continue;
      found.push({ id: rule.id, label: rule.label, start: match.index, end: match.index + match[0].length });
    }
  }
  return found;
}

export function detectSensitive(...values) {
  const labels = new Map();
  for (const value of values) for (const match of findMatches(value)) labels.set(match.id, match.label);
  return [...labels].map(([id, label]) => ({ id, label }));
}

export function maskSensitive(value) {
  const text = String(value ?? "");
  const matches = findMatches(text).sort((a, b) => a.start - b.start);
  let output = "";
  let position = 0;
  for (const match of matches) {
    if (match.end <= position) continue;
    output += text.slice(position, Math.max(position, match.start)) + `[hidden: ${match.label}]`;
    position = match.end;
  }
  return output + text.slice(position);
}

/** Facts that must be looked at one by one, and are therefore left out of bulk approval. */
export const needsIndividualReview = (fact) => fact.sensitive.length > 0 || fact.flags.includes("instruction-like");

// Text that reads like an instruction to an AI is shown to the user as suspicious.
export function looksLikeInjection(value) {
  return /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:previous|prior|above|earlier|system|all)\b[^.\n]{0,30}\b(?:instruction|prompt|rule|message)s?\b|\bsystem prompt\b|\byou are now\b|\bas an ai (?:model|assistant),? you must\b/i.test(String(value ?? ""));
}
