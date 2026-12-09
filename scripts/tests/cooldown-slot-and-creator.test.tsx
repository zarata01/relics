import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { reduceSkillCooldowns, type ReduceCooldownResult } from "../../client/src/lib/relicEffects/reduceCooldown";
import { EffectTemplateBuilder, effectDraft } from "../../client/src/developer/effect-creator/EffectTemplateBuilder";
import { validateRelicDefinition } from "../../shared/relicEditorSchema";

const action: ReduceCooldownResult = { kind: "reduceCooldown", spellTarget: "spellSlot", spellSlot: 3, amount: 1000, amountMode: "milliseconds" };
const skills = [{ key: "0", slot: 1, spellId: "same", baseCooldownSeconds: 10 }, { key: "2", slot: 3, spellId: "same", baseCooldownSeconds: 10 }, { key: "4", slot: 5, spellId: "other", baseCooldownSeconds: 20 }];
test("slot selection preserves sparse slots and distinguishes identical spell IDs", () => {
  assert.deepEqual(reduceSkillCooldowns({ "0": 9000, "2": 9000, "4": 9000 }, skills, null, action, 1000), { "0": 9000, "2": 8000, "4": 9000 });
  assert.deepEqual(reduceSkillCooldowns({ "0": 9000 }, skills, null, { ...action, spellSlot: 2 }, 1000), { "0": 9000 });
  assert.deepEqual(reduceSkillCooldowns({ "0": 9000, "2": 9000 }, skills, null, { ...action, spellSlot: undefined }, 1000), { "0": 9000, "2": 9000 });
});
test("percent, expired timer, last spell and existing spell-ID modes retain their semantics", () => {
  assert.deepEqual(reduceSkillCooldowns({ "0": 1000, "2": 9000 }, skills, null, { ...action, amount: 50, amountMode: "baseCooldownPercent" }, 1000), { "0": 1000, "2": 4000 });
  assert.deepEqual(reduceSkillCooldowns({ "0": 9000, "2": 9000 }, skills, "0", { ...action, spellTarget: "lastSpellUsed" }, 1000), { "0": 8000, "2": 9000 });
  assert.deepEqual(reduceSkillCooldowns({ "0": 9000, "2": 9000 }, skills, null, { ...action, spellTarget: "specificSpell", spell: "same" }, 1000), { "0": 8000, "2": 8000 });
});
test("slot schema accepts 1–5 and rejects missing or invalid slots", () => {
  const effect = effectDraft("onAutoAttack", "reduceCooldown", 1);
  const validate = (slot: unknown) => validateRelicDefinition({ id:"slot-test", name:"Slot", description:"", tags:[], tier:"common", type:"normal", maxLevel:1, effects:[{...effect, parameters:{...effect.parameters, spellTarget:"spellSlot", ...(slot === undefined ? {} : {spellSlot:slot})}}] });
  assert.deepEqual(validate(3), []);
  for (const slot of [undefined, 0, 6, 1.5]) assert.ok(validate(slot).length);
});
test("stat coefficient and operation appear only in their dedicated controls", () => {
  const effect = effectDraft("periodically", "giveStatsBasedOnStat", 1);
  const markup = renderToStaticMarkup(<EffectTemplateBuilder template={{name:"Sample",maxLevel:1,effects:[effect]}} onChange={() => { throw new Error("Rendering must not mutate"); }} />);
  assert.match(markup, /Source × coefficient/);
  assert.match(markup, /Coefficient/);
  assert.doesNotMatch(markup, /Reset template\.effects\.0\.parameters\.operation/);
});
