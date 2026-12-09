import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { effectDraft, EffectTemplateBuilder } from "../../client/src/developer/effect-creator/EffectTemplateBuilder";
import { mechanicDraft } from "../../client/src/developer/effect-creator/mechanicDrafts";
import { RELIC_EDITOR_CONTRACT, validateRelicDefinition } from "../../shared/relicEditorSchema";

const validateEffect = (effect: Record<string, any>) => validateRelicDefinition({
  id: "effect-creator-draft", name: "Effect Creator draft", description: "Authoring coverage",
  tags: [], tier: "common", type: "normal", dropRestricted: true, maxLevel: 3, effects: [effect],
});

test("ordinary action drafts provide the schema-required fields", () => {
  const cases: Array<[string, string]> = [
    ["onEquipe", "addFlatStat"], ["onAutoAttack", "gainFlatAmountStat"],
    ["onAutoAttack", "extraAutoAttack"], ["periodically", "giveStatsBasedOnStat"],
    ["onEquipe", "giveStatsBasedOnStack"], ["onAutoAttack", "giveStatsBasedOnStack"],
    ["onAutoAttack", "grantStacks"], ["onAutoAttack", "reduceCooldown"],
    ["periodically", "castSpell"], ["onAutoAttack", "structured"], ["onAutoAttack", "addHitDamageMark"],
  ];
  for (const [trigger, act] of cases) {
    const draft = effectDraft(trigger, act, 3);
    if (act === "grantStacks") draft.parameters.stackRelicId = "recipient-relic";
    assert.deepEqual(validateEffect(draft), [], `${trigger} / ${act}`);
  }
});

test("stack action uses distinct equip stat and event resource destinations", () => {
  assert.deepEqual(effectDraft("onEquipe", "giveStatsBasedOnStack", 1).parameters,
    { stackId: "new-stack", statGiven: "maxHp", operation: "multiply" });
  assert.deepEqual(effectDraft("onAutoAttack", "giveStatsBasedOnStack", 1).parameters,
    { stackId: "new-stack", statGiven: "currentMana", operation: "multiply" });
  const wrong = effectDraft("onEquipe", "giveStatsBasedOnStack", 1);
  wrong.parameters.statGiven = "currentMana";
  assert.ok(validateEffect(wrong).some(issue => issue.message.includes("reversible numeric stat")));
});

test("legacy incomplete stack templates show missing controls without being rewritten", () => {
  const effect = { trigger: "onEquipe", act: "giveStatsBasedOnStack", parameters: { stackId: "edge" }, values: [1] };
  const before = JSON.stringify(effect);
  const markup = renderToStaticMarkup(<EffectTemplateBuilder template={{ name: "Legacy", maxLevel: 1, effects: [effect] }} onChange={() => { throw new Error("Rendering must not change a saved template"); }} />);
  assert.match(markup, /Completed stack ID/);
  assert.match(markup, /Reversible stat to grant/);
  assert.match(markup, /Choose an operation/);
  assert.equal(JSON.stringify(effect), before);
});

test("each registered structured kind has a new-payload draft", () => {
  for (const kind of RELIC_EDITOR_CONTRACT.mechanicKinds) {
    assert.equal(mechanicDraft(kind, 3, "onAutoAttack")?.kind, kind, kind);
  }
  assert.deepEqual(validateEffect({ ...effectDraft("onAutoAttack", "structured", 3), mechanic: mechanicDraft("gainResourceByFormula", 3, "onAutoAttack") }), []);
});

test("existing equip and event stack relic definitions remain valid and unchanged by rendering", () => {
  for (const filename of ["ashen-covenant.json", "mana-rhythm.json", "stack-lab-relay.json"]) {
    const relic = JSON.parse(readFileSync(new URL(`../../client/src/config/relics/${filename}`, import.meta.url), "utf8"));
    const before = JSON.stringify(relic);
    assert.deepEqual(validateRelicDefinition(relic), [], filename);
    for (const effect of relic.effects.filter((item: any) => ["giveStatsBasedOnStack", "grantStacks"].includes(item.act))) {
      renderToStaticMarkup(<EffectTemplateBuilder template={{ ...relic, effects: [effect] }} onChange={() => { throw new Error("Rendering must not modify a relic"); }} />);
    }
    assert.equal(JSON.stringify(relic), before, filename);
  }
});


test("individual effects expose existing rules without rewriting them", () => {
  const effect = { trigger: "periodically", act: "addFlatStat", parameters: { stat: "freezeChance" }, values: [5], rules: { left: { resource: { scope: "caster", pool: "hp", measure: "percent" } }, op: "lt", right: 50 } };
  const before = JSON.stringify(effect);
  const markup = renderToStaticMarkup(<EffectTemplateBuilder template={{ name: "Rule", maxLevel: 1, effects: [effect] }} onChange={() => { throw new Error("Rendering must not alter rules"); }} />);
  assert.match(markup, /Effect rule/);
  assert.equal(JSON.stringify(effect), before);
});

test("rules are not offered on an equip stat path that ignores them", () => {
  const effect = effectDraft("onEquipe", "addFlatStat", 1);
  const markup = renderToStaticMarkup(<EffectTemplateBuilder template={{ name: "Equip", maxLevel: 1, effects: [effect] }} onChange={() => {}} />);
  assert.doesNotMatch(markup, /Add effect rule/);
});


test("embedded spell damage calculation type is selectable without rewriting a saved formula", () => {
  const effect = effectDraft("periodically", "castSpell", 2);
  effect.spell.damage = { stat: "maxHp", percentages: [18, 22] };
  const before = JSON.stringify(effect);
  const markup = renderToStaticMarkup(<EffectTemplateBuilder template={{ name: "Spell", maxLevel: 2, effects: [effect] }} onChange={() => { throw new Error("Rendering must not change damage"); }} />);
  assert.match(markup, /Damage calculation/);
  assert.match(markup, /Percentage of a stat or stack count/);
  assert.equal(JSON.stringify(effect), before);
});
