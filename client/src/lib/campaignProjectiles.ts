import type {AutoAttackProjectile} from "@/lib/autoAttackProjectile";
import type {ProjectileJourney} from "@/lib/projectilePhases";
import type {ProjectileMotion} from "@/lib/projectileHoming";
export type CampaignProjectile={id:string;projectile:AutoAttackProjectile;from:{x:number;y:number};to:{x:number;y:number};createdAt:number;duration:number;journey?:ProjectileJourney;motion?:ProjectileMotion;attemptedTargets?:Set<string>;skyfallTargeted?:boolean;casterOriginTargeted?:boolean};
/** Physics owns every packet. Reentrant on-hit launches join the next scan,
 * never disappear under an outer filter and never replay through React. */
export class CampaignProjectileStore {
 items:CampaignProjectile[]=[];
 private pending:CampaignProjectile[]|undefined;
 private listeners=new Set<()=>void>();
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
 add(item:CampaignProjectile){(this.pending??this.items).push(item);if(!this.pending)for(const listener of this.listeners)listener();}
 step(advance:(items:CampaignProjectile[])=>CampaignProjectile[]){
  if(this.pending)return;
  const before=this.items;this.pending=[];
  try{this.items=advance(before);}finally{
   const additions=this.pending;this.pending=undefined;
   if(additions.length)this.items=[...this.items,...additions];
   if(this.items.length!==before.length||additions.length)for(const listener of this.listeners)listener();
  }
 }
 clear(){this.items=[];for(const listener of this.listeners)listener();}
}
