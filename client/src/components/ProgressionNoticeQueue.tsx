import { useEffect, useState } from "react";
import { BookOpen, Sparkles, Star } from "lucide-react";
import { useLocation } from "wouter";
import {
  clearDeferredProgressionNotices,
  releaseDeferredProgressionNotices,
  subscribeProgressionNotices,
  type ProgressionNotice,
} from "@/lib/progressionNotices";
const Icon = ({ kind }: { kind: ProgressionNotice["kind"] }) =>
  kind === "bestiary" ? (
    <BookOpen />
  ) : kind === "spell-rank" ? (
    <Star />
  ) : (
    <Sparkles />
  );
export function ProgressionNoticeQueue({
  releaseDeferred = false,
}: {
  releaseDeferred?: boolean;
}) {
  const [queue, setQueue] = useState<ProgressionNotice[]>([]),
    [active, setActive] = useState<ProgressionNotice>();
  const [, navigate] = useLocation();
  useEffect(
    () =>
      subscribeProgressionNotices(notice =>
        setQueue(items => [...items, notice])
      ),
    []
  );
  useEffect(() => {
    if (releaseDeferred) {
      const deferred = releaseDeferredProgressionNotices();
      if (deferred.length) setQueue(items => [...items, ...deferred]);
    }
  }, [releaseDeferred]);
  useEffect(() => {
    if (!active && queue.length) {
      setActive(queue[0]);
      setQueue(items => items.slice(1));
    }
  }, [active, queue]);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setActive(undefined), 4200);
    return () => window.clearTimeout(timer);
  }, [active]);
  function openNotice(notice: ProgressionNotice) {
    setActive(undefined);
    if (notice.kind === "bestiary") navigate("/monsters");
    else {
      const spellId = notice.id.split(":")[1];
      const parameter = notice.kind === "spell-unlocked" ? "newSpell" : "focusSpell";
      navigate(spellId ? `/spells?${parameter}=${encodeURIComponent(spellId)}` : "/spells");
    }
  }
  function skipAll() {
    setActive(undefined);
    setQueue([]);
    clearDeferredProgressionNotices();
  }
  if (!active) return null;
  return (
    <aside className="progression-notice" role="status" aria-live="polite">
      <div className="progression-notice-icon">
        {active.image ? (
          <img
            src={active.image}
            alt=""
            onError={event => {
              event.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <Icon kind={active.kind} />
        )}
      </div>
      <button type="button" className="progression-notice-copy" onClick={() => openNotice(active)}>
        <small>
          {active.kind === "bestiary"
            ? "BESTIARY MILESTONE"
            : active.kind === "spell-rank"
              ? "SPELL RANK INCREASED"
              : "SPELL UNLOCKED"}
        </small>
        <strong>{active.title}</strong>
        <p>{active.detail}</p>
      </button>
      <div className="progression-notice-actions">
        <button type="button" onClick={() => setActive(undefined)}>Skip</button>
        <button type="button" onClick={skipAll}>Skip all</button>
      </div>
      <i />
    </aside>
  );
}
