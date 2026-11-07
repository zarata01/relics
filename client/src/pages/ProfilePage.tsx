// Ashen Reliquary style note: this page is a split character ledger—an archival left rail and a deliberate name-binding plate, not a centered form.

import { FormEvent, useEffect, useState } from "react";
import { ArrowUpRight, ChevronRight, CirclePlus, LockKeyhole, Sparkles, Trash2, X } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  Character,
  getActiveCharacterId,
  getCharacters,
  makeCharacter,
  saveCharacters,
  setActiveCharacterId,
} from "@/lib/gameStorage";

function formatDate(dateString: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(dateString),
  );
}

export default function ProfilePage() {
  const [, navigate] = useLocation();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [name, setName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Character | null>(null);

  useEffect(() => {
    setCharacters(getCharacters());
  }, []);

  function enterCharacter(character: Character) {
    const updated = characters.map((item) =>
      item.id === character.id ? { ...item, lastPlayedAt: new Date().toISOString() } : item,
    );
    saveCharacters(updated);
    setActiveCharacterId(character.id);
    navigate("/main");
  }

  function requestDelete(character: Character) {
    setPendingDelete(character);
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    const nextCharacters = characters.filter((character) => character.id !== pendingDelete.id);
    saveCharacters(nextCharacters);
    setCharacters(nextCharacters);
    if (getActiveCharacterId() === pendingDelete.id) setActiveCharacterId(null);
    toast.success(`${pendingDelete.name} was released from the archive.`);
    setPendingDelete(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      toast.error("A character needs a name before it can be bound.");
      return;
    }
    if (characters.some((character) => character.name.toLowerCase() === cleanName.toLowerCase())) {
      toast.error("That name is already held in the archive.");
      return;
    }

    const character = makeCharacter(cleanName);
    const nextCharacters = [...characters, character];
    saveCharacters(nextCharacters);
    setCharacters(nextCharacters);
    setActiveCharacterId(character.id);
    toast.success(`${character.name} has been bound to a new save.`);
    navigate("/main");
  }

  return (
    <main className="profile-shell">
      <header className="profile-header">
        <div className="brand-lockup">
          <img className="brand-sigil" src="/images/backgrounds/relic_symbole.png" alt="" />
          <div>
            <p className="eyebrow">Local save system / 01</p>
            <p className="brand-wordmark">RELICS</p>
          </div>
        </div>
        <div className="header-status">
          <span className="status-dot" />
          <span>Archive online</span>
          <span className="header-divider" />
          <span>{characters.length.toString().padStart(2, "0")} saved</span>
        </div>
      </header>

      <div className="profile-layout">
        <aside className="character-archive" aria-label="Existing characters">
          <div className="archive-heading">
            <div>
              <p className="eyebrow">The archive</p>
              <h1>Choose what survives.</h1>
            </div>
            <span className="archive-count">{characters.length.toString().padStart(2, "0")}</span>
          </div>
          <div className="etched-line" />

          {characters.length === 0 ? (
            <div className="archive-empty">
              <div className="empty-sigil"><LockKeyhole size={19} strokeWidth={1.5} /></div>
              <p className="empty-title">No bound characters</p>
              <p className="empty-copy">Your first record will appear here once a name has been given form.</p>
            </div>
          ) : (
            <div className="character-list">
              {characters.map((character) => (
                <div key={character.id} className="character-row">
                  <button className="character-open" onClick={() => enterCharacter(character)}>
                    <img src={character.portrait} alt="" className="character-thumb" />
                    <span className="character-row-copy">
                      <span className="character-row-name">{character.name}</span>
                      <span className="character-row-meta">Soul {character.soulLevel} / Body {character.bodyLevel}</span>
                      <span className="character-row-date">Last entered {formatDate(character.lastPlayedAt)}</span>
                    </span>
                    <ChevronRight size={17} className="row-arrow" aria-hidden="true" />
                  </button>
                  <button className="delete-character" onClick={() => requestDelete(character)} aria-label={`Delete ${character.name}`}>
                    <Trash2 size={15} strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="archive-footnote">
            <span className="footnote-mark">✦</span>
            <p>Every character keeps a separate ledger. Nothing is shared between saves.</p>
          </div>
        </aside>

        <section className="creation-plate" aria-labelledby="create-heading">
          <div className="plate-index">ENTRY / 001 <span /> NEW RECORD</div>
          <img className="creation-sigil" src="/images/backgrounds/relic_symbole.png" alt="" />
          <div className="creation-intro">
            <p className="eyebrow">The first inscription</p>
            <h2 id="create-heading">Give the silence<br /><em>a name.</em></h2>
            <p className="creation-copy">Bind a new character to this device. Their levels, fragments, and future relics will remain in this record.</p>
          </div>

          <form className="character-form" onSubmit={handleSubmit}>
            <label htmlFor="character-name" className="field-label">Character name <span>required</span></label>
            <div className="name-field-wrap">
              <input
                id="character-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter a name"
                maxLength={24}
                autoComplete="off"
              />
              <span className="field-count">{name.length.toString().padStart(2, "0")} / 24</span>
            </div>

            <div className="character-rule-note">
              <span className="character-rule-icon"><Sparkles size={15} strokeWidth={1.5} /></span>
              <span><strong>One name. One ledger.</strong> Every new character begins at Soul 1 and Body 1. Progression can be shaped in the game chamber.</span>
            </div>

            <button className="bind-button" type="submit">
              <CirclePlus size={19} strokeWidth={1.7} />
              <span>Bind this character</span>
              <ArrowUpRight size={17} strokeWidth={1.7} />
            </button>
          </form>

          <div className="plate-footer">
            <Sparkles size={16} strokeWidth={1.4} />
            <span>All progress is stored locally in this browser.</span>
          </div>
        </section>
      </div>

      {pendingDelete && (
        <div className="confirm-scrim" role="presentation">
          <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-heading" aria-describedby="delete-copy">
            <button className="confirm-close" onClick={() => setPendingDelete(null)} aria-label="Cancel deletion"><X size={17} /></button>
            <span className="confirm-kicker"><Trash2 size={14} /> RELEASE RECORD</span>
            <h2 id="delete-heading">Delete {pendingDelete.name}?</h2>
            <p id="delete-copy">This will permanently remove this character and all of its local progression from this browser.</p>
            <div className="confirm-actions">
              <button className="confirm-cancel" onClick={() => setPendingDelete(null)}>Keep record</button>
              <button className="confirm-delete" onClick={confirmDelete}>Delete character</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
