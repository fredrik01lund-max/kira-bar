/**
 * Pim husker deg: antall besøk og partier lagres på telefonen din (localStorage), ingen steder ellers.
 */
const KEY = 'kira-pim';
export type Record = { visits: number; wins: number; losses: number };

function read(): Record {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { visits: +r.visits || 0, wins: +r.wins || 0, losses: +r.losses || 0 };
  } catch { return { visits: 0, wins: 0, losses: 0 }; }
}
function write(r: Record) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* privat modus */ } }

const rec = read();
rec.visits++;
write(rec);

export const record = () => rec;
/** Pims nivå mot deg: 1 første gang, ett opp for hver seier, til 4 (som på Kira). */
export const pimLevel = () => Math.min(4, 1 + rec.wins);
export function addGame(youWon: boolean) {
  if (youWon) rec.wins++; else rec.losses++;
  write(rec);
}

/** Det Pim sier når du kommer inn, ut fra hva hun husker. null = første besøk (vanlig hilsen). */
export function greeting(): string | null {
  const { visits, wins, losses } = rec, games = wins + losses;
  if (visits <= 1 && !games) return null;
  if (!games) return 'You come back! This time we play na?';
  if (!wins) return losses === 1 ? 'You again! Me 1, you 0. Rematch ka?' : `You again? Still 0-${losses} na`;
  if (wins > losses) return `Oh no, the champion. ${wins}-${losses} to you. Rematch ka!`;
  if (wins === losses) return `Welcome back! We are ${wins}-${losses}. I break the tie na.`;
  return `You again! Me ${losses}, you ${wins}. Try again ka?`;
}

/** Replikken på resultatkortet. */
export function verdict(youWon: boolean): string {
  const { wins, losses } = rec;
  if (youWon) return wins === 1 ? "Lucky lucky. Show this to me at Kira, I don't believe you na." : `${wins} times?! OK, you come Kira. We play for real ka.`;
  if (losses === 1) return 'So cute you try. Want revenge? Come Kira, real table na.';
  if (losses < 4) return `${losses} times now na. Come Kira, I show you how ka.`;
  return `${losses} times! You like to lose to me ka? See you at Kira`;
}
