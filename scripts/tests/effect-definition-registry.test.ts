import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import vocabulary from "../../shared/relicEditorContract.json";
import {
  ACTION_DEFINITIONS,
  compatibleTriggersForEffect,
  EFFECT_CREATOR_ACTIONS,
  EFFECT_CREATOR_TRIGGERS,
  EFFECT_PARAMETERS,
  TRIGGER_DEFINITIONS,
} from "../../shared/effectDefinitionRegistry";
import { validateRelicDefinition } from "../../shared/relicEditorSchema";
import { executeAct, resolveActAmount } from "../../client/src/lib/relicEffects/acts";
import { executeCompletedResourceGain } from "../../client/src/lib/relicEffects/completedResources";
import { runTrigger } from "../../client/src/lib/relicEffects/triggers";

test("effect definition registry covers every generated trigger and action identifier", () => {
  for (const trigger of vocabulary.triggers) {
    assert.ok(TRIGGER_DEFINITIONS[trigger], `Missing trigger metadata for ${trigger}`);
  }
  for (const action of vocabulary.acts) {
    assert.ok(ACTION_DEFINITIONS[action], `Missing action metadata for ${action}`);
  }
});

test("event facts and compatible paths only reference generated vocabulary", () => {
  for (const definition of Object.values(TRIGGER_DEFINITIONS)) {
    for (const fact of definition.eventParameters ?? []) {
      assert.ok(EFFECT_PARAMETERS[fact], `${definition.id} references unknown event fact ${fact}`);
    }
  }
  for (const action of vocabulary.acts) {
    for (const trigger of compatibleTriggersForEffect({ act: action })) {
      assert.ok(vocabulary.triggers.includes(trigger), `${action} references unknown trigger ${trigger}`);
    }
  }
});

test("narrow structured mechanics retain their required trigger paths", () => {
  assert.deepEqual(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "firstHitDodge" } }), ["onIncomingHit"]);
  assert.deepEqual(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "preventDeath" } }), ["onBeforeDeath"]);
  assert.deepEqual(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "maintainStatFormula" } }), ["periodically"]);
  assert.deepEqual(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "grantAlliesResource" } }), ["onDeath"]);
  assert.deepEqual(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "grantAlliesTimedBuff" } }), ["onDeath"]);
  assert.deepEqual(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "curseKiller" } }), ["onDeath"]);
  assert.ok(compatibleTriggersForEffect({ act: "structured", mechanic: { kind: "sequence" } }).includes("onDeath"));
});

test("requested broadly reusable actions are available for every selectable trigger", () => {
  const selectableTriggers = vocabulary.triggers.filter(
    trigger => TRIGGER_DEFINITIONS[trigger]?.status !== "unavailable",
  );
  for (const action of ["addFlatStat", "extraAutoAttack", "giveStatsBasedOnStat", "grantStacks", "castSpell"]) {
    assert.deepEqual(compatibleTriggersForEffect({ act: action }), selectableTriggers, action);
  }
});

test("Effect Creator omits confusing actions without removing runtime vocabulary", () => {
  assert.ok(vocabulary.acts.includes("modifyHealingBasedOnStack"));
  assert.ok(vocabulary.acts.includes("dodgeHit"));
  assert.ok(!EFFECT_CREATOR_ACTIONS.includes("modifyHealingBasedOnStack"));
  assert.ok(!EFFECT_CREATOR_ACTIONS.includes("dodgeHit"));
});

test("Effect Creator omits internal removal cleanup while retaining its runtime identifier", () => {
  assert.ok(vocabulary.triggers.includes("onDelete"));
  assert.ok(!EFFECT_CREATOR_TRIGGERS.includes("onDelete"));
});

test("normal ailment authoring paths belong to the creature, not an elemental bucket", () => {
  for (const stat of ["burnChance", "burnDurationSeconds", "burnDamagePercent", "bleedChance", "chillChance", "freezeChance", "shockChance", "burnSpreadChance"]) {
    assert.ok(vocabulary.statPaths.includes(stat), stat);
  }
  assert.ok(!vocabulary.statPaths.includes("elements.fire.igniteChance"));
  assert.ok(!vocabulary.statPaths.includes("elements.physical.bleedChance"));
  assert.ok(!vocabulary.statPaths.includes("elements.cold.freezeChance"));
  assert.ok(!vocabulary.statPaths.includes("elements.light.shockChance"));
  assert.ok(vocabulary.statPaths.includes("elements.light.conductivity"));
});

