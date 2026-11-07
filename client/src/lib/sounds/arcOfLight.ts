import { gameClock } from "@/lib/gameClock";
import { noise, tone } from "./audioContext";

let lastPlayedAt = -Infinity;
/** A short, rate-limited electrical crackle for Arc of Light's chain links. */
export function playArcOfLightSound() {
  const now=gameClock.now();
  if(gameClock.isPaused() || now-lastPlayedAt<45)return;
  lastPlayedAt=now;
  tone({frequency:940,endFrequency:1860,duration:.055,type:"square",volume:.012});
  tone({frequency:2280,endFrequency:1320,duration:.075,type:"triangle",volume:.009,delay:.012});
  noise({duration:.038,volume:.007,filter:3400});
}
