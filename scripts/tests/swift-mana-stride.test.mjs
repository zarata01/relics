import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();

test("swift-mana-stride relic definition satisfies all requirements", () => {
  const jsonPath = path.join(root, "client/src/config/relics/swift-mana-stride.json");
  assert.ok(fs.existsSync(jsonPath), "swift-mana-stride.json must exist");

  const definition = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  assert.equal(definition.id, "swift-mana-stride");
  assert.equal(definition.type, "normal");
  assert.equal(definition.tier, "common");
  assert.equal(definition.maxLevel, 5);
  assert.equal(definition.image, "/relics/swift-mana-stride.svg");
  assert.ok(Array.isArray(definition.tags) && definition.tags.includes("mana"));

  assert.equal(definition.effects.length, 1);
  const effect = definition.effects[0];
  assert.equal(effect.trigger, "onDash");
  assert.equal(effect.act, "gainFlatAmountStat");
  assert.equal(effect.parameters.stat, "currentMana");
  assert.deepEqual(effect.values, [5, 7, 9, 11, 13]);
});

test("swift-mana-stride SVG asset is well-formed and valid", () => {
  const svgPath = path.join(root, "client/public/relics/swift-mana-stride.svg");
  assert.ok(fs.existsSync(svgPath), "SVG icon must exist");

  const svg = fs.readFileSync(svgPath, "utf8");
  assert.match(svg, /<svg\b/);
  assert.match(svg, /<title\b/);
  assert.match(svg, /<desc\b/);
  assert.ok(!/<(?:script|image|foreignObject)\b/.test(svg));
  assert.ok((svg.match(/Gradient id=/g) ?? []).length >= 2);
});

test("swift-mana-stride is registered in the relic catalog", () => {
  const relicsSource = fs.readFileSync(path.join(root, "client/src/lib/relics.ts"), "utf8");
  assert.ok(relicsSource.includes('from "@/config/relics/swift-mana-stride.json"'), "Must import swift-mana-stride.json");
  assert.match(relicsSource, /\bswiftManaStride\b/, "Must include swiftManaStride in ALL_RELICS");
});

test("onDash trigger is properly exposed in system contracts and handlers", () => {
  const relicTypes = fs.readFileSync(path.join(root, "client/src/lib/relicTypes.ts"), "utf8");
  assert.match(relicTypes, /"onDash"/, "relicTypes TRIGGERS must contain onDash");

  const triggers = fs.readFileSync(path.join(root, "client/src/lib/relicEffects/triggers.ts"), "utf8");
  assert.match(triggers, /onDash:/, "triggerHandlers must define onDash");

  const runtime = fs.readFileSync(path.join(root, "client/src/lib/relicEffects/runtime.ts"), "utf8");
  assert.match(runtime, /trigger:\s*"onAutoAttack"\s*\|\s*"onDodge"\s*\|\s*"onDash"/, "triggerRelicEffects must accept onDash");

  const printer = fs.readFileSync(path.join(root, "client/src/lib/relicEffects/printer.ts"), "utf8");
  assert.match(printer, /onDash:/, "TRIGGER_DESCRIPTIONS must include onDash");
  assert.match(printer, /"onDash"/, "printer supportedPaths must include onDash");

  const roomPage = fs.readFileSync(path.join(root, "client/src/pages/RoomPage.tsx"), "utf8");
  assert.match(roomPage, /subscribeDashStarted/, "RoomPage must listen for dash events");
  assert.match(roomPage, /triggerRelicEffects\(player,\s*ownedRelics,\s*"onDash"\)/, "RoomPage must trigger onDash relic effects");

  const testArea = fs.readFileSync(path.join(root, "client/src/developer/test-area/TestArea.tsx"), "utf8");
  assert.match(testArea, /subscribeDashStarted/, "TestArea must listen for dash events");
  assert.match(testArea, /triggerRelicEffects\(player,\s*ownedRelics,\s*"onDash"\)/, "TestArea must trigger onDash relic effects");
});

test("dash is reusable by the independent effect and stack registries", () => {
  const registry = fs.readFileSync(path.join(root, "client/src/lib/relicEffects/registry.ts"), "utf8");
  assert.match(registry, /export const triggers = triggerHandlers/, "trigger registry must be public");
  assert.match(registry, /export const effects = actHandlers/, "effect registry must be public");

  const stackTypes = fs.readFileSync(path.join(root, "client/src/lib/relicStackingTypes.ts"), "utf8");
  assert.match(stackTypes, /"onDash"/, "onDash must be a stack event");

  const runtime = fs.readFileSync(path.join(root, "client/src/lib/relicEffects/runtime.ts"), "utf8");
  assert.match(runtime, /notifyRelicTrigger\(creature, trigger\)/, "dash must publish its committed event to reusable handlers");
});

test("relic editor defaults and contract include onDash and swift-mana-stride", () => {
  const contract = JSON.parse(fs.readFileSync(path.join(root, "shared/relicEditorContract.json"), "utf8"));
  assert.ok(contract.triggers.includes("onDash"), "contract.triggers must include onDash");

  const catalog = JSON.parse(fs.readFileSync(path.join(root, "shared/relicCatalogDefaults.json"), "utf8"));
  const found = catalog.find((r) => r.id === "swift-mana-stride");
  assert.ok(found, "swift-mana-stride must exist in relicCatalogDefaults.json");
  assert.equal(found.effects[0].trigger, "onDash");
  assert.deepEqual(found.effects[0].values, [5, 7, 9, 11, 13]);
});

