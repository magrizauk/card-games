import type { ReactNode } from 'react';
import screen from './Screen.module.css';
import styles from './HowToPlay.module.css';

export type HelpGame = 'freecell' | 'spider' | 'klondike' | 'hearts' | 'whist';

const CONTROLS = (
  <ul>
    <li><b>Move cards</b> by dragging them, or click a card and then click where it should go. Click empty table to cancel.</li>
    <li><b>Double-click</b> a card to send it to the best place (in FreeCell, to a free cell). You can change this in Options.</li>
    <li><b>Hold the right mouse button</b> on a card to see it in full. In FreeCell and Solitaire, right-clicking the last card of a pile plays it like a double-click.</li>
    <li><b>Restart</b> replays the same deal from the start. <b>Ctrl+Z</b> undo · <b>H</b> hint · <b>F2</b> new game · <b>F1</b> this help · <b>Esc</b> back to the games.</li>
    <li>Click while cards are moving to skip the animation.</li>
  </ul>
);

const HELP: Record<HelpGame, { title: string; body: ReactNode }> = {
  freecell: {
    title: 'FreeCell',
    body: (
      <>
        <h3>Goal</h3>
        <p>Move all 52 cards to the four foundations at the top right, building each suit up from Ace to King.</p>
        <h3>Rules</h3>
        <ul>
          <li>All cards are dealt face up into eight columns.</li>
          <li>In the columns, build <b>down in alternating colours</b>: a red 6 on a black 7, and so on.</li>
          <li>The four <b>free cells</b> at the top left each hold one card while you work.</li>
          <li>Any card can go into an empty column.</li>
          <li>You can move a run of cards at once if there are enough free cells and empty columns to do it one card at a time. A longer run can still go if another column can hold part of it on the way; the game does those steps for you.</li>
          <li>Cards that are safe to send home go there by themselves.</li>
        </ul>
        <h3>Tips</h3>
        <ul>
          <li>Free cells and empty columns are precious: try not to fill them.</li>
          <li>Free the Aces and Twos early.</li>
          <li>Nearly every deal can be won. <b>Game #</b> lets you replay a deal by number (1 to 32000 match the classic Windows deals).</li>
        </ul>
      </>
    ),
  },
  spider: {
    title: 'Spider',
    body: (
      <>
        <h3>Goal</h3>
        <p>Build eight complete runs from King down to Ace in the same suit. Each complete run is cleared off the table.</p>
        <h3>Rules</h3>
        <ul>
          <li>Two decks are dealt into ten columns, with the top card of each face up. The rest wait in the stock (top right).</li>
          <li>Put a card on any card <b>one higher</b>, whatever its suit.</li>
          <li>Only runs of the <b>same suit</b> can be moved together.</li>
          <li>A face-down card turns over when the cards on it are moved away.</li>
          <li>Any card or same-suit run can go into an empty column.</li>
          <li>Click the stock to deal one more card onto every column. You can't deal while a column is empty.</li>
        </ul>
        <h3>Tips</h3>
        <ul>
          <li>Start with 1 suit to learn. 4 suits is very hard.</li>
          <li>Build in the same suit whenever you can, so runs can move.</li>
          <li>Empty a column before dealing; an empty column is your most useful space.</li>
        </ul>
      </>
    ),
  },
  klondike: {
    title: 'Solitaire',
    body: (
      <>
        <h3>Goal</h3>
        <p>Move all 52 cards to the four foundations, building each suit up from Ace to King.</p>
        <h3>Rules</h3>
        <ul>
          <li>Seven columns are dealt, with the top card of each face up.</li>
          <li>In the columns, build <b>down in alternating colours</b>. Runs move together.</li>
          <li>Only a King (or a run starting with one) can go into an empty column.</li>
          <li>A face-down card turns over when the cards on it are moved away.</li>
          <li>Click the stock (top left) to turn over one card (Draw 1) or three (Draw 3). When it runs out, click it again to turn the pile back over.</li>
        </ul>
        <h3>Tips</h3>
        <ul>
          <li>Turning over face-down cards matters more than anything else.</li>
          <li>Don't empty a column unless you have a King to put there.</li>
          <li>Don't rush cards to the foundations if you still need them to build on.</li>
        </ul>
      </>
    ),
  },
  hearts: {
    title: 'Hearts',
    body: (
      <>
        <h3>Goal</h3>
        <p>
          Have the <b>lowest score</b> when the game ends. Each heart you take costs 1 point and the <b>Queen of Spades costs 13</b>. The game ends when
          anyone reaches 100.
        </p>
        <h3>A hand</h3>
        <ul>
          <li>Each player gets 13 cards. You play against Ada (left), Ben (opposite) and Cleo (right).</li>
          <li><b>Passing:</b> pick three cards to pass: left, then right, then across, then no passing, and round again.</li>
          <li>The player with the <b>2♣</b> leads it to the first trick.</li>
          <li>Everyone plays one card in turn. You must <b>follow suit</b> if you can; if not, play anything.</li>
          <li>The highest card of the suit that was led wins the trick and leads next.</li>
          <li>No hearts or Q♠ on the first trick, unless you have nothing else.</li>
          <li>Hearts can't be led until one has been played on another suit (unless you only have hearts).</li>
        </ul>
        <h3>Shooting the moon</h3>
        <p>Take <b>all</b> the hearts <b>and</b> the Q♠ in one hand and you score 0, while everyone else scores 26. Miss even one and it backfires.</p>
        <h3>Tips</h3>
        <ul>
          <li>Pass the Q♠, A♠ and K♠ unless you have plenty of low spades to protect them, and high hearts.</li>
          <li>When every trick left is certainly yours, right-click the table (or press <b>Play them out</b>) to finish the hand quickly.</li>
          <li>Try to run out of a suit: then you can dump hearts and the Q♠ when it's led.</li>
          <li>Play just under the winning card to avoid taking tricks with points.</li>
        </ul>
        <h3>Controls</h3>
        <ul>
          <li>Click a card to play it. Cards you can't play are dimmed.</li>
          <li><b>Scores</b> shows every hand so far. <b>F2</b> new game · <b>F1</b> this help · <b>Esc</b> back to the games.</li>
        </ul>
      </>
    ),
  },
  whist: {
    title: 'Nomination Whist',
    body: (
      <>
        <h3>Goal</h3>
        <p>
          Before each hand, say how many tricks you will take. Take <b>exactly</b> that many to score. The highest score after the last hand wins.
        </p>
        <h3>The hands</h3>
        <ul>
          <li>The first hand has 1 card each, the next 2, and so on up to 7, then back down to 1.</li>
          <li>Before each deal the pack is <b>cut for trumps</b>: the suit of the cut card is trumps for that hand.</li>
          <li>In <b>Knock-knock</b> there are three 7-card hands at the top: a normal one, one with <b>no trumps</b>, and a <b>blind</b> one where everyone bids before the cards are dealt.</li>
          <li>The deal moves one seat to the left each hand. The player to the dealer's left bids first and leads the first trick.</li>
        </ul>
        <h3>Bidding</h3>
        <ul>
          <li><b>Knock-knock:</b> everyone bids at once. Knock three times on the table, then show your bid on your fingers. Nobody knows anyone else's bid until then.</li>
          <li><b>Misère:</b> bids go round the table in turn, so you know what everyone before you has bid. Bidding nothing is <b>misère</b>.</li>
          <li>If the bids add up to more than the tricks there are, everyone is fighting for tricks. If they add up to less, there are tricks to spare.</li>
        </ul>
        <h3>Playing</h3>
        <ul>
          <li>You must <b>follow suit</b> if you can; if not, play anything, including a trump.</li>
          <li>The highest trump wins the trick; with no trump in it, the highest card of the suit led wins. Aces are high.</li>
          <li>The winner of each trick leads the next.</li>
        </ul>
        <h3>Scoring (as set in New game)</h3>
        <ul>
          <li>Make your bid exactly: <b>5 points a trick</b> you bid.</li>
          <li>Make a misère (bid nothing, take nothing): <b>5 points</b> in hands of up to 4 cards, <b>10</b> in bigger hands.</li>
          <li>Miss your bid: <b>lose 5 points</b> for every trick over or under, and score nothing for the tricks you took.</li>
        </ul>
        <h3>Tips</h3>
        <ul>
          <li>With seven players, most people take no tricks in the small hands: misère is often the safe bid, so it scores little. In the big hands a bid of one or two pays better.</li>
          <li>Once you have your tricks, play under the winning card to keep out of trouble.</li>
          <li>Watch the bids: if there are tricks to spare, someone will be stuck with them.</li>
        </ul>
        <h3>Controls</h3>
        <ul>
          <li>Pick your bid from the buttons above your hand, then click a card to play it.</li>
          <li><b>Scores</b> shows every hand so far. <b>F2</b> new game · <b>F1</b> this help · <b>Esc</b> back to the games.</li>
        </ul>
      </>
    ),
  },
};

export function HowToPlay({ game, onClose }: { game: HelpGame; onClose(): void }) {
  const h = HELP[game];
  return (
    <div className={screen.overlay} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${screen.dialog} ${styles.help}`} role="dialog" aria-label={`How to play ${h.title}`}>
        <h2>How to play {h.title}</h2>
        <div className={styles.body}>
          {h.body}
          {game !== 'hearts' && game !== 'whist' && (
            <>
              <h3>Controls</h3>
              {CONTROLS}
            </>
          )}
        </div>
        <div className={screen.row}>
          <button className={`${screen.button} ${screen.primary}`} onClick={onClose} autoFocus>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