test("every shipped relic effect is represented by its exact compatibility path", () => {
  const relicDirectory = new URL("../../client/src/config/relics/", import.meta.url);
  for (const filename of readdirSync(relicDirectory).filter(filename => filename.endsWith(".json"))) {
    const relic = JSON.parse(readFileSync(new URL(filename, relicDirectory), "utf8"));
    for (const effect of relic.effects ?? []) {
      assert.ok(
        compatibleTriggersForEffect(effect).includes(effect.trigger),
        `${filename}: ${effect.trigger} -> ${effect.act}${effect.mechanic?.kind ? ` (${effect.mechanic.kind})` : ""} is missing from the effect registry`,
      );
    }
  }
});

test("receipt actions accept formula amounts without a bespoke trigger-action definition", () => {
  const issues = validateRelicDefinition({
    id: "formula-receipt-test",
    name: "Formula receipt test",
    description: "Test-only validation fixture.",
    tags: ["test"], tier: "common", type: "test", maxLevel: 1,
    effects: [
      {
        trigger: "onHeal", act: "gainFlatAmountStat", parameters: { stat: "maxHp" }, values: [50],
        amount: { calc: "divide", values: [{ calc: "multiply", values: [{ scope: "event", path: "healing" }, { levels: [50] }] }, 100] },
      },
      {
        trigger: "onHeal", act: "gainFlatAmountStat", parameters: { stat: "currentMana" }, values: [50],
        amount: { calc: "divide", values: [{ calc: "multiply", values: [{ scope: "event", path: "healing" }, { levels: [50] }] }, 100] },
      },
      {
        trigger: "onHeal", act: "reduceCooldown", parameters: { spellTarget: "allSpells", amountMode: "milliseconds" }, values: [100],
        amount: { calc: "multiply", values: [{ scope: "event", path: "healing" }, { levels: [10] }] },
      },
    ],
  });
  assert.deepEqual(issues, []);
});

test("direct action formulas resolve receipt facts for resource restores and persistent stat grants", () => {
  const amount = { calc: "divide", values: [{ calc: "multiply", values: [{ scope: "event", path: "healing" }, { levels: [50] }] }, 100] } as const;
  for (const stat of ["currentMana", "maxHp"]) {
    assert.equal(resolveActAmount({
      creature: {} as any, effect: { trigger: "onHeal", act: "gainFlatAmountStat", parameters: { stat }, values: [1], amount },
      level: 1, relicId: "formula-receipt-test", trigger: "onHeal", event: { healing: 80 },
    }), 40);
  }
});

test("zero direct gain does not restore a resource or consume its event cooldown", () => {
  let calls = 0;
  const creature = { id: "owner", gainHealth: () => { calls++; return 1; } } as any;
  const effect = { trigger: "onAutoAttack", act: "gainFlatAmountStat", parameters: { stat: "currentHp" }, values: [9], amount: 0, internalCooldownSeconds: [5], internalCooldownPolicy: "fixed" } as any;
  const entry = { effect, relicId: "zero-gain" } as any;
  assert.equal(resolveActAmount({ creature, effect, level: 1, relicId: "zero-gain", trigger: "onAutoAttack" }), 0);
  assert.equal(executeAct({ creature, effect, level: 1, relicId: "zero-gain", trigger: "onAutoAttack" }), undefined);
  assert.equal(runTrigger({ creature, entry, level: 1 }), undefined);
  assert.equal(calls, 0);
  assert.equal(entry.effectReadyAt, undefined);
});

test("zero completed-event resource gain rolls back its cooldown before the next positive event", () => {
  let granted = 0;
  const creature = { id: "owner", isAlive: () => true, gainMana: (amount: number) => { granted += amount; return amount; } } as any;
  const effect = { trigger: "onManaOffered", act: "gainFlatAmountStat", parameters: { stat: "currentMana" }, values: [1], amount: { scope: "event", path: "manaOverflow" }, internalCooldownSeconds: [5], internalCooldownPolicy: "fixed" } as any;
  const entry = { effect, relicId: "zero-completed-gain" } as any;
  const active = { relic: { id: "zero-completed-gain" }, level: 1, effects: [entry] } as any;
  executeCompletedResourceGain(active, entry, { creature, trigger: "onManaOffered", facts: { manaOverflow: 0 }, now: 1000 });
  assert.equal(granted, 0);
  assert.equal(entry.effectReadyAt, undefined);
  executeCompletedResourceGain(active, entry, { creature, trigger: "onManaOffered", facts: { manaOverflow: 3 }, now: 1000 });
  assert.equal(granted, 3);
  assert.equal(entry.effectReadyAt, 6000);
});

