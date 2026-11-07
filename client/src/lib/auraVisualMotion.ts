import type { RelicSpellDefinition } from "@/lib/relicSpellTypes";
type Visual=NonNullable<NonNullable<RelicSpellDefinition["aura"]>["visual"]>;
/** Pure cosmetic sampling of paused simulation time. Integrate speed analytically:
 * multiplying time by a changing speed would cause jumps/reversals. No hitbox writes. */
export function getAuraVisualMotion(visual:Visual,seconds:number){
  const b=visual.breathing;
  if(!b)return {outerAngle:seconds/visual.rotationSeconds*360%360,innerAngle:0,outerScale:1,innerScale:0,glowOpacity:0,fireBrightness:1};
  const w=2*Math.PI/b.periodSeconds,t=Math.max(0,seconds);
  const angle=(range:[number,number],phase:number)=>{
    const low=Math.min(...range),high=Math.max(...range),mid=(low+high)/2,amp=(high-low)/2;
    return (mid*t+amp/w*(Math.cos(phase)-Math.cos(w*t+phase)))%360;
  };
  const wave=(phase:number)=>(1-Math.cos(w*t+phase))/2;
  const pulse=Math.min(10,Math.max(0,b.sizePulsePercent))/100;
  return {outerAngle:angle(b.outerDegreesPerSecond,0),innerAngle:-angle(b.innerDegreesPerSecond,Math.PI/2),
    outerScale:1+pulse*wave(0),innerScale:b.innerScale*(1+pulse*wave(Math.PI)),
    glowOpacity:b.glowOpacity[0]+(b.glowOpacity[1]-b.glowOpacity[0])*wave(Math.PI/3),
    // Two smooth frequencies produce visible fire shimmer without strobe/random state.
    fireBrightness:1.12+.22*Math.sin(t*5.7)+.1*Math.sin(t*11.3)};
}

/** Bounded decorative embers, independent of rotating image dots. Positions are
 * normalized to aura diameter, deterministic, and sampled only from paused time. */
export function getAuraSparkMotion(seconds:number,index:number) {
  const lifetime=1.05+(index%5)*.13;
  const phase=((Math.max(0,seconds)/lifetime+index*.61803398875)%1);
  const angle=index*2.399963229728653+seconds*.2;
  const radius=.72+.2*phase;
  return {x:50+Math.cos(angle)*radius*50,y:50+Math.sin(angle)*radius*50-phase*18,
    opacity:Math.sin(Math.PI*phase)*(.72+.28*Math.sin(seconds*9+index)**2),
    scale:1.25-phase*.9,size:2+index%3};
}
