// A deterministic stand-in for the local model. It reads only the section it is given and
// answers in the real response format, so everything around the model is genuinely exercised.
const RULES = [
  [/^(?:Awarded|Won)\b.*/, "achievements", "historical"],
  [/^(?:I hope to|I plan to|My goal is)\b.*/, "goals", "aspiration"],
  [/^Works as\b.*/, "career", "current"],
  [/^Worked as\b.*/, "career", "historical"],
  [/^(?:Built|Created)\b.*/, "projects", "historical"],
  [/^Studied\b.*/, "education", "historical"],
  [/^Enjoys\b.*/, "interests", "current"],
  [/^(?:Password|Login)\b.*/, "preferences", "current"]
];

export function findFacts(section) {
  const facts = [];
  for (const line of section.split("\n")) {
    for (const [pattern, category, time] of RULES) {
      const match = line.trim().match(pattern);
      if (match) facts.push({ category, title: match[0].split(" ").slice(0, 5).join(" "), content: match[0], quote: match[0], time, basis: "stated", date: match[0].match(/\b(?:19|20)\d\d\b/)?.[0] || "", confidence: "high" });
    }
  }
  return facts;
}

export const sectionFrom = (messages) => {
  const content = messages[messages.length - 1].content;
  return JSON.parse(content.slice(content.indexOf('"')));
};
export const answer = (section) => JSON.stringify({ summary: "A synthetic career document.", facts: findFacts(section) });
