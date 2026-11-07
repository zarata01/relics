import config from "@/config/roomCombat.json";
export type PickupKind="health"|"mana"|"soulShards"|"bloodShards"|"temporaryShield";
export type PickupPoint={x:number;y:number};
export type CombatPickup={active:boolean;large?:boolean;kind:PickupKind;amount:number;x:number;y:number;born:number;pulling:boolean;serial:number};
const kinds:PickupKind[]=["health","mana","soulShards","bloodShards","temporaryShield"];
export const PICKUP_RULES=config.pickups;
/** Bounded reusable records. Money never vanishes at capacity: merge same-kind amounts. */
export class CombatPickupField {
  readonly slots:CombatPickup[]=kinds.flatMap(kind=>Array.from({length:PICKUP_RULES.capacityPerKind},()=>({active:false,kind,amount:0,x:0,y:0,born:0,pulling:false,serial:0})));
  revision=0;private serial=0;
  private listeners=new Set<()=>void>();
  subscribe(listener:()=>void){this.listeners.add(listener);return()=>{this.listeners.delete(listener);};}
  private changed(){this.revision++;for(const listener of this.listeners){try{listener();}catch{/* Cosmetic observer cannot interrupt pickup collection. */}}}
  constructor(private readonly collect:(kind:PickupKind,amount:number)=>void,private readonly soulsAllowed:()=>boolean=()=>true){}
  spawn(kind:PickupKind,amount:number,point:PickupPoint,now:number,large=false){
    if(kind==="soulShards"&&!this.soulsAllowed())return;
    if(kind==="bloodShards")amount=Math.floor(amount);
    if(!Number.isFinite(amount)||amount<=0)return;
    const active=this.slots.filter(s=>s.kind===kind&&s.active);
    const maximum=kind==="health"?PICKUP_RULES.maxActiveHealth:kind==="mana"?PICKUP_RULES.maxActiveMana:Infinity;
    const slot=active.length<maximum?this.slots.find(s=>s.kind===kind&&!s.active):undefined;
    // Health and mana drops retain their value at the visual cap by merging
    // into the nearest existing orb instead of creating an uncollectable pile.
    if(!slot){const nearest=active.reduce((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)<Math.hypot(b.x-point.x,b.y-point.y)?a:b);nearest.amount+=amount;nearest.large ||= large;this.changed();return;}
    Object.assign(slot,{active:true,large,amount,x:point.x,y:point.y,born:now,pulling:kind==="bloodShards",serial:++this.serial});this.changed();
  }
  private take(slot:CombatPickup){
    // Reserve consumption before any gain/overflow reaction can re-enter.
    if(!slot.active)return;const {kind,amount}=slot;slot.active=false;slot.amount=0;this.changed();if(kind!=="soulShards"||this.soulsAllowed())this.collect(kind,amount);
  }
  step(now:number,dt:number,player:PickupPoint,bloodHud:PickupPoint){
    for(const s of this.slots){
      if(!s.active)continue;
      if(s.kind==="soulShards"&&!this.soulsAllowed()){s.active=false;s.amount=0;this.changed();continue;}
      const blood=s.kind==="bloodShards",target=blood?bloodHud:player;
      const distance=Math.hypot(target.x-s.x,target.y-s.y);
      if(!s.pulling && distance<=PICKUP_RULES.pullRange)s.pulling=true;
      if(!s.pulling)continue;
      if(distance<=(blood?12:PICKUP_RULES.collectRange) && now-s.born>=120){this.take(s);continue;}
      const travel=Math.min(distance,Math.max(0,dt)/1000*(blood?PICKUP_RULES.bloodFlightSpeed:PICKUP_RULES.pullSpeed));
      if(distance>0){s.x+=(target.x-s.x)/distance*travel;s.y+=(target.y-s.y)/distance*travel;}
    }
  }
  /** Blood flights settle on leaving or defeat. */
  flushBlood(){for(const s of this.slots)if(s.active&&s.kind==="bloodShards")this.take(s);}
  hasGroundSoul(){return this.soulsAllowed()&&this.slots.some(s=>s.active&&s.kind==="soulShards");}
  clear(){for(const s of this.slots){s.active=false;s.amount=0;}this.changed();}
}
