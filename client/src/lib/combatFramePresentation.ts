/** Arena frame notification for small cosmetic projections only. No scheduling or simulation. */
const listeners=new Set<()=>void>();
export function subscribeCombatFrame(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function publishCombatFrame(){for(const listener of listeners){try{listener();}catch{/* Projection must not interrupt combat. */}}}
