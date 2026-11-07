import type { Creature } from "@/lib/creature";
import type { ActiveRelicState } from "@/lib/relicEffects/runtime";
import type { AutoAttackProjectile } from "@/lib/autoAttackProjectile";
import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
import type { CastLineage } from "@/lib/structuredRelicTypes";
import { evaluateCombatRule } from "@/lib/combatRules";
import { gameClock } from "@/lib/gameClock";
import { getSpellScalingProfile } from "@/lib/spellCategories";
import { resolveSpellAmount, getSpellLevelValue } from "@/lib/spellSystem";
import { resolveSpellDistance } from "@/lib/spellScaling";
import { scaleSpellDps } from "@/lib/spellModifiers";
import { spendManaDetailed, withManaSpendLineage } from "@/lib/manaSpending";
import { getCreatureSpellRank, recordSpellActiveTime } from "@/lib/spellRanks";

type Combat = {creatures:Creature[];position:(c:Creature)=>{x:number;y:number}|undefined;unitsPerMeter?:number};
type Aura = {key:string;source?:string;spell:RelicSpellDefinition;level:number;expiresAt:number;nextTick:number;nextOwnerHit:number;nextUpkeep:number;lastAccounted:number;suspended:boolean;resumeAt:number;token:{cancelled:boolean};lineage?:CastLineage;units:number;radius:number;values:Record<string,number>};
const owners=new WeakMap<Creature,Map<string,Aura>>();
// Combat-scoped group lockout survives source removal/re-equip, not combat reset.
const restartDeadlines=new WeakMap<Creature,Map<string,number>>();
function deadlines(owner:Creature){let map=restartDeadlines.get(owner);if(!map){map=new Map();restartDeadlines.set(owner,map);}return map;}
function suspend(owner:Creature,a:Aura,now:number){
  if(a.suspended)return;
  const seconds=getSpellLevelValue(a.spell.aura?.healthSafety?.restartCooldownSeconds??[0],a.level);
  a.suspended=true;a.token.cancelled=true;a.resumeAt=now+Math.max(0,seconds)*1000;
  deadlines(owner).set(a.key,a.resumeAt);
}
const states=(owner:Creature)=>{let map=owners.get(owner);if(!map){map=new Map();owners.set(owner,map);}return map;};
const group=(spell:RelicSpellDefinition)=>spell.aura?.uniqueGroup??spell.id;
function permitted(owner:Creature,a:Aura){const floor=a.spell.aura?.healthSafety?.minimumPercent;return floor===undefined||owner.stats.currentHp>owner.stats.maxHp*floor/100;}
function account(owner:Creature,a:Aura,until:number,flush=false){
  if(!a.source)recordSpellActiveTime(owner,a.spell.id,Math.max(0,Math.min(until,a.expiresAt)-a.lastAccounted)/1000,flush);
  a.lastAccounted=Math.max(a.lastAccounted,until);
}
/** Repeated activations update rank/config, NEVER duplicate the group or reset billing. */
export function startPeriodicAura(owner:Creature,spell:RelicSpellDefinition,level:number,source?:string,now=gameClock.wallNow(),lineage?:CastLineage,_legacyKey?:string,values:Record<string,number>={}) {
  if(!spell.aura?.periodicDamage)return;
  const map=states(owner),key=group(spell);let old=map.get(key);
  if(old&&old.expiresAt<=now){account(owner,old,old.expiresAt,true);map.delete(key);old=undefined;}
  const expiresAt=spell.aura.persistent||spell.aura.durationMode==="indefinite"?Infinity:now+getSpellLevelValue(spell.aura.durationSeconds??[1],level)*1000;
  if(old){
    if(old.source!==source){account(owner,old,now,true);old.token.cancelled=true;old.token={cancelled:false};}
    old.source=source;old.spell=spell;old.level=level;old.expiresAt=Math.max(old.expiresAt,expiresAt);old.lineage=lineage;old.values=values;return;
  }
  const resumeAt=deadlines(owner).get(key)??0,waiting=resumeAt>now;
  map.set(key,{key,source,spell,level,expiresAt,nextTick:now+spell.aura.tickIntervalSeconds*1000,
    nextOwnerHit:now+(spell.aura.ownerHit?.intervalSeconds??1)*1000,nextUpkeep:now+(spell.aura.upkeep?.intervalSeconds??1)*1000,
    lastAccounted:now,suspended:waiting,resumeAt,token:{cancelled:waiting},lineage,units:76,radius:0,values});
}
export function clearPeriodicAuras(owner:Creature,source?:string) {
  if(source===undefined)restartDeadlines.delete(owner);
  const map=owners.get(owner);if(!map)return;
  for(const [key,state] of map)if(source===undefined||state.source===source){
    if(!state.suspended)account(owner,state,Math.min(gameClock.wallNow(),state.spell.aura?.upkeep?state.nextUpkeep:Infinity,state.expiresAt),true);
    else if(!state.source)recordSpellActiveTime(owner,state.spell.id,0,true);
    if(source!==undefined&&!state.suspended)suspend(owner,state,gameClock.wallNow());
    state.token.cancelled=true;map.delete(key);
  }
}
/** Rank changes retain schedule; old queued packets are cancelled by removal. */
export function preservePeriodicAurasForUpgrade(owner:Creature,source:string) {
  const saved=[...states(owner).values()].filter(a=>a.source===source).map(a=>({...a}));
  const prior=new Map(deadlines(owner));
  return ()=>{for(const a of saved){
    const deadline=prior.get(a.key);if(deadline===undefined)deadlines(owner).delete(a.key);else deadlines(owner).set(a.key,deadline);
    states(owner).set(a.key,{...a,token:{cancelled:a.suspended}});
  }};
}
function packet(owner:Creature,target:Creature,a:Aura,element:string,amount:number,now:number,self=false):AutoAttackProjectile {
  const safety=a.spell.aura!.healthSafety,hit=a.spell.aura!.ownerHit;
  return {id:crypto.randomUUID(),kind:"spell",source:"spell",attacker:owner,target,attackerTeam:owner.team,targetTeam:target.team,
    damages:[{element,amount}],totalDamage:amount,damageClass:self?"secondary":a.spell.damageClass??"primary",
    hitCategory:self?undefined:"damageOverTime",hitPolicy:{casterHealthAbovePercent:safety?.minimumPercent,...(self?{
      allowSelf:true,canDodge:hit!.canDodge,canBlock:hit!.canBlock,canCounterSpell:hit!.canCounterSpell,
      minimumHealthPercent:safety?.protectOwnerHit?safety.minimumPercent:undefined}: {})},
    spellLifetime:a.token,spellId:a.spell.id,spellName:a.spell.name,spellRank:a.level,spellElements:[element],
    spellScalingProfile:getSpellScalingProfile(a.spell),speed:1,createdAt:now,destroyOnFirstHit:true,
    delivery:{direct:true,flight:"targeted",relicId:a.source},lineage:a.lineage};
}
/** Both adapters supply live authoritative positions; clocks use paused simulation time. */
export function collectPeriodicAuraTicks(owner:Creature,active:Record<string,ActiveRelicState>,combat:Combat,now=gameClock.wallNow()):AutoAttackProjectile[] {
  if(!owner.isAlive()){clearPeriodicAuras(owner);return [];}
  const map=states(owner),equipped=new Set<string>();
  // One intrinsic source per group: highest rank, then stable relic id/effect index.
  const candidates=Object.values(active).flatMap(entry=>entry.effects.flatMap(({effect},index)=>
    effect.act==="castSpell"&&effect.spell?.aura?.periodicDamage&&effect.spell.aura.persistent?[{entry,spell:effect.spell,index}]:[]))
    .sort((a,b)=>b.entry.level-a.entry.level||a.entry.relic.id.localeCompare(b.entry.relic.id)||a.index-b.index);
  for(const {entry,spell} of candidates){const key=group(spell);if(equipped.has(key))continue;equipped.add(key);startPeriodicAura(owner,spell,entry.level,entry.relic.id,now);}
  const out:AutoAttackProjectile[]=[];
  for(const [key,a] of map){
    if((a.token.cancelled&&!a.suspended)||(a.source&&!active[a.source])||(a.spell.aura?.persistent&&!equipped.has(key))){
      account(owner,a,Math.min(now,a.spell.aura?.upkeep?a.nextUpkeep:Infinity),true);if(a.source&&!a.suspended)suspend(owner,a,now);a.token.cancelled=true;map.delete(key);continue;
    }
    const aura=a.spell.aura!,center=combat.position(owner);a.units=combat.unitsPerMeter??76;
    // Infinite ordinary auras follow the chosen earned/test rank without recasting.
    if(!a.source&&aura.durationMode==="indefinite")a.level=getCreatureSpellRank(owner,a.spell.id);
    if(!permitted(owner,a)){
      suspend(owner,a,now);
      a.lastAccounted=now;continue;
    }
    if(a.suspended){
      if(now<a.resumeAt){a.lastAccounted=now;continue;}
      deadlines(owner).delete(key);
      a.suspended=false;a.token={cancelled:false};a.lastAccounted=now;
      a.nextTick=now+aura.tickIntervalSeconds*1000;a.nextOwnerHit=now+(aura.ownerHit?.intervalSeconds??1)*1000;
      a.nextUpkeep=now+(aura.upkeep?.intervalSeconds??1)*1000;
    }
    // Pay BEFORE ticks at that deadline. Merely reaching zero between bills does not stop an aura.
    const upkeep=aura.upkeep;
    if(upkeep){
      let paid=0,stopped=false;
      while(a.nextUpkeep<=now&&a.nextUpkeep<=a.expiresAt){
        // Bound work after a stalled frame; never silently grant unpaid active time.
        if(paid++>=32){account(owner,a,a.nextUpkeep,true);a.token.cancelled=true;map.delete(key);stopped=true;break;}
        const amount=resolveSpellAmount(owner,upkeep.amount,a.level,a.values);
        const payment=withManaSpendLineage(owner,a.lineage,()=>spendManaDetailed(owner,amount,{reason:"generic"}));
        if(!payment.success){account(owner,a,a.nextUpkeep,true);a.token.cancelled=true;map.delete(key);stopped=true;break;}
        a.nextUpkeep+=upkeep.intervalSeconds*1000;
        // Spending hooks can remove the source, kill the owner or alter health.
        if(a.token.cancelled||map.get(key)!==a||!owner.isAlive()){stopped=true;break;}
        if(!permitted(owner,a)){suspend(owner,a,now);a.lastAccounted=now;stopped=true;break;}
      }
      if(stopped)continue;
    }
    account(owner,a,now);
    a.radius=a.spell.damageClass==="secondary"
      ?Math.max(0,Array.isArray(a.spell.radius)?getSpellLevelValue(a.spell.radius,a.level):a.spell.radius??0)*(a.spell.distanceUnit==="meters"?a.units:1)
      :resolveSpellDistance(owner,a.spell.radius??0,a.level,a.spell.distanceUnit,a.units,getSpellScalingProfile(a.spell));
    const interval=Math.max(.01,aura.tickIntervalSeconds)*1000;
    let emitted=0;
    while(a.nextTick<=now&&a.nextTick<=a.expiresAt&&emitted++<5){
      const damage=aura.periodicDamage!,base=resolveSpellAmount(owner,damage.amountPerSecond,a.level,a.values);
      const dps=a.spell.damageClass==="secondary"?base:scaleSpellDps(owner,base,damage.element,getSpellScalingProfile(a.spell));
      const amount=dps*interval/1000; // No integer rounding: 9DPS=>0.9 and 4.5DPS=>0.45.
      if(center&&amount>0)for(const target of combat.creatures){
        const to=combat.position(target);
        if(target.isAlive()&&target.team!==owner.team&&to&&evaluateCombatRule(a.spell.targeting.rules,{caster:owner,target,level:a.level})&&Math.hypot(to.x-center.x,to.y-center.y)<=a.radius){
          const p=packet(owner,target,a,damage.element,amount,now);p.aimPoint=to;p.castOrigin=center;out.push(p);
        }
      }
      a.nextTick+=interval;
    }
    if(a.nextTick<=now)a.nextTick=now+interval;
    const hit=aura.ownerHit;
    if(hit&&a.nextOwnerHit<=now&&a.nextOwnerHit<=a.expiresAt){
      const amount=Math.max(0,resolveSpellAmount(owner,hit.amount,a.level,a.values));
      if(amount>0){const p=packet(owner,owner,a,hit.element,amount,now,true);p.aimPoint=center;p.castOrigin=center;out.push(p);}
      const step=Math.max(.01,hit.intervalSeconds)*1000;a.nextOwnerHit+=Math.max(1,Math.floor((now-a.nextOwnerHit)/step)+1)*step;
    }
    if(now>=a.expiresAt){account(owner,a,a.expiresAt,true);map.delete(key);}
  }
  return out;
}
export function getPeriodicAuraVisuals(owner:Creature) {
  return [...(owners.get(owner)?.values()??[])].filter(a=>!a.token.cancelled&&!a.suspended&&permitted(owner,a)&&a.expiresAt>gameClock.wallNow()&&a.radius>0&&Number.isFinite(a.radius)&&a.spell.aura?.visual)
    .map(a=>({key:a.key,name:a.spell.name,visual:a.spell.aura!.visual!,diameterPixels:a.radius*2}));
}
