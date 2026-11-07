import righteousFire from "@/config/relics/soul-fire-righteous-fire.json";
import { normalizeRelicDefinition } from "@shared/readableRelic.mjs";
import specialization0 from "@/config/relics/soul-projectiles-forked-sigil.json";
import specialization1 from "@/config/relics/soul-projectiles-flightcraft.json";
import specialization2 from "@/config/relics/soul-projectiles-quickstring.json";
import specialization3 from "@/config/relics/soul-projectiles-true-aim.json";
import specialization4 from "@/config/relics/soul-area-expanse.json";
import specialization5 from "@/config/relics/soul-area-blastcraft.json";
import specialization6 from "@/config/relics/soul-area-pulseweave.json";
import specialization7 from "@/config/relics/soul-area-aftershock.json";
import specialization8 from "@/config/relics/soul-support-restoration.json";
import specialization9 from "@/config/relics/soul-support-bulwark-script.json";
import specialization10 from "@/config/relics/soul-support-merciful-tempo.json";
import specialization11 from "@/config/relics/soul-support-lasting-grace.json";
import fireAdvanced0 from "@/config/relics/soul-fire-cautery-ward.json";
import fireAdvanced1 from "@/config/relics/soul-fire-ember-communion.json";
import fireAdvanced2 from "@/config/relics/soul-fire-hollow-furnace.json";
import fireAdvanced3 from "@/config/relics/soul-fire-bloodfire-edge.json";
import fireAdvanced4 from "@/config/relics/soul-fire-cinder-rebound.json";
import fireAdvanced5 from "@/config/relics/soul-fire-mercy-furnace.json";
import fireAdvanced6 from "@/config/relics/soul-fire-pyromantic-ledger.json";
import fireAdvanced7 from "@/config/relics/soul-fire-crucible-lance.json";
import fireAdvanced8 from "@/config/relics/soul-fire-living-kiln.json";
import fireAdvanced9 from "@/config/relics/soul-fire-sanguine-foundry.json";
import fireAdvanced10 from "@/config/relics/soul-fire-phoenix-reservoir.json";
import fireAdvanced11 from "@/config/relics/soul-fire-sunscar-covenant.json";
import lifeRegen0 from "@/config/relics/soul-life-quick-sap.json";
import lifeRegen1 from "@/config/relics/soul-life-deep-pulse.json";
import lifeRegen2 from "@/config/relics/soul-life-quick-current.json";
import lifeRegen3 from "@/config/relics/soul-life-deep-reservoir.json";
import lifeRegen4 from "@/config/relics/soul-life-rootbound-vow.json";
import lifeRegen5 from "@/config/relics/soul-life-overgrowth-nova.json";
import chaosExtra0 from "@/config/relics/soul-chaos-chromatic-bastion.json";
import chaosExtra1 from "@/config/relics/soul-chaos-wild-dice.json";
import chaosExtra2 from "@/config/relics/soul-chaos-mana-oblivion.json";
import chaosExtra3 from "@/config/relics/soul-chaos-blood-bargain.json";
import chaosExtra4 from "@/config/relics/soul-chaos-fate-rebound.json";
import chaosSoul0 from "@/config/relics/soul-chaos-entropy-seed.json";
import chaosSoul1 from "@/config/relics/soul-chaos-fractured-guard.json";
import chaosSoul2 from "@/config/relics/soul-chaos-unbound-step.json";
import chaosSoul3 from "@/config/relics/soul-chaos-hunger-knot.json";
import chaosSoul4 from "@/config/relics/soul-chaos-drift-coil.json";
import chaosSoul5 from "@/config/relics/soul-chaos-thrift-sigil.json";
import chaosSoul6 from "@/config/relics/soul-chaos-null-vessel.json";
import chaosSoul7 from "@/config/relics/soul-chaos-iron-fang.json";
import chaosSoul8 from "@/config/relics/soul-chaos-stone-script.json";
import chaosSoul9 from "@/config/relics/soul-chaos-rebound-well.json";
import chaosSoul10 from "@/config/relics/soul-chaos-afterimage-well.json";
import chaosSoul11 from "@/config/relics/soul-chaos-gore-harvest.json";
import chaosSoul12 from "@/config/relics/soul-chaos-soul-scavenger.json";
import chaosSoul13 from "@/config/relics/soul-chaos-null-stitch.json";
import chaosSoul14 from "@/config/relics/soul-chaos-weightless-fury.json";
import chaosSoul15 from "@/config/relics/soul-chaos-iron-lattice.json";
import chaosSoul16 from "@/config/relics/soul-chaos-blood-tempo.json";
import chaosSoul17 from "@/config/relics/soul-chaos-stone-mouth.json";
import chaosSoul18 from "@/config/relics/soul-chaos-iron-repulse.json";
import chaosSoul19 from "@/config/relics/soul-chaos-feint-volley.json";
import chaosSoul20 from "@/config/relics/soul-chaos-execution-surge.json";
import chaosSoul21 from "@/config/relics/soul-chaos-ward-siphon.json";
import chaosSoul22 from "@/config/relics/soul-chaos-mana-cleaver.json";
import chaosSoul23 from "@/config/relics/soul-chaos-fracture-mantle.json";
import chaosSoul24 from "@/config/relics/soul-chaos-echo-prism.json";
import chaosSoul25 from "@/config/relics/soul-chaos-survival-knot.json";
import chaosSoul26 from "@/config/relics/soul-chaos-entropy-crown.json";
import chaosSoul27 from "@/config/relics/soul-chaos-endless-pursuit.json";
import chaosSoul28 from "@/config/relics/soul-chaos-shard-lottery.json";
import lifeSoul0 from "@/config/relics/soul-life-thornseed.json";
import lifeSoul1 from "@/config/relics/soul-life-briar-script.json";
import lifeSoul2 from "@/config/relics/soul-life-bloomguard.json";
import lifeSoul3 from "@/config/relics/soul-life-sap-relay.json";
import lifeSoul4 from "@/config/relics/soul-life-thorn-volley.json";
import lifeSoul5 from "@/config/relics/soul-life-verdant-pulse.json";
import lifeSoul6 from "@/config/relics/soul-life-renewal-lance.json";
import lifeSoul7 from "@/config/relics/soul-life-overflow-bark.json";
import lifeSoul8 from "@/config/relics/soul-life-briar-covenant.json";
import lifeSoul9 from "@/config/relics/soul-life-life-ledger.json";
import lifeSoul10 from "@/config/relics/soul-life-worldtree-sanctuary.json";
import lifeSoul11 from "@/config/relics/soul-life-lifebloom-apotheosis.json";
import lightningSoul0 from "@/config/relics/soul-lightning-copper-root.json";
import lightningSoul1 from "@/config/relics/soul-lightning-storm-command.json";
import lightningSoul2 from "@/config/relics/soul-lightning-spark-fang.json";
import lightningSoul3 from "@/config/relics/soul-lightning-copper-lamella.json";
import lightningSoul4 from "@/config/relics/soul-lightning-storm-mantle.json";
import lightningSoul5 from "@/config/relics/soul-lightning-charge-vessel.json";
import lightningSoul6 from "@/config/relics/soul-lightning-arc-sieve.json";
import lightningSoul7 from "@/config/relics/soul-lightning-static-contact.json";
import lightningSoul8 from "@/config/relics/soul-lightning-volt-script.json";
import lightningSoul9 from "@/config/relics/soul-lightning-faraday-carapace.json";
import lightningSoul10 from "@/config/relics/soul-lightning-storm-reservoir.json";
import lightningSoul11 from "@/config/relics/soul-lightning-stormneedle.json";
import lightningSoul12 from "@/config/relics/soul-lightning-grounding-reprisal.json";
import lightningSoul13 from "@/config/relics/soul-lightning-current-relay.json";
import lightningSoul14 from "@/config/relics/soul-lightning-arc-verdict.json";
import lightningSoul15 from "@/config/relics/soul-lightning-grounded-soul.json";
import lightningSoul16 from "@/config/relics/soul-lightning-storm-sanctuary.json";
import lightningSoul17 from "@/config/relics/soul-lightning-conductive-brand.json";
import lightningSoul18 from "@/config/relics/soul-lightning-faraday-refuge.json";
import lightningSoul19 from "@/config/relics/soul-lightning-voltaic-equilibrium.json";
import lightningSoul20 from "@/config/relics/soul-lightning-storm-cascade.json";
import coldSoul0 from "@/config/relics/soul-cold-rime-root.json";
import coldSoul1 from "@/config/relics/soul-cold-winter-command.json";
import coldSoul2 from "@/config/relics/soul-cold-ice-fang.json";
import coldSoul3 from "@/config/relics/soul-cold-frost-lamella.json";
import coldSoul4 from "@/config/relics/soul-cold-snow-mantle.json";
import coldSoul5 from "@/config/relics/soul-cold-glacier-vessel.json";
import coldSoul6 from "@/config/relics/soul-cold-rime-sieve.json";
import coldSoul7 from "@/config/relics/soul-cold-ice-script.json";
import coldSoul8 from "@/config/relics/soul-cold-crystal-heart.json";
import coldSoul9 from "@/config/relics/soul-cold-glacial-carapace.json";
import coldSoul10 from "@/config/relics/soul-cold-thaw-wellspring.json";
import coldSoul11 from "@/config/relics/soul-cold-hail-spindle.json";
import coldSoul12 from "@/config/relics/soul-cold-rime-reprisal.json";
import coldSoul13 from "@/config/relics/soul-cold-winter-ledger.json";
import coldSoul14 from "@/config/relics/soul-cold-frostbrand-sigil.json";
import coldSoul15 from "@/config/relics/soul-cold-absolute-zero.json";
import coldSoul16 from "@/config/relics/soul-cold-stillwinter-sanctuary.json";
import coldSoul17 from "@/config/relics/soul-cold-winter-mirror.json";
import fireSoul0 from "@/config/relics/soul-fire-ember-command.json";
import fireSoul1 from "@/config/relics/soul-fire-kindled-fang.json";
import fireSoul2 from "@/config/relics/soul-fire-ash-root.json";
import fireSoul3 from "@/config/relics/soul-fire-coal-vessel.json";
import fireSoul4 from "@/config/relics/soul-fire-ember-sieve.json";
import fireSoul5 from "@/config/relics/soul-fire-flame-script.json";
import fireSoul6 from "@/config/relics/soul-fire-furnace-heart.json";
import fireSoul7 from "@/config/relics/soul-fire-cinder-lamella.json";
import fireSoul8 from "@/config/relics/soul-fire-smoke-mantle.json";
import fireSoul9 from "@/config/relics/soul-fire-ember-wellspring.json";
import fireSoul10 from "@/config/relics/soul-fire-pyre-carapace.json";
import fireSoul11 from "@/config/relics/soul-fire-cinder-lance.json";
import fireSoul12 from "@/config/relics/soul-fire-smoldering-brand.json";
import soulExtra0 from "@/config/relics/soul-deep-roots.json";
import soulExtra1 from "@/config/relics/soul-living-bark.json";
import soulExtra2 from "@/config/relics/soul-springdew.json";
import soulExtra3 from "@/config/relics/soul-bloodblossom.json";
import soulExtra4 from "@/config/relics/soul-heartwood.json";
import soulExtra5 from "@/config/relics/soul-renewal.json";
import soulExtra6 from "@/config/relics/soul-evergreen-heart.json";
import soulExtra7 from "@/config/relics/soul-worldroot.json";
import guidingStar from "@/config/relics/soul-projectiles-guiding-star.json";
import treeConfig from "@/config/progressionTrees/index";
import lifeseed from "@/config/relics/soul-lifeseed.json";
import vitalSap from "@/config/relics/soul-vital-sap.json";
import verdantCrown from "@/config/relics/soul-verdant-crown.json";
import { getActiveCharacterId, getCharacters, getDeveloperMode, saveCharacters, type Character } from "@/lib/gameStorage";
import { getRelicMaxLevel, type Relic } from "@/lib/relicTypes";

