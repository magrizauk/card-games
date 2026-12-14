import { useRef, useState } from 'react';
import { useDeck } from '../cards/DeckContext';
import { faceUrl, hasBacks, hasFaces } from '../cards/deckPack';
import type { CardFace } from '../cards/types';
import { TopBar } from './TopBar';
import screen from './Screen.module.css';
import styles from './DecksScreen.module.css';

const SAMPLE: CardFace[] = [
  { rank: 'A', suit: 'S' }, { rank: '10', suit: 'H' }, { rank: 'J', suit: 'C' }, { rank: 'Q', suit: 'D' }, { rank: 'K', suit: 'S' },
];

export function DecksScreen({ onExit }: { onExit(): void }) {
  const deck = useDeck();
  const zip = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null);

  const report = async (p: Promise<{ ok: true; pack: { manifest: { name: string } } } | { ok: false; problems: string[] }>) => {
    const r = await p;
    setMsg(r.ok ? { ok: true, lines: [`Imported "${r.pack.manifest.name}".`] } : { ok: false, lines: r.problems });
  };

  const facePacks = deck.packs.filter((p) => hasFaces(p.manifest));
  const backPacks = deck.packs.filter((p) => hasBacks(p.manifest));

  return (
    <div className={screen.screen}>
      <TopBar title="Card decks" onBack={onExit}>
        <button className={screen.button} onClick={() => zip.current?.click()}>Import .zip</button>
        <button className={screen.button} onClick={() => folder.current?.click()}>Import folder</button>
        <input ref={zip} type="file" accept=".zip" hidden onChange={(e) => e.target.files?.[0] && void report(deck.importZip(e.target.files[0])).finally(() => (e.target.value = ''))} />
        <input
          ref={folder}
          type="file"
          hidden
          {...({ webkitdirectory: '' } as object)}
          onChange={(e) => e.target.files?.length && void report(deck.importFolder(e.target.files)).finally(() => (e.target.value = ''))}
        />
      </TopBar>
      <div className={styles.body}>
        {msg && (
          <div className={msg.ok ? styles.ok : styles.err}>
            {msg.lines.slice(0, 8).map((l, i) => <div key={i}>{l}</div>)}
            {msg.lines.length > 8 && <div>…and {msg.lines.length - 8} more problems.</div>}
          </div>
        )}

        <details className={styles.help} open={!deck.packs.some((p) => !p.builtIn)}>
          <summary>How do I make my own deck?</summary>
          <p>
            You can use your own pictures for the card fronts, the backs, or both. Each card is its own picture, saved as an{' '}
            <strong>SVG</strong> file (a drawing that stays sharp at any size; Inkscape, Illustrator and Affinity Designer can all save one).
          </p>
          <ol>
            <li>
              <strong>Put the pictures in one folder.</strong> The folder's name becomes the deck's name.
            </li>
            <li>
              <strong>Name each front after its card:</strong> the rank, then the first letter of the suit.
              <table className={styles.codes}>
                <tbody>
                  <tr><th>Rank</th><td>A 2 3 4 5 6 7 8 9 10 J Q K</td></tr>
                  <tr><th>Suit</th><td>S spades · H hearts · D diamonds · C clubs</td></tr>
                  <tr><th>Examples</th><td><code>AS.svg</code> ace of spades · <code>10H.svg</code> ten of hearts · <code>QD.svg</code> queen of diamonds</td></tr>
                </tbody>
              </table>
              A full set of fronts is all 52 cards.
            </li>
            <li>
              <strong>Start each back's name with "back":</strong> <code>back.svg</code>, or <code>back-blue.svg</code> and <code>back-red.svg</code> for
              several. The rest of the name is shown under the back.
            </li>
            <li>
              <strong>Click Import folder</strong> at the top and pick the folder. You can also zip the folder and use Import .zip, which is handy
              for sharing a deck.
            </li>
          </ol>
          <p>
            Draw every card the same size, right to the edges: the app rounds the corners and adds the shadow. Importing a folder with the same name
            again replaces the old deck. If something is wrong, the app tells you which files to fix.
          </p>
        </details>

        <h2>Card fronts</h2>
        <div className={styles.list}>
          {facePacks.map((p) => (
            <label key={p.manifest.id} className={`${styles.option} ${deck.choice.faces === p.manifest.id ? styles.selected : ''}`}>
              <input type="radio" name="faces" checked={deck.choice.faces === p.manifest.id} onChange={() => deck.setChoice({ faces: p.manifest.id })} />
              <div className={styles.fan}>
                {SAMPLE.map((c, i) => <img key={i} src={faceUrl(p, c)} alt="" />)}
              </div>
              <Meta pack={p.manifest} builtIn={p.builtIn} onRemove={() => void deck.remove(p.manifest.id)} />
            </label>
          ))}
        </div>

        <h2>Card backs</h2>
        <div className={styles.backs}>
          {backPacks.flatMap((p) =>
            p.manifest.backs!.map((b) => {
              const on = deck.choice.backDeck === p.manifest.id && deck.choice.back === b.id;
              return (
                <button key={`${p.manifest.id}/${b.id}`} className={`${styles.back} ${on ? styles.selected : ''}`} onClick={() => deck.setChoice({ backDeck: p.manifest.id, back: b.id })}>
                  <img src={p.url(b.file)} alt="" />
                  <span>{b.name}</span>
                  <small>{p.manifest.name}</small>
                </button>
              );
            }),
          )}
        </div>

      </div>
    </div>
  );
}

function Meta({ pack, builtIn, onRemove }: { pack: { name: string; author?: string; licence?: string }; builtIn: boolean; onRemove(): void }) {
  return (
    <div className={styles.meta}>
      <strong>{pack.name}</strong>
      <small>{[pack.author, pack.licence].filter(Boolean).join(' · ')}</small>
      {!builtIn && (
        <button className={screen.button} onClick={(e) => { e.preventDefault(); onRemove(); }}>
          Remove
        </button>
      )}
    </div>
  );
}
