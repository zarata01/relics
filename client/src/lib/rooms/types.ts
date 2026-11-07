export type ShrineBuff = { type: "stat" | "relic"; stat?: string; amount?: number; relicId?: string };
export type ShrineDefinition = { id: string; name: string; description: string; level: number; tier?: "standard"|"ascendant"; playstyle?:string; tradeoffs?: {stat:string;amountByLevel:number[]}[]; blessings?: { stat:string; amountByLevel:number[] }[]; monsters: Array<{ creatureId: string; count: number }>; reward: { type: "stat" | "relic"; stat?: string; amountByLevel?: number[]; relicId?: string } };
export type AltarSacrifice = { type: "currentHpPercent" | "maxManaPercent" | "resource" | "stat"; amount: number; stat?: string };
export type AltarReward = { type: "stat" | "relic" | "exp" | "shards" | "content"; stat?: string; amount?: number; amountByLevel?: number[]; relicId?: string; contentId?: string };
export type AltarChoice = { id: string; title: string; description?: string; sacrifice: AltarSacrifice; reward: AltarReward };
export type AltarDefinition = { id: string; name: string; description: string; level: number; choices: AltarChoice[]; waves: { count: number; roles: string[] } };
