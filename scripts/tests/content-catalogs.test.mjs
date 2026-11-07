import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();

function readIds(indexFile, exportName) {
  const source = fs.readFileSync(path.join(root, indexFile), "utf8");
  const match = source.match(new RegExp(`export const ${exportName} = \\[([\\s\\S]*?)\\] as const`));
  assert.ok(match, `Missing ${exportName} in ${indexFile}`);
  return [...match[1].matchAll(/"([^"]+)"/g)].map(([, id]) => id);
}

function assertCatalog({ indexFile, exportName, directory, idField = "id" }) {
  const ids = readIds(indexFile, exportName);
  assert.equal(new Set(ids).size, ids.length, `${exportName} contains duplicate IDs`);
  const files = fs.readdirSync(path.join(root, directory)).filter((name) => name.endsWith(".json"));
  assert.deepEqual(
    files.map((name) => name.slice(0, -5)).sort(),
    [...ids].sort(),
    `${directory} JSON files and ${exportName} must match exactly`,
  );
  for (const id of ids) {
    const definition = JSON.parse(fs.readFileSync(path.join(root, directory, `${id}.json`), "utf8"));
    if (idField) assert.equal(definition[idField], id, `${directory}/${id}.json has a mismatched ${idField}`);
  }
}

test("every split content catalog is valid and indexed exactly once", () => {
  assertCatalog({ indexFile: "client/src/config/spells/index.ts", exportName: "SPELL_IDS", directory: "client/src/config/spells" });
  assertCatalog({ indexFile: "client/src/config/progressionTrees/index.ts", exportName: "PROGRESSION_TREE_IDS", directory: "client/src/config/progressionTrees" });
  assertCatalog({ indexFile: "client/src/config/rooms/shrines/index.ts", exportName: "SHRINE_IDS", directory: "client/src/config/rooms/shrines" });
  assertCatalog({ indexFile: "client/src/config/bosses/index.ts", exportName: "BOSS_PROFILE_IDS", directory: "client/src/config/bosses/profiles" });
  assertCatalog({ indexFile: "client/src/config/bodyAscensionRelics/index.ts", exportName: "BODY_ASCENSION_RELIC_IDS", directory: "client/src/config/bodyAscensionRelics" });
});

test("individual relic JSON files are parseable and use their filename as ID", () => {
  const directory = path.join(root, "client/src/config/relics");
  const files = fs.readdirSync(directory).filter((name) => name.endsWith(".json"));
  assert.ok(files.length > 0);
  for (const filename of files) {
    const definition = JSON.parse(fs.readFileSync(path.join(directory, filename), "utf8"));
    assert.equal(definition.id, filename.slice(0, -5), `${filename} has a mismatched ID`);
  }
  assert.equal(fs.existsSync(path.join(root, "client/src/config/relics.json")), false, "stale combined relic catalog should not return");
});

test("dodge and block relics are registered with valid mechanics and SVG icons", () => {
  const relics = [["gale-step-sigil", "galeStepSigil"], ["dawnstep-aegis", "dawnstepAegis"], ["stonechime-reserve", "stonechimeReserve"], ["counterweight-tempo", "counterweightTempo"]];
  const registry = fs.readFileSync(path.join(root, "client/src/lib/relics.ts"), "utf8");
  for (const [id, symbol] of relics) {
    const definition = JSON.parse(fs.readFileSync(path.join(root, `client/src/config/relics/${id}.json`), "utf8"));
    assert.equal(definition.id, id);
    assert.equal(definition.type, "normal");
    assert.equal(definition.maxLevel, 5);
    assert.equal(definition.effects.length, 1);
    const effect = definition.effects[0];
    assert.ok(["onDodge", "onBlock"].includes(effect.trigger), `${id} must use a dodge or block trigger`);
    assert.equal(effect.act, "structured");
    assert.equal(effect.values.length, 5);
    assert.ok(["gainResource", "grantTimedBuff"].includes(effect.mechanic.kind));
    assert.ok(registry.includes(`from "@/config/relics/${id}.json"`), `${id} must be imported`);
    assert.match(registry, new RegExp(`\\b${symbol},`), `${id} must be added to ALL_RELICS`);
    const svgPath = path.join(root, "client/public", definition.image.replace(/^\//, ""));
    const svg = fs.readFileSync(svgPath, "utf8");
    assert.match(svg, /<svg\b/);
    assert.match(svg, /<title\b/);
    assert.match(svg, /<desc\b/);
  }
});
