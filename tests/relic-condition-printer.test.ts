import assert from "node:assert/strict";
import test from "node:test";
import slipstreamVeil from "../client/src/config/relics/slipstream-veil.json";
import { describeRelicCondition, describeRelicEffect, printRelicCondition } from "../client/src/lib/relicEffects/printer";

const effect = slipstreamVeil.effects[0];

test("movement-speed projectile conditions use player-facing language", () => {
  const text = printRelicCondition(effect, { level: 3, maxLevel: slipstreamVeil.maxLevel });

  assert.equal(
    text,
    "Condition: Only incoming spell projectiles moving slower than 160% of a movement-based limit can be dodged. That limit is 100 times your movement speed squared. Auto attacks and direct area or aura hits cannot be dodged this way",
  );
  assert.ok(!text.includes("max(0"));
  assert.ok(!text.includes("^"));
  assert.ok(!text.includes("×"));
});

test("the shared condition formatter retains rank-aware values", () => {
  const result = describeRelicCondition(effect.condition!, { rankMode: "inline", maxLevel: slipstreamVeil.maxLevel });
  const effectResult = describeRelicEffect(effect, { rankMode: "inline", maxLevel: 5 });

  assert.match(result.text ?? "", /movement-based limit/);
  assert.equal(effectResult.rankValues.length, 1);
  assert.match(effectResult.conditions[0], /\uE000R0\uE001/);
});
