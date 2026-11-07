import { toast } from "sonner";
import {ShardAmount} from "@/components/ShardAmount";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, Crosshair, Expand, Flame, Heart, LockKeyhole, Minus, Plus, RotateCcw, Snowflake, TreePine, X, Zap } from "lucide-react";
import { useLocation } from "wouter";
import { getActiveCharacterId, getCharacters, getDeveloperMode, type Character } from "@/lib/gameStorage";
import { getRelicMaxLevel } from "@/lib/relicTypes";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { RelicEffectDisplay } from "@/components/RelicEffectDisplay";
import { SOUL_TREE_RESET_FEE, SOUL_TREES, SOUL_RELIC_BY_ID, canUnlockSoulNode, getSoulNodeCost, getSoulTreeLevel, getSoulTreeResetPreview, resetSoulTree, upgradeSoulTreeNode, type SoulTreeDefinition, type SoulTreeNode } from "@/lib/progressionTree";

type Camera = { x: number; y: number; zoom: number };
const MIN_ZOOM = 0.04, MAX_ZOOM = 2.5;
const activeCharacter = () => getCharacters().find(character => character.id === getActiveCharacterId()) ?? null;

function TreeArtwork({ tree }: { tree: SoulTreeDefinition }) {
  const [missing, setMissing] = useState(false);
  if (tree.kind === "cluster") return <div className="soul-cluster-backdrop"><h2>{tree.name}</h2><p>{tree.description}</p></div>;
  return missing ? <div className="soul-art-missing"><TreePine size={30}/><span>Background image not installed</span><code>{tree.background}</code></div>
    : <img className="soul-tree-art" src={tree.background} alt="" draggable={false} style={{ opacity: tree.backgroundOpacity }} onError={() => setMissing(true)} />;
}

