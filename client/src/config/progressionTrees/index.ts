import { loadOrderedJsonCatalog } from "@/config/loadOrderedJsonCatalog";

export const PROGRESSION_TREE_IDS = [
  "life",
  "chaos",
  "fire",
  "light",
  "cold",
  "projectiles",
  "area",
  "support",
] as const;

type ProgressionTree = Record<string, any>;
const modules = import.meta.glob<ProgressionTree>("./*.json", { eager: true, import: "default" });
const byId = loadOrderedJsonCatalog(modules, PROGRESSION_TREE_IDS, "progression tree");
export default { trees: PROGRESSION_TREE_IDS.map((id) => byId[id]) };
