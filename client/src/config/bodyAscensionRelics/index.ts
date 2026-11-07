import { loadOrderedJsonCatalog } from "@/config/loadOrderedJsonCatalog";

export const BODY_ASCENSION_RELIC_IDS = [
  "body-crimson-blood",
  "body-blood-concentration",
  "body-inner-reservoir",
  "body-expanded-reservoir",
  "body-blood-regeneration",
  "body-blood-circulation",
  "body-mana-flow",
  "body-mana-circulation",
  "body-tempered-body",
  "body-iron-flesh",
  "body-vital-essence",
  "body-flesh-tempering",
  "body-blood-acceleration",
  "body-swift-physique",
] as const;

type BodyAscensionDefinition = Record<string, any>;
const modules = import.meta.glob<BodyAscensionDefinition>("./*.json", { eager: true, import: "default" });
const definitions = loadOrderedJsonCatalog(modules, BODY_ASCENSION_RELIC_IDS, "body ascension relic");
export default BODY_ASCENSION_RELIC_IDS.map((id) => definitions[id]);