export default function ProgressionTreePage() {
  const [, navigate] = useLocation();
  const viewport = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; start: Camera } | null>(null);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 0.5 });
  const [dragging, setDragging] = useState(false);
  const [character, setCharacter] = useState<Character | null>(activeCharacter);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [resetRequest, setResetRequest] = useState<{ characterId: string; characterName: string; treeId: string; treeName: string; refund: number; signature: string } | null>(null);
  useEffect(() => { if (notice) toast(notice); }, [notice]);
  const levels = character?.soulTreeLevels ?? {};
  const developerMode = getDeveloperMode();
  const [focusedTreeId, setFocusedTreeId] = useState("life");
  const currentTree = SOUL_TREES.find(tree => tree.id === focusedTreeId) ?? SOUL_TREES[0];
  const resetPreview = getSoulTreeResetPreview(currentTree.id, levels);
  const selectedTree = SOUL_TREES.find(tree => tree.nodes.some(node => node.relicId === selected));
  const selectedNode = SOUL_TREES.flatMap(tree => tree.nodes).find(node => node.relicId === selected);
  const relic = selected ? SOUL_RELIC_BY_ID.get(selected) : undefined;
  const level = relic ? getSoulTreeLevel(levels, relic.id) : 0;
  const maximum = relic ? getRelicMaxLevel(relic) : 1;
  const unlocked = !!selectedNode && canUnlockSoulNode(selectedNode, levels, developerMode, character?.soulLevel ?? 0);
  const cost = selectedNode ? getSoulNodeCost(selectedNode, level, developerMode) : 0;

  const fit = useCallback(() => {
    const rect = viewport.current?.getBoundingClientRect();
    if (!rect || !currentTree) return;
    const zoom = Math.min(0.8, Math.max(MIN_ZOOM, Math.min((rect.width - 40) / currentTree.width, (rect.height - 80) / currentTree.height)));
    setCamera({ x: -currentTree.x * zoom, y: -currentTree.y * zoom, zoom });
  }, [currentTree]);
  const fitAll = useCallback(() => {
    const rect = viewport.current?.getBoundingClientRect(); if (!rect || !SOUL_TREES.length) return;
    const left = Math.min(...SOUL_TREES.map(tree => tree.x-tree.width/2));
    const right = Math.max(...SOUL_TREES.map(tree => tree.x+tree.width/2));
    const top = Math.min(...SOUL_TREES.map(tree => tree.y-tree.height/2));
    const bottom = Math.max(...SOUL_TREES.map(tree => tree.y+tree.height/2));
    const zoom = Math.max(MIN_ZOOM, Math.min((rect.width-40)/(right-left),(rect.height-60)/(bottom-top),MAX_ZOOM));
    setCamera({ zoom, x: -(left+right)/2*zoom, y: -(top+bottom)/2*zoom });
  }, []);
  useEffect(() => {
    const rect = viewport.current?.getBoundingClientRect(); if (!rect || !currentTree) return;
    // Keep the enlarged background visibly larger; full-tree fitting is opt-in.
    const zoom = Math.max(0.28, Math.min(0.65, rect.width/1500, rect.height/1300));
    setCamera({ zoom, x: -currentTree.x*zoom, y: -(currentTree.y+160)*zoom });
  }, [currentTree]);
  useEffect(() => {
    const refresh = () => { setCharacter(activeCharacter()); setResetRequest(null); };
    window.addEventListener("storage", refresh); window.addEventListener("focus", refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("focus", refresh); };
  }, []);
  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const rect = viewport.current?.getBoundingClientRect(); if (!rect) return;
    const point = { x: (clientX ?? rect.left + rect.width / 2) - rect.left - rect.width / 2,
      y: (clientY ?? rect.top + rect.height / 2) - rect.top - rect.height / 2 };
    setCamera(previous => {
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, previous.zoom * factor));
      const ratio = zoom / previous.zoom;
      return { zoom, x: point.x - (point.x - previous.x) * ratio, y: point.y - (point.y - previous.y) * ratio };
    });
  }, []);
  useEffect(() => {
    const element = viewport.current; if (!element) return;
    const wheel = (event: WheelEvent) => { event.preventDefault(); zoomAt(Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.04 : 0.0015)), event.clientX, event.clientY); };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [zoomAt]);
  const beginPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: camera };
    event.currentTarget.setPointerCapture(event.pointerId); setDragging(true);
  };
  const endPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null; setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const purchase = () => {
    if (!relic) return;
    const result = upgradeSoulTreeNode(relic.id);
    if (!result.ok) { setNotice(result.reason); return; }
    setCharacter(result.character); setNotice(`${relic.name} advanced to level ${result.level}.`);
  };
  const requestReset = () => {
    const fresh = activeCharacter();
    if (!fresh || fresh.id !== character?.id) {
      setCharacter(fresh); setNotice("The active character changed. Review the tree before resetting."); return false;
    }
    setCharacter(fresh);
    const preview = getSoulTreeResetPreview(currentTree.id, fresh.soulTreeLevels);
    if (!preview || preview.rankCount === 0) { setNotice("This tree has no unlocked ranks to reset."); return false; }
    if (fresh.soulShards < SOUL_TREE_RESET_FEE) { setNotice(`Requires ${SOUL_TREE_RESET_FEE} Soul Shards to reset this tree.`); return false; }
    setResetRequest({ characterId: fresh.id, characterName: fresh.name, treeId: currentTree.id, treeName: currentTree.name, refund: preview.refund, signature: preview.signature });
    return true;
  };
  const confirmReset = () => {
    if (!resetRequest) return;
    const result = resetSoulTree(resetRequest.treeId, resetRequest.characterId, resetRequest.signature);
    setResetRequest(null);
    if (!result.ok) { setCharacter(activeCharacter()); setNotice(result.reason); return; }
    setCharacter(result.character);
    if (SOUL_TREES.find(tree => tree.id === resetRequest.treeId)?.nodes.some(node => node.relicId === selected)) setSelected(null);
    setNotice(`${resetRequest.treeName} reset. Refunded ${result.refund} Soul Shards; paid ${result.fee} Soul Shards reset fee.`);
  };
  const linkPoint = (tree: SoulTreeDefinition, id: string) => id === "crest" ? tree.crest : tree.nodes.find(node => node.relicId === id);
  const nodeButton = (node: SoulTreeNode) => {
    const definition = SOUL_RELIC_BY_ID.get(node.relicId); if (!definition) return null;
    const rank = getSoulTreeLevel(levels, definition.id), cap = getRelicMaxLevel(definition);
    const available = canUnlockSoulNode(node, levels, developerMode, character?.soulLevel ?? 0);
    return <button key={node.relicId} className={`soul-node ${definition.tier === "legendary" ? "soul-node-legendary" : ""} ${rank > 0 ? "awakened" : ""} ${!available ? "locked" : ""} ${selected === node.relicId ? "selected" : ""}`}
      style={{ left: node.x, top: node.y, width: node.size, height: node.size }} onClick={() => { setSelected(node.relicId); setNotice(""); }}
      aria-label={`${definition.name}, level ${rank} of ${cap}${available ? "" : ", locked"}`} aria-pressed={selected === node.relicId}>
      <img src={definition.image} alt="" draggable={false}/>{!available && <LockKeyhole className="soul-node-lock" size={19}/>}
      <span className="soul-node-rank">{rank}/{cap}</span><span className="soul-node-label">{definition.name}</span>
    </button>;
  };
  return <main className="soul-tree-page">
    <header className="soul-tree-toolbar"><button onClick={() => navigate("/main")}><ArrowLeft size={18}/><span>Back</span></button>
      <div className="soul-tree-focus" aria-label="Focus tree">{SOUL_TREES.filter(tree => tree.nodes.length > 0).map(tree => <button key={tree.id} onClick={() => { setFocusedTreeId(tree.id); setSelected(null); setNotice(""); }} aria-pressed={focusedTreeId === tree.id}>{tree.name.replace(/^Tree of /, "")}</button>)}</div>
      <div className="soul-character-ledger"><span>{character?.name ?? "No character selected"}</span><strong>Soul level {character?.soulLevel ?? "—"}</strong><ShardAmount kind="soul" amount={character?.soulShards ?? 0}/></div></header>
    <section className="soul-tree-stage" aria-label="Soul progression tree view">
    <div ref={viewport} className={`soul-tree-viewport ${dragging ? "panning" : ""}`} tabIndex={0} aria-label="Progression canvas. Drag to pan; use the mouse wheel to zoom. Arrow keys pan; plus and minus zoom; Home centers the tree."
      onPointerDown={beginPan} onPointerMove={event => { const drag = gesture.current; if (drag?.id === event.pointerId) setCamera({ ...drag.start, x: drag.start.x + event.clientX - drag.x, y: drag.start.y + event.clientY - drag.y }); }}
      onPointerUp={endPan} onPointerCancel={endPan} onLostPointerCapture={() => { gesture.current = null; setDragging(false); }}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        const moves: Record<string, [number, number]> = { ArrowLeft: [64,0], ArrowRight: [-64,0], ArrowUp: [0,64], ArrowDown: [0,-64] };
        if (moves[event.key]) { event.preventDefault(); const [x,y] = moves[event.key]; setCamera(prev => ({ ...prev, x: prev.x+x, y: prev.y+y })); }
        else if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomAt(1.2); }
        else if (event.key === "-") { event.preventDefault(); zoomAt(1/1.2); }
        else if (event.key === "Home") { event.preventDefault(); fit(); }
      }}>
      <div className="soul-world" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}>
        {SOUL_TREES.map(tree => <section className={`soul-tree-region soul-tree-${tree.id}`} key={tree.id} aria-label={tree.name} style={{ left: tree.x-tree.width/2, top: tree.y-tree.height/2, width: tree.width, height: tree.height }}>
          <TreeArtwork tree={tree}/><svg className="soul-connections" viewBox={`0 0 ${tree.width} ${tree.height}`} aria-hidden="true">
            {tree.links.map((link,index) => { const from=linkPoint(tree,link.from),to=linkPoint(tree,link.to); if (!from || !to) return null;
              const active = (link.from === "crest" || getSoulTreeLevel(levels,link.from)>0) && (link.to === "crest" || getSoulTreeLevel(levels,link.to)>0);
              return <path key={index} className={active ? "active" : ""} d={`M ${from.x} ${from.y} C ${from.x} ${(from.y+to.y)/2}, ${to.x} ${(from.y+to.y)/2}, ${to.x} ${to.y}`}/>; })}
          </svg>{tree.id !== "chaos" && tree.kind !== "cluster" && <div className="soul-tree-crest" style={{ left: tree.crest.x, top: tree.crest.y }}>{tree.id === "fire" ? <Flame size={24}/> : tree.id === "cold" ? <Snowflake size={24}/> : tree.id === "light" ? <Zap size={24}/> : tree.nodes.length > 0 ? <Heart size={24}/> : <strong>{tree.name}</strong>}</div>}
          {tree.nodes.map(nodeButton)}
        </section>)}
      </div>
    </div>
    <div className="soul-camera-controls" aria-label="Canvas controls"><button onClick={() => zoomAt(1/1.2)} aria-label="Zoom out"><Minus size={14}/></button><output>{Math.round(camera.zoom*100)}%</output><button onClick={() => zoomAt(1.2)} aria-label="Zoom in"><Plus size={14}/></button><button onClick={fit} aria-label="Center and fit focused tree"><Crosshair size={14}/></button><button onClick={fitAll} aria-label="Show all trees and skill clusters" title="Show all trees and skill clusters"><Expand size={14}/></button></div>
    <p className="soul-canvas-hint">Drag · Scroll to zoom · Click a relic</p>
    {relic && selectedNode && <aside className="soul-node-panel" aria-label={`${relic.name} details`}>
      <button className="soul-panel-close" aria-label="Close relic details" onClick={() => setSelected(null)}><X size={18}/></button>
      <div className="soul-panel-title"><img src={relic.image} alt=""/><div><small>{relic.tier === "legendary" ? "LEGENDARY SOUL RELIC" : "SOUL RELIC"} · {selectedTree?.name.toUpperCase() ?? "SOUL"}</small><h2>{relic.name}</h2><span>Level {level}/{maximum}</span></div></div>
      <p>{relic.description}</p><h3>{level > 0 ? "Current effect" : "Not yet awakened"}</h3>
      {level > 0 && relic.effects.map((effect,i) => <RelicEffectDisplay key={i} effect={effect} level={level} maxLevel={maximum}/>)}
      {level < maximum && <><h3>Next level · {level+1}</h3>{relic.effects.map((effect,i) => <RelicEffectDisplay key={i} effect={effect} level={level+1} maxLevel={maximum}/>)}<p className="soul-level-cost">{developerMode ? "Developer mode · Free upgrade · No prerequisites" : cost === 0 ? "Free upgrade" : <><ShardAmount kind="soul" amount={cost}/> · <ShardAmount kind="soul" amount={character?.soulShards ?? 0}/> available</>}</p></>}
      {!!selectedNode.requiredSoulLevel && <p className="soul-requirement">Requires character Soul Level {selectedNode.requiredSoulLevel}{developerMode ? " · bypassed in developer mode" : ` · current ${character?.soulLevel ?? 0}`}.</p>}
      {!unlocked && <p className="soul-requirement">Requires {selectedNode.requires.map(req => `${SOUL_RELIC_BY_ID.get(req.relicId)?.name ?? req.relicId} level ${req.level}`).join(" and ")}.</p>}
      <button className="soul-upgrade-button" disabled={!character || !unlocked || level >= maximum || (character.soulShards < cost)} onClick={purchase}>{level >= maximum ? "Fully leveled" : !unlocked ? "Locked" : level === 0 ? "Awaken relic" : "Level up"}</button>
      <p className="soul-run-note">{developerMode ? "Developer upgrades are saved to your character. Re-enter Test Area to load these soul relics; existing runs are unchanged." : "Saved to your character. Applied to new runs through the shared relic stat system."}</p>
    </aside>}
    </section>
    <AlertDialog open={resetRequest !== null} onOpenChange={open => { if (!open) setResetRequest(null); }}>
      <footer className="soul-tree-reset-footer" aria-label={`${currentTree.name} reset`}>
        <span className="soul-tree-reset-copy">{resetPreview?.rankCount ?? 0} unlocked ranks · Are you sure you want to refund {currentTree.name}?</span>
        <AlertDialogTrigger asChild><button type="button" className="soul-tree-reset-button"
          disabled={!character || !resetPreview?.rankCount || character.soulShards < SOUL_TREE_RESET_FEE}
          title={!character ? "Choose a character first." : character.soulShards < SOUL_TREE_RESET_FEE ? `Requires ${SOUL_TREE_RESET_FEE} Soul Shards before resetting.` : `Reset only ${currentTree.name}`}
          onClick={event => { if (!requestReset()) event.preventDefault(); }}>
          <RotateCcw size={16} aria-hidden="true" />Reset · <ShardAmount kind="soul" amount={SOUL_TREE_RESET_FEE}/>
        </button></AlertDialogTrigger>
      </footer>
      <AlertDialogContent className="soul-reset-dialog">
        <AlertDialogHeader><AlertDialogTitle>Reset {resetRequest?.treeName}?</AlertDialogTitle>
          <AlertDialogDescription>Refund <ShardAmount kind="soul" amount={resetRequest?.refund ?? 0}/> and pay <ShardAmount kind="soul" amount={SOUL_TREE_RESET_FEE}/> to reset this tree for {resetRequest?.characterName}. The fee must be available before the refund. Other trees and existing runs stay unchanged.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel className="soul-reset-cancel">Cancel</AlertDialogCancel><AlertDialogAction className="soul-reset-confirm" onClick={confirmReset}>Reset · <ShardAmount kind="soul" amount={SOUL_TREE_RESET_FEE}/></AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </main>;
}