export type SoulTreeNode = { relicId: string; x: number; y: number; size: number; requires: { relicId: string; level: number }[]; costs: number[]; requiredSoulLevel?: number };
export type SoulTreeDefinition = {
  id: string; name: string; description: string; x: number; y: number; width: number; height: number;
  kind?: "tree" | "cluster";
  background: string; backgroundOpacity: number; crest: { x: number; y: number };
  nodes: SoulTreeNode[]; links: { from: string; to: string }[];
};
export const SOUL_RELICS = [righteousFire, guidingStar, specialization0, specialization1, specialization2, specialization3, specialization4, specialization5, specialization6, specialization7, specialization8, specialization9, specialization10, specialization11, fireAdvanced0, fireAdvanced1, fireAdvanced2, fireAdvanced3, fireAdvanced4, fireAdvanced5, fireAdvanced6, fireAdvanced7, fireAdvanced8, fireAdvanced9, fireAdvanced10, fireAdvanced11, lifeRegen0, lifeRegen1, lifeRegen2, lifeRegen3, lifeRegen4, lifeRegen5, chaosExtra0, chaosExtra1, chaosExtra2, chaosExtra3, chaosExtra4, chaosSoul0, chaosSoul1, chaosSoul2, chaosSoul3, chaosSoul4, chaosSoul5, chaosSoul6, chaosSoul7, chaosSoul8, chaosSoul9, chaosSoul10, chaosSoul11, chaosSoul12, chaosSoul13, chaosSoul14, chaosSoul15, chaosSoul16, chaosSoul17, chaosSoul18, chaosSoul19, chaosSoul20, chaosSoul21, chaosSoul22, chaosSoul23, chaosSoul24, chaosSoul25, chaosSoul26, chaosSoul27, chaosSoul28, lifeSoul0, lifeSoul1, lifeSoul2, lifeSoul3, lifeSoul4, lifeSoul5, lifeSoul6, lifeSoul7, lifeSoul8, lifeSoul9, lifeSoul10, lifeSoul11, lifeseed, vitalSap, verdantCrown, soulExtra0, soulExtra1, soulExtra2, soulExtra3, soulExtra4, soulExtra5, soulExtra6, soulExtra7, fireSoul0, fireSoul1, fireSoul2, fireSoul3, fireSoul4, fireSoul5, fireSoul6, fireSoul7, fireSoul8, fireSoul9, fireSoul10, fireSoul11, fireSoul12, coldSoul0, coldSoul1, coldSoul2, coldSoul3, coldSoul4, coldSoul5, coldSoul6, coldSoul7, coldSoul8, coldSoul9, coldSoul10, coldSoul11, coldSoul12, coldSoul13, coldSoul14, coldSoul15, coldSoul16, coldSoul17, lightningSoul0, lightningSoul1, lightningSoul2, lightningSoul3, lightningSoul4, lightningSoul5, lightningSoul6, lightningSoul7, lightningSoul8, lightningSoul9, lightningSoul10, lightningSoul11, lightningSoul12, lightningSoul13, lightningSoul14, lightningSoul15, lightningSoul16, lightningSoul17, lightningSoul18, lightningSoul19, lightningSoul20].map(definition => normalizeRelicDefinition(definition)) as Relic[];
export const SOUL_RELIC_BY_ID = new Map(SOUL_RELICS.map(relic => [relic.id, relic]));
export const SOUL_TREES = treeConfig.trees as SoulTreeDefinition[];
const NODES = new Map(SOUL_TREES.flatMap(tree => tree.nodes.map(node => [node.relicId, node] as const)));

