/** Combat time advances only while gameplay is running. Persistence timestamps
 * remain real dates; never use these process-local deadlines as save metadata. */
const realNow = () => typeof performance === "undefined" ? Date.now() : performance.now();
const epochOrigin = Date.now() - realNow();
let pausedAt: number | undefined;
let pausedDuration = 0;
let manual = false;
let hidden = false;
let owners = 0;
const interactionPauses = new Set<symbol>();
let nextId = 1;
const listeners = new Set<() => void>();
type Task = { kind: "timer"; callback: () => void; due: number; repeat?: number; native?: number }
  | { kind: "frame"; callback: FrameRequestCallback; native?: number };
const tasks = new Map<number, Task>();

function now() { return (pausedAt ?? realNow()) - pausedDuration; }
function wallNow() { return epochOrigin + now(); }
function isPaused() { return pausedAt !== undefined; }
function clear(id: number | undefined) {
  if (id === undefined) return;
  const task = tasks.get(id);
  if (!task) return;
  if (task.native !== undefined) {
    if (task.kind === "frame") window.cancelAnimationFrame(task.native);
    else window.clearTimeout(task.native);
  }
  tasks.delete(id);
}
function arm(id: number, task: Task) {
  if (isPaused() || typeof window === "undefined") return;
  if (task.kind === "frame") {
    task.native = window.requestAnimationFrame(() => {
      task.native = undefined;
      if (isPaused() || tasks.get(id) !== task) return;
      tasks.delete(id);
      task.callback(now());
    });
  } else {
    task.native = window.setTimeout(() => {
      task.native = undefined;
      if (isPaused() || tasks.get(id) !== task) return;
      if (task.repeat === undefined) tasks.delete(id);
      // Schedule at most one interval pulse, not a missed-time catch-up burst.
      else task.due = now() + task.repeat;
      try { task.callback(); }
      finally { if (task.repeat !== undefined && tasks.get(id) === task) arm(id, task); }
    }, Math.max(0, task.due - now()));
  }
}
function refreshPause() {
  const wasPaused = isPaused();
  const shouldPause = owners > 0 && (manual || hidden || interactionPauses.size>0);
  if (shouldPause !== wasPaused) {
    if (shouldPause) {
      pausedAt = realNow();
      for (const task of tasks.values()) {
        if (task.native === undefined) continue;
        if (task.kind === "frame") window.cancelAnimationFrame(task.native);
        else window.clearTimeout(task.native);
        task.native = undefined;
      }
    } else {
      pausedDuration += Math.max(0, realNow() - pausedAt!);
      pausedAt = undefined;
      for (const [id, task] of tasks) arm(id, task);
    }
  }
  for (const listener of listeners) listener();
}
function visibilityChanged() { hidden = document.hidden; refreshPause(); }
function acquire() {
  owners += 1;
  if (owners === 1) {
    manual = false;
    hidden = document.hidden;
    document.addEventListener("visibilitychange", visibilityChanged);
    refreshPause();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    owners -= 1;
    if (owners === 0) {
      document.removeEventListener("visibilitychange", visibilityChanged);
      // Delayed attacks/feedback from a departed combat view must never leak
      // into the next room. Normal effect cleanup can still clear these IDs.
      for (const id of tasks.keys()) clear(id);
      manual = false; hidden = false; interactionPauses.clear();
      refreshPause();
    }
  };
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function schedule(callback: () => void, delay: number, repeat?: number) {
  const id = nextId++;
  const task: Task = { kind: "timer", callback, due: now() + Math.max(0, delay), repeat };
  tasks.set(id, task); arm(id, task); return id;
}

export const gameClock = {
  now, wallNow, isPaused, acquire, subscribe,
  isInteractionPaused:()=>interactionPauses.size>0,
  holdInteractionPause:(reason:string)=>{
    const token=Symbol(reason);interactionPauses.add(token);refreshPause();let released=false;
    return()=>{if(released)return;released=true;interactionPauses.delete(token);refreshPause();};
  },
  isHidden: () => hidden,
  toggleManualPause: () => { if (owners > 0 && !hidden && interactionPauses.size===0) { manual = !manual; refreshPause(); } },
  setTimeout: (callback: () => void, delay = 0) => schedule(callback, delay),
  setInterval: (callback: () => void, interval = 0) => schedule(callback, Math.max(1, interval), Math.max(1, interval)),
  clearTimeout: clear, clearInterval: clear, cancelAnimationFrame: clear,
  requestAnimationFrame: (callback: FrameRequestCallback) => {
    const id = nextId++;
    const task: Task = { kind: "frame", callback };
    tasks.set(id, task); arm(id, task); return id;
  },
};
