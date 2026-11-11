import type { RelicStackTrack, StackEventName, StackReward, StackRank } from "@/lib/relicStackingTypes";
import { describeRelicSpell } from "@/lib/relicSpellPrinter";
import { describeRelicCondition } from "@/lib/relicEffects/printer";
import { resistanceRuleText, eventLabel, formatAmount, formatLevels, formatRule, formatStatLabel, statUnit, normalizeDescriptionContext, formatRuleValue, unknownFields, type DescriptionContext, type RankValueToken } from "@/lib/descriptions/formatters";
const events: Record<StackEventName, string> = {
 onShieldPointsLost:"Each committed non-decaying shield-points loss (not temporary shields)",
 onDamageTaken:"Each damage event that removes your HP or mana, excluding shields",
 onHpLost:"Each HP loss from damage, costs or relic consumption",
 onManaOffered:"Each mana offer, including at full mana",onManaGained:"Each actual mana gain",
 onManaRegenerated:"Each normal mana regeneration gain",onManaGainedNonRegen:"Each non-regeneration mana gain",
 onDamageReduced:"Each surviving damage resolution where flat or percentage reduction prevents damage",onDamageAbsorbed:"Each surviving damage resolution with positive damage absorbed",onReceiveHealing:"Each received healing offer after increases, before absorption",onHitLanded:"Each landed hit (including blocked hits)",onAutoAttackHit:"Each landed auto-attack hit",onHitTaken:"Each incoming landed hit",onDamageInstance:"Each instance of damage dealt to enemies, including damage-over-time",onHitDamage:"Each damaging attack or spell hit dealt to enemies (including echoes/returns, excluding DoT)",onHpDamageDealt:"Each instance of damage dealt to enemy HP",onRoomLeaving:"Each room departure",
 onAutoAttack: "Each performed auto attack (including extra attacks)", onDash: "Each successful dash", onSuccessfulSpellCast: "Each successful ordinary or relic spell cast (including echoes, not aura pulses or failed attempts)",
 onSpellHit: "Each resolved offensive spell hit", onDamageDealt: "Each hit that deals actual damage to enemies (including damaging ailment ticks)", onDodge: "Each genuine dodge of a hit (not a spell counter or damage-over-time tick)", onBlock: "Each genuine block of a hit (not a spell counter or damage-over-time tick)",
 onKill: "Each credited enemy kill", onEliteKill: "Each credited elite kill in campaign combat", onRoomCompleted: "Each completed room (including caches)",
 onShieldDamageTaken: "Each surviving hit that removes shield", onShieldBroken: "Each surviving hit that empties universal shield", onHpDamageTaken: "Each surviving hit that removes HP",
 onManaSpent: "Each committed mana spending event", onAilmentApplied: "Each Burn or Shock application/refresh", onAilmentReceived:"Each Shock applied or refreshed on you", onHealingAttempt: "Each healing offer (including denied offers)", onHeal: "Each actual HP restoration", onOverheal: "Each excess healing offer",
};
const trackFields: Record<keyof RelicStackTrack, true> = {objective:true,enabled:true,stackNameOrID:true,name:true,stacksNeedForObjectiv:true,maxStacks:true,stacksPerTrigger:true,currentStackScope:true,stackResetCondition:true,timerResetSeconds:true,stackRewardMode:true,stackOverflowMode:true,stackConsumeMode:true,rewardResetCondition:true,maxRewards:true,generators:true,rewardPerObjective:true,completedStack:true};
const rewardFields: Record<StackReward["kind"], string[]> = {stat:["id","kind","stat","values","maxGranted"],resource:["id","kind","resource","amount"],temporaryShield:["id","kind","amount","durationSeconds"],spell:["id","kind","spell"]};
function castOrigins(rule: import("@/lib/combatRules").CombatRule | undefined) {
 if (!rule || !("left" in rule) || !["eq","in"].includes(rule.op)) return undefined;
 const left = rule.left;
 if (!(typeof left === "object" && left !== null && "scope" in left && "path" in left
  && left.scope === "event" && left.path === "castOrigin")) return undefined;
 if (typeof rule.right === "string") return [rule.right];
 return typeof rule.right === "object" && rule.right !== null && "list" in rule.right && Array.isArray(rule.right.list)
  && rule.right.list.every(value => typeof value === "string") ? rule.right.list : undefined;
}
function excludesEcho(rule: import("@/lib/combatRules").CombatRule | undefined) {
 return !!rule && "left" in rule && rule.op === "eq" && rule.right === false
  && typeof rule.left === "object" && rule.left !== null && "scope" in rule.left && "path" in rule.left
  && rule.left.scope === "event" && rule.left.path === "echo";
}
function hasOnlyOriginalCastOrigins(rule: import("@/lib/combatRules").CombatRule | undefined, expected: readonly string[]) {
 const clauses = rule && "all" in rule ? rule.all : rule ? [rule] : [];
 const originRule = clauses.find(clause => castOrigins(clause));
 const origins = castOrigins(originRule);
 return clauses.length === 2 && !!origins && origins.length === expected.length && expected.every(origin => origins.includes(origin))
  && clauses.some(clause => excludesEcho(clause));
}
export function describeStackTrack(t: RelicStackTrack, input: DescriptionContext = {}) {
 const options = normalizeDescriptionContext(input); options.rankTokens = [];
 const tokens: RankValueToken[] = options.rankTokens, lines: string[] = [], details: string[] = [], warnings = unknownFields(t,Object.keys(trackFields),"stacking track");
 const ranks = (value: StackRank | undefined, unit = "", fallback = 0) => Array.isArray(value) ? formatLevels(value,options,unit) : `${value ?? fallback}${unit}`;
 // Payout is a separate visible line with every relic-level value, even when progress uses the current rank.
 const payout = (bank: NonNullable<RelicStackTrack["completedStack"]>) => formatLevels(
  Array.isArray(bank.stacksPerObjective) ? bank.stacksPerObjective : [bank.stacksPerObjective ?? 1],
  {...options, rankMode:"inline", maxLevel:options.maxLevel ?? 5}
 );
 if(t.objective){
  const o=t.objective, bank=t.completedStack;
 const nouns:Partial<Record<StackEventName,string>>={onAutoAttack:"auto-attacks performed",onAutoAttackHit:"auto-attacks landed",onHitLanded:"hits landed (blocked hits count)",onHitTaken:"hits taken",onSuccessfulSpellCast:"successful spell casts",onDamageInstance:"instances of damage dealt to enemies (including DoT)",onHitDamage:"damaging hits dealt to enemies (no DoT)",onHpDamageDealt:"instances of damage dealt to enemy HP",onKill:"enemy kills",onEliteKill:"elite kills",onDodge:"dodges",onBlock:"blocks",onHeal:"HP actually restored to you",onOverheal:"overhealing",onReceiveHealing:"healing received (including at full HP)"};
  const amountLabels:Record<string,string>={shieldPointsLost:"non-decaying shield points lost",absorbedDamage:"incoming damage absorbed",storedAbsorbedPower:"absorbed power actually stored",healing:"HP actually restored to you",overheal:"overhealing",hpLost:"HP lost",manaGained:"mana actually gained",manaOffered:"mana offered",damageTaken:"damage taken by HP or mana (not shields)",effectiveHealing:"effective healing offered",damageAmount:"damage dealt to enemies",hpDamage:"damage dealt to enemy HP"};
  const amountPath=typeof o.amount==="object" && o.amount && "path" in o.amount ? o.amount.path : undefined;
  const amountLabel=amountPath ? amountLabels[amountPath] ?? (amountPath.startsWith("absorbedByElement.") || amountPath.startsWith("storedAbsorbedPowerByElement.") ? eventLabel(amountPath) : amountPath.startsWith("damageByElement.") ? `${amountPath.split(".")[1]} damage dealt to enemies` : amountPath.startsWith("hpDamageByElement.") ? `${amountPath.split(".")[1]} damage dealt to enemy HP` : formatRuleValue(o.amount!,options)) : formatRuleValue(o.amount ?? 0,options);
  const requirements=t.generators.map(g=>{
   const condition=g.condition ? describeRelicCondition(g.condition,options) : undefined;
   if(condition)warnings.push(...condition.warnings);
   const gates=[condition?.text,g.rules?formatRule(g.rules,options):undefined].filter(Boolean);
   const single=!o.retainExtraProgress && o.progressBarLimit===1;
   const receivedAmount=amountPath==="effectiveHealing" && g.event==="onReceiveHealing";
   const printedAmount=receivedAmount?"healing received (including at full HP)":amountLabel;
   const base=o.metric==="elapsed" ? `Every ${ranks(t.stacksNeedForObjectiv," s")} without a reset` : o.metric==="amount" ? `${single?"Reach at least":"Accumulate"} ${ranks(t.stacksNeedForObjectiv)} ${printedAmount}${single?" in a single event":""}` : `Every ${ranks(t.stacksNeedForObjectiv)} ${nouns[g.event] ?? events[g.event]}`;
   return `${base}${o.perTarget?" on the same target":""}${o.windowSeconds?` within ${o.windowSeconds} s`:""}${gates.length?` while ${gates.join(" AND ")}`:""}`;
  });
  lines.push(`${requirements.join(" OR ")}.`);
  if(bank)lines.push(`Gain ${payout(bank)} stacks of ${bank.name ?? bank.id} per objective completed.`);
  if(bank)lines.push(`Maximum contribution: ${ranks(bank.maxStacks)} stacks.`);
  if(o.resetWhen)lines.push(`Progress restarts when ${printReset(o.resetWhen,options)}.`);
  if(t.stackResetCondition!=="room_start")lines.push("Unfinished progress carries between rooms.");
  if(t.generators.some(g=>g.event==="onReceiveHealing"))details.push("Received healing counts valid offers even at full HP. This event currently measures after Healing Power and stack-based increases, before absorption, healing permission and the missing-HP limit. Full-HP regeneration only contributes if its caller emits an offer; it is normally skipped. Actual-restoration objectives instead count only HP truly recovered, excluding blocked, absorbed and excess amounts.");
  details.push(`Shared stack ID: ${bank?.id ?? "missing"}. Each eligible event contributes locally once. False conditions do not reset progress. Shared named stacks sum active relic contributions; each contributor has its own cap and removal subtracts only its amount.`);
  details.push(`Unspent progress ${o.retainExtraProgress?"carries forward":"is discarded; false plus a one-completion limit means each event must qualify alone"}; completions per event: ${o.progressBarLimit===-1?"unlimited up to stack capacity":o.progressBarLimit}. Local progress advances only in active game time and freezes on pause. Same-target histories are independent. Standard room-boundary resets affect progress only, not earned stacks.`);
  return {lines,details,warnings,rankValues:tokens};
 }
 if (!t.enabled) lines.push("Disabled: this track generates no stacks or rewards.");
 for (const generator of t.generators) {
   const condition = generator.condition ? describeRelicCondition(generator.condition,options) : undefined;
   if(condition)warnings.push(...condition.warnings);
   const ordinarySpellCast = generator.event === "onSuccessfulSpellCast" && hasOnlyOriginalCastOrigins(generator.rules,["ordinary"]);
   const autoCast = generator.event === "onSuccessfulSpellCast" && hasOnlyOriginalCastOrigins(generator.rules,["relic"]);
   const ordinaryOrAutoCast = generator.event === "onSuccessfulSpellCast" && hasOnlyOriginalCastOrigins(generator.rules,["ordinary","relic"]);
   const event = ordinarySpellCast || ordinaryOrAutoCast ? "Each successful ordinary spell cast" : autoCast ? "Each successful original cast of an auto-cast relic spell" : events[generator.event] ?? `Unsupported stack event ${generator.event}`;
   lines.push(`${event} adds ${ranks(generator.stacksPerTrigger ?? t.stacksPerTrigger)} ${t.name ?? t.stackNameOrID} objective-progress point(s)${condition?.text ? `; requires ${condition.text}` : ""}${generator.rules && !ordinarySpellCast && !autoCast && !ordinaryOrAutoCast ? `; requires ${formatRule(generator.rules,options)}` : ""}.`);
   warnings.push(...unknownFields(generator,["event","stacksPerTrigger","condition","rules"],"stack generator"));
   if(!events[generator.event])warnings.push("This generator has no completed-event dispatch contract.");
 }
 lines.push(`Objective-progress threshold: ${ranks(t.stacksNeedForObjectiv)} points. Progress cap: ${ranks(t.maxStacks)}. ${t.stackRewardMode === "once" ? "Reward once per reward window" : t.stackRewardMode === "repeat" ? "Complete an objective for each full threshold" : "While held: floor(current stacks / objective) reward units; never consume stacks"}. Limit: ${t.stackRewardMode === "once" ? "1" : ranks(t.maxRewards)} ${t.stackRewardMode === "continuous" ? "active units" : "objective completions"}.`);
 if(t.completedStack){
  const bank=t.completedStack;
  warnings.push(...unknownFields(bank,["id","name","maxStacks","stacksPerObjective"],"completedStack"));
  lines.push(`Gain ${payout(bank)} stacks of ${bank.name ?? bank.id} per objective completed. Completed-stack cap: ${ranks(bank.maxStacks)}. Stable stack ID: ${bank.id}.`);
  lines.push("Completed stacks persist across rooms and objective-progress resets for this run. Separate ordinary stack-based effects read them; gaining a stack does not itself restore mana or grant an unowned stat.");
  details.push("Completed stacks reset only on new run/removal, not room/timer/progress/reward-window resets. No timed/refreshing completed-bank duration is implemented. At a full bank, stop building objectives; truncated bank overflow is discarded. rewardCount counts objectives, not bank size. IDs are unique per owning relic; equal display names do not share stacks.");
 }
 for (const reward of t.rewardPerObjective) {
   warnings.push(...unknownFields(reward,rewardFields[reward.kind] ?? [],"stack reward"));
   if (reward.kind === "stat") {
     lines.push(`${t.stackRewardMode === "continuous" ? "Per active unit" : "Per objective"}: ${ranks(reward.values,statUnit(reward.stat))} ${formatStatLabel(reward.stat)}${reward.maxGranted !== undefined ? `; total owned contribution capped at ±${ranks(reward.maxGranted,statUnit(reward.stat))}` : ""}.`);
     details.push("Stat rewards are owned flat contributions in actual stat units; an Increased* destination uses the existing increased-stat bucket. Signed contributions are allowed. Total contribution defaults to a ±1,000,000 safety cap unless maxGranted is authored. Repeat/once upgrades keep historically earned amounts; continuous bonuses rebase to the new rank.");
     if(reward.stat === "attackDamage")details.push("Attack Damage adds to the Physical base component of basic attacks. Other spell formulas benefit only if they explicitly read Attack Damage; it is not a universal damage multiplier.");
     if(reward.stat === "maxHp" || reward.stat === "increasedMaxHp")details.push("A genuine increase in maximum HP offers normal healing equal to the increase; healing modifiers/prevention apply. Decreases only clamp excess HP without HP-loss events. Reconstruction does not heal again.");
     if(reward.stat === "maxMana")details.push("Maximum-mana bonuses change capacity without restoring current mana.");
     if(/^elements\.[^.]+\.(resistance|increasedResistance)$/.test(reward.stat))details.push(resistanceRuleText());
     if(/^elements\.[^.]+\.flatDamage$/.test(reward.stat))details.push("Matching elemental flat damage adds a normal damage component to basic attacks and uses existing elemental increased-flat-damage scaling. It is not implicitly added to spells; spell formulas benefit only when they explicitly read this stat or total bonus flat damage. It also contributes to matching absorbed-power capacity.");
   } else if (reward.kind === "resource") {
     lines.push(`Per objective: ${reward.resource === "health" ? "offer healing of" : "recover"} ${formatAmount(reward.amount,options)} ${reward.resource === "health" ? "HP" : "mana"}.`);
     details.push(reward.resource === "health" ? "Direct relic healing is scaled by Healing Power, not spell-only healing strength. Healing permission can deny restoration; offers, actual healing and overheal use the existing receipts." : "Mana restoration cannot exceed maximum mana; already-full mana still consumes the objective.");
   } else if (reward.kind === "temporaryShield") {
     lines.push(`Per objective: gain ${formatAmount(reward.amount,options)} temporary universal shield for ${ranks(reward.durationSeconds," s")}.`);
     details.push("Shielding-spell strength and support duration modifiers apply. Each grant expires independently; removing this relic removes its remaining tranches. Expiring/consuming shields does not erase stack rewards or build stacks.");
   } else if (reward.kind === "spell") {
     const spell = describeRelicSpell(reward.spell,options);
     lines.push(`Per objective: offer ${reward.spell.name} — ${spell.summary} Base reward-spell cooldown: ${ranks(reward.spell.cooldown," s")}.`);
     details.push(...spell.details.filter(line=>!line.startsWith("Declared base cooldown:"))); warnings.push(...spell.warnings);
     lines.push(...spell.conditions.map(line=>`Reward spell requires: ${line}`));
     details.push("One-shot queued spell, resolved on the next active combat tick. Failed costs/targets/conditions or an active reward-spell cooldown spend the objective without retry. Its cooldown uses normal spell haste/reduction and a 0.1 s floor; remaining cooldown is saved and only advances during active combat. Existing cooldown-reduction actions support all/specific/last-used reward spells; later haste changes do not rescale a previously reserved remaining span. Aura state uses the existing relic spell lifecycle; no extra stack events from pulses/echoes.");
   } else warnings.push("Unsupported stack reward; no effect handler.");
 }
 const reset = t.stackResetCondition === "room_start" ? "at each new room" : t.stackResetCondition === "run_start" ? "at each new run" : t.stackResetCondition === "timer" ? `every ${ranks(t.timerResetSeconds," s")} of visible active combat` : "only when removed or a new run starts";
 lines.push(`Objective progress resets ${reset}. ${t.stackRewardMode === "continuous" ? "The current-stack bonus changes with the stack count and disappears on reset." : t.completedStack && !t.rewardPerObjective.length ? "Completed owned stacks do not reset with this progress; stack-derived effects use their live count." : `Earned stat rewards ${t.rewardResetCondition === "room_start" ? "reset at the next room" : "persist for this run"}; stack resets alone do not remove them.`}`);
 details.push(`Stack scope: ${t.currentStackScope}; identity is always creature + relic + ${t.stackNameOrID}. Every owned stat contribution is removed on deletion/destruction/deactivation through the relic removal path. No reward becomes permanent character progression. Once/repeat counts reset ${t.rewardResetCondition === "room_start" ? "at room start" : "at run start/removal"}.`);
 details.push(t.stackRewardMode === "continuous" ? "Clamp held stacks to maxStacks before computing active units. No stacks are consumed and no consumable rewards are emitted." : t.stackOverflowMode === "discard_excess" ? "Clamp to maxStacks before checking objectives; excess stacks are discarded. With max10/objective10, +25 grants one reward." : t.stackOverflowMode === "discard_remainder" ? "Check the incoming pool before the held cap, then discard the remainder after rewards. With objective10, +25 grants two rewards and retains zero." : "Check the incoming pool before the held cap. With objective10, +25 grants two rewards and retains5 (once mode grants at most one). Unspent stacks are capped at maxStacks.");
 if(t.stackRewardMode !== "continuous")details.push(t.stackConsumeMode === "reset" ? "After this generator's objective batch, reset all remaining stacks." : "Consume one objective's stacks for each activation; retain the remainder unless overflow policy discards it.");
 if(t.generators.some(g=>g.event==="onRoomCompleted"))details.push("Room-completion rewards are limited to stats and health/mana. Damage-free rules read actual incoming mana/HP damage, including DoT but excluding all shields (roomDamage), or only HP damage (roomHpDamage). Fully prevented hits, sacrifices and other resource payments are not incoming hit damage. Completion is saved once per room; caches have zero combat damage.");
 details.push("Objectives count attempts, not guaranteed positive restoration or successful casts; full/denied pools still consume stacks. At most32 objectives per track per event; remaining stacks are held up to maxStacks. Stack pools and counters have a 1,000,000 safety limit. Multiple generators are checked independently in definition order. Each unique effect/reward node can activate three times per descendant branch. Different nodes have independent counters; there is no total-depth limit. Unknown resource context amounts do not grant a resource.");
 if(t.completedStack && t.stackRewardMode==="continuous")warnings.push("Completed banks require once/repeat objectives; continuous mode only evaluates held progress.");
 if(t.stackRewardMode === "continuous" && t.rewardPerObjective.some(r=>r.kind!=="stat"))warnings.push("Continuous rewards must be reversible stats, not healing, shields or spells.");
 return {lines,details,warnings:[...new Set(warnings)],rankValues:tokens};
}

function printReset(rule: import("@/lib/relicStackingTypes").StackResetRule, options: DescriptionContext): string {
 if("all" in rule)return `(${rule.all.map(x=>printReset(x,options)).join(" AND ")})`;
 if("any" in rule)return `(${rule.any.map(x=>printReset(x,options)).join(" OR ")})`;
 if("idle" in rule)return `${rule.idle.event==="onAutoAttack"?"you perform no auto-attacks":`no ${events[rule.idle.event]} occurs`} for ${rule.idle.seconds} s${rule.idle.rules ? ` that satisfies ${formatRule(rule.idle.rules,options)}` : ""}`;
 return `${"event" in rule ? events[rule.event] : ""}${rule.rules?` ${formatRule(rule.rules,options)}`:""}`.trim();
}
