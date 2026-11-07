import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Creature } from "../client/src/lib/creature";
import { PLACEHOLDER_RELICS } from "../client/src/lib/relics";
import { equipRelic, restoreRelic, deleteRelic } from "../client/src/lib/relicEffects/runtime";
import { printRelicEffect, statInfoFor } from "../client/src/lib/relicEffects/printer";
import { createAutoAttackProjectile } from "../client/src/lib/autoAttackProjectile";
import { resolveCreatureHit } from "../client/src/lib/damage/resolveHit";
import { getCreatureTemplates } from "../client/src/lib/creatures";
import type { Relic } from "../client/src/lib/relicTypes";

const elements = ["physical", "cold", "fire", "light"] as const;
const families = [
  { field: "absorbPercent", values: [6, 12, 18, 24, 36], ids: ["stone-maw", "rime-vortex", "cinder-chalice", "dawn-prism"], percent: true },
  { field: "absorbFlat", values: [9, 18, 27, 36, 54], ids: ["basalt-vessel", "glacier-urn", "ember-crucible", "sunwell-lens"], percent: false },
  { field: "reducePercentDamage", values: [8, 16, 24, 36, 52], ids: ["granite-aegis", "winter-mantle", "ashen-bulwark", "halo-bastion"], percent: true },
  { field: "reduceFlatDamage", values: [12, 24, 36, 48, 64], ids: ["iron-lamella", "frostplate-seal", "coalguard-plate", "gleaming-buckler"], percent: false },
  { field: "control", values: [20, 40, 60, 80, 120], ids: ["tectonic-scepter", "rime-crown", "pyre-diadem", "dawn-conductor"], percent: false },
];
let checks = 0;
const root = process.cwd();
const get = (id: string): Relic => {
  const matches = PLACEHOLDER_RELICS.filter((relic) => relic.id === id);
  assert.equal(matches.length, 1, `One registered relic: ${id}`);
  return matches[0];
};
const read = (creature: Creature, stat: string): number => stat.split(".").reduce<any>((value, key) => value[key], creature.stats);
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} ~= ${expected}`);
const check = (fn: () => void) => { fn(); checks += 1; };

for (const family of families) {
  for (const [index, element] of elements.entries()) {
    const relic = get(family.ids[index]);
    const stat = `elements.${element}.${family.field}`;
    check(() => {
      assert.equal(relic.type, "normal");
      assert.equal(relic.effects.length, 1);
      assert.equal(relic.effects[0].trigger, "onEquipe");
      assert.equal(relic.effects[0].act, "addFlatStat");
      assert.equal(relic.effects[0].parameters.stat, stat);
      assert.deepEqual(relic.effects[0].values, family.values);
      assert.ok(relic.description.length > 30);
      assert.ok(relic.tags.includes(element));
      assert.equal(relic.image, `/relics/${relic.id}.svg`);
      const icon = fs.readFileSync(path.join(root, "client/public", relic.image!), "utf8");
      assert.ok(icon.includes("<title") && icon.includes("<desc"));
      assert.ok(!/<(?:script|image|foreignObject)\b/.test(icon));
      assert.ok((icon.match(/Gradient id=/g) ?? []).length >= 2);
      const tooltip = printRelicEffect(relic.effects[0]);
      assert.equal(tooltip.includes("%"), family.percent);
      assert.ok(!tooltip.includes("absorbPercent") && !tooltip.includes("reducePercentDamage"));
      assert.ok(statInfoFor(stat).className.endsWith(element));
    });
    for (let level = 1; level <= 5; level += 1) {
      check(() => {
        const player = new Creature("player", {
          elements: Object.fromEntries(elements.map((key) => [key, { [family.field]: 7 }])),
        });
        const before = structuredClone(player.stats);
        const equipped = equipRelic(player, relic, level);
        assert.equal(read(player, stat), 7 + family.values[level - 1]);
        const expected = structuredClone(before);
        (expected.elements[element] as any)[family.field] = 7 + family.values[level - 1];
        assert.deepEqual(player.stats, expected, `Only ${stat} changes on equip`);
        const restored = new Creature();
        restored.restoreSerializedState(player);
        const runtime = restoreRelic(restored, relic, level);
        assert.deepEqual(restored.stats, player.stats, "Restore never duplicates bonuses");
        deleteRelic(restored, runtime);
        assert.deepEqual(restored.stats, before);
        deleteRelic(player, equipped);
        assert.deepEqual(player.stats, before, "Removal restores original stats");
      });
    }
    check(() => {
      const player = new Creature();
      let current = equipRelic(player, relic, 1);
      for (let level = 2; level <= 5; level += 1) {
        deleteRelic(player, current);
        current = equipRelic(player, relic, level);
        assert.equal(read(player, stat), family.values[level - 1], "Upgrades replace, not stack");
      }
      deleteRelic(player, current);
      assert.equal(read(player, stat), 0);
    });
    check(() => {
      const matching = getCreatureTemplates().filter((template) => template.relics.allowedRelicTags?.includes(element));
      assert.ok(matching.length > 0, `${element} has matching monsters`);
      for (const template of matching) {
        assert.ok(template.relics.allowed.includes(relic.id));
        assert.ok(template.relics.roomSpawn.pool.includes(relic.id));
      }
    });
    if (family.field !== "control") {
      check(() => {
        const attacker = new Creature("player");
        const defender = new Creature("enemy", { maxHp: 1000, hpRegen: 0 });
        equipRelic(defender, relic, 5);
        const projectile = createAutoAttackProjectile(attacker, defender);
        projectile.damages = [{ element, amount: 100 }];
        projectile.totalDamage = 100;
        const hit = resolveCreatureHit(projectile, defender)!;
        if (family.field === "absorbPercent") { near(hit.absorbedDamage, 36); near(hit.hpDamage, 64); }
        if (family.field === "absorbFlat") { near(hit.absorbedDamage, 54); near(hit.hpDamage, 46); }
        if (family.field === "reducePercentDamage") { near(hit.reducedDamage, 52); near(hit.hpDamage, 48); }
        if (family.field === "reduceFlatDamage") { near(hit.reducedDamage, 64); near(hit.hpDamage, 36); }
        assert.ok(hit.totalDamage >= 0);
      });
    }
  }
}
check(() => {
  const creature = new Creature();
  const active = families.flatMap((family) => family.ids.map((id) => equipRelic(creature, get(id), 5)));
  for (const family of families) for (const element of elements) {
    assert.equal(read(creature, `elements.${element}.${family.field}`), family.values[4]);
  }
  for (const relic of active.reverse()) deleteRelic(creature, relic);
  for (const family of families) for (const element of elements) assert.equal(read(creature, `elements.${element}.${family.field}`), 0);
});
check(() => {
  const attacker = new Creature();
  const defender = new Creature("enemy", { maxHp: 1000 });
  for (const family of families.slice(0, 4)) equipRelic(defender, get(family.ids[0]), 1);
  const projectile = createAutoAttackProjectile(attacker, defender);
  projectile.damages = [{ element: "physical", amount: 100 }]; projectile.totalDamage = 100;
  const hit = resolveCreatureHit(projectile, defender)!;
  near(hit.absorbedDamage, 15); near(hit.hpDamage, 100 * .94 - 9 - (100 * .94 - 9) * .08 - 12);
});
check(() => {
  const attacker = new Creature(); const defender = new Creature("enemy", { maxHp: 1000 });
  equipRelic(defender, get("stone-maw"), 5);
  defender.stats.elements.physical.currentAbsorbedPower = defender.stats.elements.physical.maxAbsorbedPower;
  const p = createAutoAttackProjectile(attacker, defender); p.damages = [{ element: "physical", amount: 100 }]; p.totalDamage = 100;
  near(resolveCreatureHit(p, defender)!.absorbedDamage, 0);
});
check(() => {
  const target = new Creature("enemy", { maxHp: 1000 }); const attacker = new Creature();
  equipRelic(target, get("granite-aegis"), 5); equipRelic(target, get("iron-lamella"), 5);
  const p = createAutoAttackProjectile(attacker, target); p.damages = [{ element: "physical", amount: 100 }];p.totalDamage = 100;
  near(resolveCreatureHit(p, target)!.totalDamage, 0);
});
check(() => {
  const target = new Creature("enemy", { maxHp: 1000 }); const attacker = new Creature();
  equipRelic(target, get("granite-aegis"), 5);
  const p = createAutoAttackProjectile(attacker, target);p.damages = [{ element: "fire", amount: 100 }];p.totalDamage = 100;
  near(resolveCreatureHit(p, target)!.hpDamage, 100);
});
console.log(JSON.stringify({ relics: 20, levelsPerRelic: 5, checksPassed: checks }, null, 2));
