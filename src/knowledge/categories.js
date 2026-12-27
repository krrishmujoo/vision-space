// `profileField` names the matching field in src/lib/profileSchema.js.
export const CATEGORIES = [
  { id: "identity", label: "Identity & background", profileField: "about", guide: "name, origin, languages, where the person lives" },
  { id: "education", label: "Education & learning", profileField: "education", guide: "degrees, schools, courses, study" },
  { id: "career", label: "Career & experience", profileField: "career", guide: "jobs, employers, roles, responsibilities" },
  { id: "projects", label: "Projects & products", profileField: "projects", guide: "things the person built or is building" },
  { id: "skills", label: "Skills & capabilities", profileField: "skills", guide: "tools, technical and creative abilities" },
  { id: "interests", label: "Interests & creative life", profileField: "interests", guide: "hobbies, music, art, subjects they enjoy" },
  { id: "goals", label: "Goals & ambitions", profileField: "longTermVision", guide: "things the person wants to do but has NOT done yet" },
  { id: "achievements", label: "Achievements & milestones", profileField: "career", guide: "awards, results and milestones ALREADY completed" },
  { id: "experiences", label: "Experiences & memories", profileField: "about", guide: "important life events, travel, personal memories" },
  { id: "preferences", label: "Preferences & working style", profileField: "assistantPreferences", guide: "how the person likes to work and communicate" },
  { id: "priorities", label: "Current priorities", profileField: "currentFocus", guide: "what the person is focused on right now" },
  { id: "vision", label: "Long-term vision", profileField: "longTermVision", guide: "the life or impact the person hopes for over many years" }
];

export const CATEGORY_IDS = CATEGORIES.map((category) => category.id);
const BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));
export const getCategory = (id) => BY_ID.get(id) || null;
export const categoryLabel = (id) => BY_ID.get(id)?.label || "Uncategorised";

export const TEMPORAL = {
  current: "Current",
  historical: "Historical",
  aspiration: "Aspiration",
  uncertain: "Uncertain"
};
export const TEMPORAL_IDS = Object.keys(TEMPORAL);

export const BASIS = { stated: "Explicitly stated", interpreted: "AI interpretation" };
export const CONFIDENCE_LEVELS = ["low", "medium", "high"];
