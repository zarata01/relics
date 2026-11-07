import definitions from "@/config/altars.json";
import type { Creature, CreatureStats } from "@/lib/creature";
import type { Relic } from "@/lib/relicTypes";
import type { MonsterEncounterSpec, WorldId } from "@/lib/worlds/types";
import type { RoomRewardLedger } from "@/lib/roomRewards";
import { generateEncounterForLayer } from "@/lib/worlds";
import { ROOM_PRESSURE, pressureSpawnCount } from "@/lib/roomPressure";
import { createLootRng, quoteSacrifice, resolveLootTable, type LootTable, type ResolvedLootReward, type SacrificeQuote, type SacrificeResource } from "@/lib/sacrificeRewards";

export type AltarDefinition = {
  version: number;
  variants: { id: string; name: string; weight: number; resource: SacrificeResource }[];
  phasePercentages: number[];
  minimumSecondsBetweenPhases: number;
  healthOffering?: { currentHpPerSecondPercent:number; minimumHpPercent:number };
  phases: { loot: LootTable }[];
  waves: { firstAfterSeconds: number; intervalSeconds: number; baseCount: number; extraCountEveryWaves: number; maxCount: number; maxLivingEnemies: number; levelIncreasePerWave: number; relicCountMultiplierPerWave: number; eliteEveryWaves: number };
};
export type AltarDrop = { id: string; relicId: string; x: number; y: number; picked: boolean; flying: boolean };
export type AltarEnemySave = { spawnId: string; spec: MonsterEncounterSpec; snapshot: { stats: CreatureStats; baseStats: CreatureStats; statBonuses: import("@/lib/statSystem").StatBonusBuckets; stackingState?: import("@/lib/relicStackingTypes").StackingSnapshot }; position: { x: number; y: number } };
export type AltarReceipt = { id: string; phase: number; resource: SacrificeResource; paid: number; maximumAtPayment: number; elapsedMs: number; rewards: ResolvedLootReward[] };
export type AltarRoomState = {
  version: 1; seed: string; definition: AltarDefinition; variant: AltarDefinition["variants"][number];
  phaseIndex: number; activated: boolean; elapsedMs: number; lastPhaseAtMs: number;
  nextWaveAtMs: number; waveCount: number; closed: boolean; rewardsClaimed: boolean;
  receipts: AltarReceipt[]; ledger: RoomRewardLedger; drops: AltarDrop[]; enemies: AltarEnemySave[];
  waveBaseLevel?: number; waveBaseRelicCount?: number;
  playerPosition?: { x: number; y: number };
  offering?: { phase:number; required:number; paid:number; maximumAtStart:number; rewards:ResolvedLootReward[] };
};
export type AltarOffer = { phase: number; quote: SacrificeQuote; rewards: ResolvedLootReward[]; ready: boolean; waitSeconds: number; paid:number; remaining:number; canContribute:boolean };
export function createAltarRoomState(seed: string): AltarRoomState {
  const definition = structuredClone(definitions) as AltarDefinition;
  if (!definition.phases.length || definition.phases.length !== definition.phasePercentages.length || definition.waves.firstAfterSeconds < 1 || definition.waves.intervalSeconds < 1) throw new Error("Invalid altar phases/wave configuration");
  if (definition.phasePercentages.some(value=>!Number.isFinite(value) || value<=0 || value>100) || !Number.isFinite(definition.minimumSecondsBetweenPhases) || definition.minimumSecondsBetweenPhases<0 || Object.values(definition.waves).some(value=>!Number.isFinite(value) || value<=0) || definition.variants.some(v=>!Number.isFinite(v.weight) || v.weight<0 || !["health","mana","shield"].includes(v.resource))) throw new Error("Invalid altar sacrifice/wave coefficients");
  const funding=definition.healthOffering;
  if(funding && (!Number.isFinite(funding.currentHpPerSecondPercent) || funding.currentHpPerSecondPercent<=0 || !Number.isFinite(funding.minimumHpPercent) || funding.minimumHpPercent<0 || funding.minimumHpPercent>=100))throw new Error("Invalid continuous health offering rules");
  const rng = createLootRng(`${seed}:variant`);
  let roll = rng() * definition.variants.reduce((sum,v) => sum + Math.max(0,v.weight),0);
  const variant = definition.variants.find(v => { roll -= Math.max(0,v.weight); return roll < 0; });
  if (!variant) throw new Error("No weighted altar sacrifice variant");
  return { version:1, seed, definition, variant, phaseIndex:0, activated:false, elapsedMs:0, lastPhaseAtMs:0, nextWaveAtMs:definition.waves.firstAfterSeconds*1000, waveCount:0, closed:false, rewardsClaimed:false, receipts:[], ledger:{ exp:0,bloodShards:0,soulShards:0,relicDrops:[] },drops:[],enemies:[] };
}
/** Upgrade the old altar balance without replaying paid offerings or resetting its clock. */
export function migrateAltarRoomState(state: AltarRoomState): AltarRoomState {
  if (state.definition.version >= definitions.version) return state;
  const definition = structuredClone(state.definition);
  definition.version = definitions.version;
  definition.minimumSecondsBetweenPhases = definitions.minimumSecondsBetweenPhases;
  definition.healthOffering = structuredClone(definitions.healthOffering);
  definition.waves = structuredClone(definitions.waves);
  for (const phase of definition.phases) {
    const rewards = [...(phase.loot.guaranteed ?? []), ...(phase.loot.choices ?? []).flatMap(choice=>choice.rewards)];
    for (const reward of rewards) if (reward.kind === "currency" && reward.currency === "soulShards") reward.currency = "bloodShards";
  }
  const lastLevel = state.enemies.length ? Math.max(...state.enemies.map(enemy=>enemy.spec.level)) : undefined;
  const lastRelicCount = state.enemies.length ? Math.max(...state.enemies.map(enemy=>enemy.spec.relics.length)) : undefined;
  const dueIn = Math.max(0, state.nextWaveAtMs - state.elapsedMs);
  const nextInterval = (state.waveCount === 0 ? definition.waves.firstAfterSeconds : definition.waves.intervalSeconds)*1000;
  return { ...state, definition,
    ledger:{...state.ledger,bloodShards:state.ledger.bloodShards+state.ledger.soulShards,soulShards:0},
    nextWaveAtMs:state.waveCount === 0 ? Math.min(state.nextWaveAtMs,nextInterval) : state.elapsedMs+Math.min(dueIn,nextInterval),
    waveBaseLevel:state.waveBaseLevel ?? (lastLevel === undefined ? undefined : lastLevel-Math.max(0,state.waveCount-1)*definition.waves.levelIncreasePerWave),
    waveBaseRelicCount:state.waveBaseRelicCount ?? (lastRelicCount === undefined ? undefined : Math.max(1,Math.ceil(lastRelicCount/Math.pow(2,Math.min(30,Math.max(0,state.waveCount-1))))))
  };
}
export function quoteAltarOffer(state: AltarRoomState, creature: Creature, layer: number, worldNumber: number, catalog: readonly Relic[]): AltarOffer | undefined {
  if (state.closed || state.phaseIndex >= state.definition.phases.length) return undefined;
  const phase = state.phaseIndex + 1;
  const quote = quoteSacrifice(creature, { resource:state.variant.resource,percentOfMaximum:state.definition.phasePercentages[state.phaseIndex] });
  const progress=state.offering?.phase===phase ? state.offering : undefined;
  if(progress){quote.amount=progress.required;quote.maximum=progress.maximumAtStart;}
  const rewards = progress?.rewards ?? resolveLootTable(state.definition.phases[state.phaseIndex].loot,{ phase,layer,worldNumber,paid:quote.amount,maxHp:creature.stats.maxHp,maxMana:creature.stats.maxMana },catalog,createLootRng(`${state.seed}:phase:${phase}`)).map(reward=>reward.kind === "currency" && reward.currency === "soulShards" ? {...reward,currency:"bloodShards" as const} : reward);
  if (!rewards.length) throw new Error("This altar phase has no eligible reward");
  const waitSeconds = state.phaseIndex>0 ? Math.max(0,(state.definition.minimumSecondsBetweenPhases*1000 - (state.elapsedMs - state.lastPhaseAtMs))/1000) : 0;
  const health=quote.resource==="health",paid=health ? progress?.paid ?? 0 : 0;
  const remaining=Math.max(0,quote.amount-paid);
  const floor=health ? Math.max(1,creature.stats.maxHp*(state.definition.healthOffering?.minimumHpPercent ?? definitions.healthOffering.minimumHpPercent)/100) : 0;
  const canContribute=health && remaining>0 && creature.isAlive() && creature.stats.currentHp>floor && waitSeconds===0;
  return { phase,quote,rewards,paid,remaining,canContribute,ready:(health ? remaining===0 : quote.affordable) && waitSeconds === 0,waitSeconds };
}
/** Reservation advances the phase before any resource-spent listeners can run. */
export function reserveAltarPhase(state: AltarRoomState, offer: AltarOffer): AltarRoomState {
  if (!offer.ready || state.closed || offer.phase !== state.phaseIndex + 1) throw new Error("Altar offer is no longer payable");
  const receipt:AltarReceipt = { id:`${state.seed}:phase:${offer.phase}`,phase:offer.phase,resource:offer.quote.resource,paid:offer.quote.amount,maximumAtPayment:offer.quote.maximum,elapsedMs:state.elapsedMs,rewards:offer.rewards };
  return { ...state,offering:undefined,activated:true,phaseIndex:state.phaseIndex+1,lastPhaseAtMs:state.elapsedMs,receipts:[...state.receipts,receipt] };
}
/** Spawn plan only. RoomCombat handles at-cap strengthening on the same altar schedule. */
export function generateAltarWave(state: AltarRoomState, worldId: WorldId, layer: number, lastLayer: number, livingCount: number, worldNumber?: number): MonsterEncounterSpec[] {
  const rules = state.definition.waves, wave = state.waveCount + 1;
  const available = Math.max(0, ROOM_PRESSURE.livingCap - livingCount);
  if (available <= 0) return [];
  const role = wave % Math.max(1,rules.eliteEveryWaves) === 0 ? "elite" : "normal";
  const encounter = generateEncounterForLayer(worldId,layer,lastLayer,role,worldNumber);
  const base = encounter?.monsters[0];
  if (!base) return [];
  const count = pressureSpawnCount(wave, livingCount);
  const level = (state.waveBaseLevel ?? base.level) + (wave-1)*rules.levelIncreasePerWave;
  // Incremental pressure grants are applied to each spawned actor by RoomCombat.
  return [{ ...base,count:Math.max(1,Math.floor(count)),level,levelScaling:"altar" }];
}