export function getSoulTreeLevel(levels: Record<string, number>, relicId: string) {
  const relic = SOUL_RELIC_BY_ID.get(relicId);
  return relic ? Math.min(getRelicMaxLevel(relic), Math.max(0, Math.floor(Number(levels[relicId]) || 0))) : 0;
}
export function getSoulTreeLevelsForCharacter(characterId: string) {
  const character = getCharacters().find(item => item.id === characterId);
  return Object.fromEntries(SOUL_RELICS.map(relic => [relic.id, getSoulTreeLevel(character?.soulTreeLevels ?? {}, relic.id)]));
}
export function canUnlockSoulNode(node: SoulTreeNode, levels: Record<string, number>, developerMode = false, soulLevel = 0) {
  if (developerMode) return true;
  const required = node.requiredSoulLevel ?? 0;
  return Number.isFinite(required) && required >= 0 && (Number.isFinite(soulLevel) ? soulLevel : 0) >= required &&
    node.requires.every(requirement => getSoulTreeLevel(levels, requirement.relicId) >= requirement.level);
}
export function getSoulNodeCost(node: SoulTreeNode, currentLevel: number, developerMode = false) {
  if (developerMode) return 0;
  return Math.max(0, Math.floor(node.costs[currentLevel] ?? node.costs[node.costs.length - 1] ?? 0));
}
/** Commit-time authority: reread mode/character; developer mode bypasses only prerequisites and price, never identity or rank caps. */
export function upgradeSoulTreeNode(relicId: string) {
  const developerMode = getDeveloperMode();
  const characterId = getActiveCharacterId();
  const characters = getCharacters();
  const character = characters.find(item => item.id === characterId);
  const relic = SOUL_RELIC_BY_ID.get(relicId);
  const node = NODES.get(relicId);
  if (!character || !relic || !node) return { ok: false as const, reason: "Choose a character first." };
  const levels = character.soulTreeLevels ?? {};
  const currentLevel = getSoulTreeLevel(levels, relicId);
  if (!canUnlockSoulNode(node, levels, developerMode, character.soulLevel)) return { ok: false as const, reason: "Requires the listed predecessor nodes and character Soul Level." };
  if (currentLevel >= getRelicMaxLevel(relic)) return { ok: false as const, reason: "This soul relic is fully leveled." };
  const cost = getSoulNodeCost(node, currentLevel, developerMode);
  if (character.soulShards < cost) return { ok: false as const, reason: `Requires ${cost} soul shards.` };
  const next: Character = { ...character, soulShards: character.soulShards - cost,
    soulTreeLevels: { ...levels, [relicId]: currentLevel + 1 }, lastPlayedAt: new Date().toISOString() };
  saveCharacters(characters.map(item => item.id === characterId ? next : item));
  return { ok: true as const, character: next, level: currentLevel + 1 };
}

