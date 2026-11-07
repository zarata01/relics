import { loadOrderedJsonCatalog } from "@/config/loadOrderedJsonCatalog";

export const SHRINE_IDS = [
  "vigor-shrine",
  "focus-shrine",
  "might-shrine",
  "fleet-shrine",
  "tempo-shrine",
  "aegis-shrine",
  "renewal-shrine",
  "mystic-shrine",
  "volley-shrine",
  "echo-shrine",
  "shelter-shrine",
  "sustenance-shrine",
  "ember-guardian-shrine",
  "winter-shrine",
  "radiance-shrine",
  "stone-shrine",
  "ascendant-storm-needles",
  "ascendant-cataclysm",
  "ascendant-frenzy",
  "ascendant-fortress",
  "ascendant-blood-sun",
  "ascendant-reservoir",
  "ascendant-predator",
  "ascendant-renewal-oath",
  "ascendant-ember-tyrant",
  "ascendant-thunder-caller",
] as const;

import settings from "../shrineSettings.json";

type ShrineDefinition = Record<string, any>;
const modules = import.meta.glob<ShrineDefinition>("./*.json", { eager: true, import: "default" });
const byId = loadOrderedJsonCatalog(modules, SHRINE_IDS, "shrine");
export default { ...settings, unique: SHRINE_IDS.map((id) => byId[id]) };
