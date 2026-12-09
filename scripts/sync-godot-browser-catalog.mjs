import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

const root = process.cwd();
const configRoot = join(root, "client", "src", "config");
const outputPath = join(root, "godot", "data", "browser_catalog.json");

function walkJson(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walkJson(path));
    else if (entry.isFile() && entry.name.endsWith(".json")) files.push(path);
  }
  return files.sort((left, right) => left.localeCompare(right));
}

function slash(path) {
  return path.split(sep).join("/");
}

function registeredSpellIds() {
  const source = readFileSync(join(configRoot, "spells", "index.ts"), "utf8");
  const match = source.match(/export const SPELL_IDS = \[([\s\S]*?)\] as const;/);
  if (!match) throw new Error("Could not find SPELL_IDS in client/src/config/spells/index.ts");
  return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]);
}

const byPath = {};
const spells = {};
const creatures = {};
const relics = {};

for (const path of walkJson(configRoot)) {
  const catalogPath = slash(relative(configRoot, path));
  const definition = JSON.parse(readFileSync(path, "utf8"));
  byPath[catalogPath] = definition;
  const [category] = catalogPath.split("/");
  if (category === "spells" && typeof definition.id === "string") spells[definition.id] = definition;
  if (category === "creatures" && typeof definition.id === "string") creatures[definition.id] = definition;
  if (category === "relics" && typeof definition.id === "string") relics[definition.id] = definition;
}

const spellIds = registeredSpellIds();
const missingSpells = spellIds.filter((id) => !spells[id]);
if (missingSpells.length) throw new Error(`Registered spell JSON is missing: ${missingSpells.join(", ")}`);

const catalog = {
  schema_version: 1,
  source: "client/src/config",
  generated_by: "scripts/sync-godot-browser-catalog.mjs",
  registries: {
    spell_ids: spellIds,
    relic_ids: Object.keys(relics).sort((left, right) => left.localeCompare(right)),
    creature_ids: Object.keys(creatures).sort((left, right) => left.localeCompare(right)),
  },
  spells,
  relics,
  creatures,
  by_path: byPath,
};

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
console.log(`Wrote ${outputPath}`);
console.log(`${spellIds.length} registered spells, ${Object.keys(relics).length} relic definitions, ${Object.keys(creatures).length} creature definitions, ${Object.keys(byPath).length} JSON files.`);