export const SOUL_TREE_RESET_FEE = 50;

/** Definition-priced respec, deliberately independent of purchase history/dev mode. */
export function getSoulTreeResetPreview(treeId: string, levels: Record<string, number>) {
  const tree = SOUL_TREES.find(item => item.id === treeId);
  if (!tree) return undefined;
  const nodes = [...new Map(tree.nodes.map(node => [node.relicId, node])).values()];
  let refund = 0;
  let rankCount = 0;
  const ranks = nodes.map(node => {
    const rank = getSoulTreeLevel(levels, node.relicId);
    rankCount += rank;
    for (let index = 0; index < rank; index += 1) refund += getSoulNodeCost(node, index);
    return [node.relicId, rank] as const;
  });
  return { refund, rankCount, signature: JSON.stringify({ ranks, refund, fee: SOUL_TREE_RESET_FEE }) };
}

/** Reread storage at commitment; clear selected ranks and refund in one character write. */
export function resetSoulTree(treeId: string, expectedCharacterId: string, expectedSignature: string) {
  if (getActiveCharacterId() !== expectedCharacterId) return { ok: false as const, reason: "The active character changed. Review the reset again." };
  const characters = getCharacters();
  const character = characters.find(item => item.id === expectedCharacterId);
  const tree = SOUL_TREES.find(item => item.id === treeId);
  if (!character || !tree) return { ok: false as const, reason: "Choose a character and an existing tree first." };
  const preview = getSoulTreeResetPreview(treeId, character.soulTreeLevels);
  if (!preview || preview.signature !== expectedSignature) return { ok: false as const, reason: "Tree ranks or refund changed. Review the reset again." };
  if (preview.rankCount === 0) return { ok: false as const, reason: "This tree has no unlocked ranks to reset." };
  if (!Number.isFinite(character.soulShards) || character.soulShards < SOUL_TREE_RESET_FEE) return { ok: false as const, reason: `Requires ${SOUL_TREE_RESET_FEE} Soul Shards to reset this tree.` };
  const balance = character.soulShards - SOUL_TREE_RESET_FEE + preview.refund;
  if (!Number.isFinite(balance) || !Number.isFinite(preview.refund) || preview.refund < 0) return { ok: false as const, reason: "The shard balance or refund is invalid. Nothing was reset." };
  const levels = { ...character.soulTreeLevels };
  for (const node of tree.nodes) delete levels[node.relicId];
  const next: Character = { ...character, soulShards: balance, soulTreeLevels: levels, lastPlayedAt: new Date().toISOString() };
  try { saveCharacters(characters.map(item => item.id === character.id ? next : item)); }
  catch { return { ok: false as const, reason: "Could not save the reset. Nothing was committed; check local storage space." }; }
  return { ok: true as const, character: next, refund: preview.refund, fee: SOUL_TREE_RESET_FEE };
}
