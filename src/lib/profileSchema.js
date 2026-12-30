export const PROFILE_FIELDS = [
  { key: "about", label: "About me", eyebrow: "IDENTITY & BACKGROUND", hint: "A concise, evolving description of who you are. Keep it in your own words.", placeholder: "What should your companion understand about you?", rows: 4 },
  { key: "education", label: "Education & learning", eyebrow: "WHAT I'M LEARNING", hint: "Degrees, institutions, academic interests, courses and learning plans. Mark anything tentative.", placeholder: "Education, research interests, learning goals…", rows: 4 },
  { key: "career", label: "Career & professional direction", eyebrow: "WORK & CRAFT", hint: "Current role, experience, the work you want to do and the environments in which you thrive.", placeholder: "Experience, current role, career direction…", rows: 4 },
  { key: "projects", label: "Projects & things I'm building", eyebrow: "WORK IN PROGRESS", hint: "Projects, responsibilities, collaborators and what is actually completed versus planned.", placeholder: "Project name — role — status — next milestone…", rows: 5 },
  { key: "skills", label: "Skills & strengths", eyebrow: "CAPABILITIES", hint: "Technical skills, creative abilities and strengths you want to develop. Avoid overstating proficiency.", placeholder: "Skills, tools, strengths and areas to improve…", rows: 4 },
  { key: "interests", label: "Interests & creative life", eyebrow: "CURIOSITY", hint: "Creative practices, subjects, places, experiences and interests worth remembering.", placeholder: "Music, design, technology, experiences…", rows: 4 },
  { key: "currentFocus", label: "Current focus", eyebrow: "RIGHT NOW", hint: "A short-lived snapshot of what matters this season. Review it regularly.", placeholder: "The few things receiving your attention right now…", rows: 4 },
  { key: "longTermVision", label: "Long-term vision", eyebrow: "THE BIGGER PICTURE", hint: "The kind of work, life and contribution you hope to move towards. Let this evolve.", placeholder: "What are you trying to build over the coming years?", rows: 5 },
  { key: "assistantPreferences", label: "How I want my companion to help", eyebrow: "WORKING RELATIONSHIP", hint: "How to reason with you, challenge assumptions, communicate and support decisions.", placeholder: "Be specific, practical, honest, challenge weak assumptions…", rows: 4 }
];

export function createEmptyProfile() {
  return {
    schemaVersion: 1,
    updatedAt: null,
    about: "",
    education: "",
    career: "",
    projects: "",
    skills: "",
    interests: "",
    currentFocus: "",
    longTermVision: "",
    assistantPreferences: ""
  };
}

export function normalizeProfile(value) {
  const empty = createEmptyProfile();
  if (!value || typeof value !== "object" || Array.isArray(value)) return empty;
  const source = value.profile && typeof value.profile === "object" ? value.profile : value;
  const normalized = { ...empty };
  for (const field of PROFILE_FIELDS) {
    if (typeof source[field.key] === "string") normalized[field.key] = source[field.key].slice(0, 12000);
  }
  normalized.updatedAt = typeof source.updatedAt === "string" ? source.updatedAt : null;
  return normalized;
}
