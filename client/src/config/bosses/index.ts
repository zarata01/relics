import { loadOrderedJsonCatalog } from "@/config/loadOrderedJsonCatalog";

export const BOSS_PROFILE_IDS = [
  "dragon",
  "inferno-golem",
  "glacial-wyrm",
  "celestial-knight",
  "ancient-earth-titan",
  "giant-yeti",
  "lightning-scorpion-king",
  "dark-earth-turtle",
] as const;

import settings from "./settings.json";

type BossProfile = Record<string, any>;
const modules = import.meta.glob<BossProfile>("./profiles/*.json", { eager: true, import: "default" });
const profiles = loadOrderedJsonCatalog(modules, BOSS_PROFILE_IDS, "boss profile");
export default { ...settings, profiles };
