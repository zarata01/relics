import { getHitElementStyle } from "@/lib/hitFeedback";
import { noise, tone } from "./audioContext";

/** Short attack + body + elemental tail. Existing resolved-hit limits own density. */
export function playTakeHitSound(element = "physical", intensity = 0, guarded = false) {
  const style = getHitElementStyle(element);
  const strength = guarded ? .4 : .72 + Math.max(0, Math.min(1, intensity)) * .28;
  noise({ duration: guarded ? .045 : .095, volume: .045 * strength, filter: style.filter });
  tone({ frequency: guarded ? 440 : 145, endFrequency: guarded ? 220 : 55, duration: guarded ? .065 : .11,
    type: "sine", volume: .04 * strength });
  tone({ frequency: style.frequency, endFrequency: style.endFrequency, duration: guarded ? .07 : .16,
    type: element === "cold" ? "sine" : "triangle", volume: .025 * strength, delay: .008 });
  if (!guarded && (element === "light" || element === "cold")) {
    tone({ frequency: style.frequency * 1.6, endFrequency: style.endFrequency * 1.3,
      duration: .12, type: "sine", volume: .012 * strength, delay: .025 });
  }
}
