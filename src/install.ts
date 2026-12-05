/**
 * «Get the app»: legger Kira på hjemskjermen med eget ikon.
 * Android og Chrome/Edge på PC: nettleserens egen installering. iPhone/iPad: kort forklaring (Safari har ingen knapp for dette).
 */
type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: Prompt | null = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function buttons() { return [...document.querySelectorAll<HTMLElement>('[data-install]')]; }
function show() {
  const can = !standalone() && (!!deferred || ios());
  buttons().forEach(b => (b.hidden = !can));
}

function iosHelp(from: HTMLElement) {
  let tip = document.getElementById('install-tip');
  if (!tip) {
    tip = document.createElement('p');
    tip.id = 'install-tip';
    tip.setAttribute('role', 'status');
    tip.textContent = 'In Safari, tap the Share button, then Add to Home Screen.';
    from.insertAdjacentElement('afterend', tip);
  }
  tip.hidden = false;
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as Prompt; show(); });
addEventListener('appinstalled', () => { deferred = null; show(); });
document.addEventListener('click', async e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-install]');
  if (!b) return;
  if (deferred) { const d = deferred; deferred = null; await d.prompt(); await d.userChoice.catch(() => null); show(); }
  else if (ios()) iosHelp(b);
});
/** Kalles når knappene finnes i siden. */
export const refreshInstall = show;