test("safe formulas and rule conditions can read registered counters alongside trigger facts", () => {
  const effect = {
    trigger: "onOverheal", act: "gainFlatAmountStat", parameters: { stat: "currentMana" }, values: [10],
    amount: { calc: "multiply", values: [{ counter: { scope: "caster", id: "autoAttacksPerformedNumber.thisRoom" } }, { levels: [4] }] },
    condition: { type: "rule", parameters: { rule: { left: { scope: "event", path: "overheal" }, op: "gt", right: 0 } } },
  };
  assert.deepEqual(validateRelicDefinition({
    id: "counter-variable-test", name: "Counter variable test", description: "Test-only validation fixture.",
    tags: ["test"], tier: "common", type: "test", maxLevel: 1, effects: [effect],
  }), []);
  assert.equal(resolveActAmount({
    creature: { getCounter: () => 3 } as any, effect, level: 1, relicId: "counter-variable-test", trigger: "onOverheal", event: { overheal: 25 },
  }), 12);
});

test("lifecycle mechanics validate their explicit living-recipient contracts", () => {
  const issues = validateRelicDefinition({
    id: "lifecycle-mechanics-test",
    name: "Lifecycle mechanics test",
    description: "Test-only validation fixture.",
    tags: ["test"], tier: "common", type: "test", maxLevel: 1,
    effects: [
      { trigger: "onBeforeDeath", act: "structured", parameters: {}, values: [1], mechanic: { kind: "preventDeath", group: "deathPrevention", healthPercent: [25], manaPercent: [50], invulnerabilitySeconds: [2], cooldown: [60] } },
      { trigger: "onDeath", act: "structured", parameters: {}, values: [1], mechanic: { kind: "grantAlliesTimedBuff", id: "last-stand", name: "Last Stand", durationSeconds: [5], maxLevels: [1], levelsPerApplication: [1], stats: [{ stat: "maxHp", values: [20] }], rangeMeters: 8, includeSelf: false } },
      { trigger: "onDeath", act: "structured", parameters: {}, values: [1], mechanic: { kind: "curseKiller", statusId: "shock", effectPercent: [20], durationSeconds: [3] } },
    ],
  });
  assert.deepEqual(issues, []);
});

test("a structured sequence composes immediate on-death effects in order without enabling dead-caster spells", () => {
  const base = {
    id: "funeral-sequence-test", name: "Funeral sequence test", description: "Test-only validation fixture.",
    tags: ["test"], tier: "common", type: "test", maxLevel: 1,
  };
  const sequence = {
    kind: "sequence", steps: [
      { id: "help-allies", mechanic: { kind: "grantAlliesResource", resource: "health", amount: [30], rangeMeters: 8, includeSelf: false } },
      { id: "curse-killer", rules: { left: { scope: "event", path: "landed" }, op: "eq", right: true }, mechanic: { kind: "sequence", steps: [
        { id: "shock", mechanic: { kind: "curseKiller", statusId: "shock", effectPercent: [20], durationSeconds: [3] } },
      ] } },
    ],
  };
  assert.deepEqual(validateRelicDefinition({ ...base, effects: [{ trigger: "onDeath", act: "structured", parameters: {}, values: [1], mechanic: sequence }] }), []);
  const invalid = structuredClone(sequence) as any;
  invalid.steps[1].mechanic.steps[0].mechanic = { kind: "gainResource", resource: "mana", amount: [10], cooldown: [1] };
  assert.ok(validateRelicDefinition({ ...base, id: "invalid-funeral-sequence-test", effects: [{ trigger: "onDeath", act: "structured", parameters: {}, values: [1], mechanic: invalid }] }).some(issue => issue.message.includes("On-death sequences")));
});

test("repeatable event effects accept an internal cooldown, while lifecycle effects do not", () => {
  const base = { id: "internal-cooldown-test", name: "Internal cooldown test", description: "Test-only validation fixture.", tags: ["test"], tier: "common", type: "test", maxLevel: 2 };
  const repeatable = { trigger: "onOverheal", act: "gainFlatAmountStat", parameters: { stat: "currentMana" }, values: [4, 8], internalCooldownSeconds: [2, 1], internalCooldownPolicy: "fixed" };
  assert.deepEqual(validateRelicDefinition({ ...base, effects: [repeatable] }), []);
  assert.ok(validateRelicDefinition({ ...base, id: "invalid-internal-cooldown-test", effects: [{ ...repeatable, trigger: "onEquipe" }] }).some(issue => issue.message.includes("repeatable committed event")));
});
