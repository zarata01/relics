import type {Creature} from "@/lib/creature";
import {getCombatParticlesEnabled} from "@/lib/combatParticleSettings";
type EmberRequest={owner:Creature;center:{x:number;y:number};radius:number};
const listeners=new Set<(event:EmberRequest)=>void>();
/** Ambient decoration uses the arena's same bounded hit/death pool. */
export function subscribeAuraEmbers(listener:(event:EmberRequest)=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function requestAuraEmbers(event:EmberRequest){if(!getCombatParticlesEnabled())return;for(const listener of listeners)listener(event);}

export type ResourceParticleRequest={owner:Creature;kind:"health"|"mana-gain"|"shield-gain"};
const resourceListeners=new Set<(event:ResourceParticleRequest)=>void>();
export function subscribeResourceParticles(listener:(event:ResourceParticleRequest)=>void){resourceListeners.add(listener);return()=>{resourceListeners.delete(listener);};}
export function requestResourceParticles(event:ResourceParticleRequest){if(!getCombatParticlesEnabled())return;for(const listener of resourceListeners)listener(event);}

export type SkillParticleRequest={owner:Creature;kind:"dragon-breath"|"dragon-scale"|"yeti-ice-hurl"|"yeti-avalanche"|"yeti-frostquake"|"yeti-permafrost-roar"|"yeti-glacial-refuge"|"yeti-skyfall-spears"};
const skillListeners=new Set<(event:SkillParticleRequest)=>void>();
/** Named skill flourishes share the bounded combat-particle pool. */
export function subscribeSkillParticles(listener:(event:SkillParticleRequest)=>void){skillListeners.add(listener);return()=>{skillListeners.delete(listener);};}
export function requestSkillParticles(event:SkillParticleRequest){if(!getCombatParticlesEnabled())return;for(const listener of skillListeners)listener(event);}
