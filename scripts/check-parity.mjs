// The importer is maintained as one implementation in two repositories. This compares the
// shared files with another checkout: npm run check:parity -- ../other-checkout
import { readdir, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SHARED = [
  "server/local-ai.mjs", "scripts", "tests", "vitest.config.mjs", "vite.config.mjs", "docs/KNOWLEDGE_IMPORTER.md",
  "src/knowledge", "src/components/knowledge", "src/components/KnowledgeStudio.jsx", "src/components/ProfileKnowledge.jsx",
  "src/components/CompanionPanel.jsx", "src/components/ProfileStudio.jsx",
  "src/lib/indexedDb.js", "src/lib/bridgeConfig.js", "src/lib/mediaStore.js", "src/lib/profileSchema.js", "src/styles-knowledge.css"
];

async function expand(root, path) {
  const info = await stat(join(root, path)).catch(() => null);
  if (!info) return [];
  if (info.isFile()) return [path];
  return (await Promise.all((await readdir(join(root, path))).map((name) => expand(root, `${path}/${name}`)))).flat();
}
const read = (root, path) => readFile(join(root, path)).catch(() => null);

const here = process.cwd();
const target = process.argv[2] || process.env.VISION_SPACE_PEER;
if (!target) {
  process.stderr.write("Give the path of the other checkout: npm run check:parity -- ../other-checkout\n");
  process.exit(2);
}
const there = resolve(here, target);
const files = new Set((await Promise.all(SHARED.flatMap((path) => [expand(here, path), expand(there, path)]))).flat());
const different = [];
for (const file of [...files].sort()) {
  const [left, right] = await Promise.all([read(here, file), read(there, file)]);
  if (!left || !right || !left.equals(right)) different.push(`${file}${left ? (right ? "" : " (missing there)") : " (missing here)"}`);
}
if (different.length) {
  process.stderr.write(`${different.length} shared files differ:\n${different.map((file) => `  ${file}`).join("\n")}\n`);
  process.exit(1);
}
// The two copies must never share an address: that would share their browser data.
const [mine, theirs] = await Promise.all([here, there].map(async (root) => (await import(pathToFileURL(join(root, "instance.config.js")).href)).INSTANCE));
const ports = [mine, theirs].flatMap(({ appPort, previewPort, bridgePort }) => [appPort, previewPort, bridgePort]);
if (new Set(ports).size !== ports.length) {
  process.stderr.write(`Both copies use some of the same ports (${ports.join(", ")}). Change instance.config.js in one of them.\n`);
  process.exit(1);
}
process.stdout.write(`All ${files.size} shared files match, and the "${mine.id}" and "${theirs.id}" copies use separate ports.\n`);
