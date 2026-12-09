import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StructuredJsonEditor } from "../../client/src/developer/shared/StructuredJsonEditor";

test("soul effect editor protects action and trigger and renders one number list", () => {
  const effect = { trigger: "onEquipe", act: "addFlatStat", parameters: { stat: "maxHp" }, values: [0, -2, 4, 8] };
  const before = JSON.stringify(effect);
  const markup = renderToStaticMarkup(<StructuredJsonEditor value={effect} where="relic.effects.0" compactNumberArrays protectEffectIdentity lockRootIdentity={false} onChange={() => { throw new Error("Rendering cannot edit a draft"); }} />);
  assert.match(markup, /\[0,-2,4,8\]/);
  assert.doesNotMatch(markup, /Remove relic\.effects\.0\.trigger/);
  assert.doesNotMatch(markup, /Remove relic\.effects\.0\.act/);
  assert.doesNotMatch(markup, /Remove relic\.effects\.0\.values\.0/);
  assert.equal(JSON.stringify(effect), before);
});

test("ordinary array editing remains available without compact mode", () => {
  const markup = renderToStaticMarkup(<StructuredJsonEditor value={[2, 3]} where="relic.values" onChange={() => {}} />);
  assert.match(markup, /Remove relic\.values\.0/);
});
