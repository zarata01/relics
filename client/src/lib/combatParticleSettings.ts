/** Presentation-only preference. Never read by damage, rewards or targeting. */
const key="relics.combat-particles.enabled.v1";
function read(fallback=true){try{return typeof window==="undefined"||localStorage.getItem(key)!=="false";}catch{return fallback;}}
let enabled=read(),memoryOnly=false;
const listeners=new Set<()=>void>();
function publish(){if(typeof document!=="undefined")document.documentElement.dataset.combatParticles=enabled?"on":"off";for(const listener of listeners)listener();}
function storage(event:StorageEvent){if(!memoryOnly&&(event.key===key||event.key===null)){enabled=read(enabled);publish();}}
export function getCombatParticlesEnabled(){return enabled;}
export function setCombatParticlesEnabled(value:boolean){enabled=value;try{localStorage.setItem(key,String(value));}catch{memoryOnly=true;/* Preserve the in-memory setting across route remounts. */}publish();}
export function subscribeCombatParticleSettings(listener:()=>void){
 if(!listeners.size&&typeof window!=="undefined"){if(!memoryOnly)enabled=read(enabled);window.addEventListener("storage",storage);}
 listeners.add(listener);if(typeof document!=="undefined")document.documentElement.dataset.combatParticles=enabled?"on":"off";
 return()=>{listeners.delete(listener);if(!listeners.size&&typeof window!=="undefined")window.removeEventListener("storage",storage);};
}
