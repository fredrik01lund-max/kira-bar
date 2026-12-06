// Klokka på Samui og åpningstiden. Egen fil uten three.js, så den vanlige nettsiden slipper å laste 3D-biblioteket.
/** Klokka på Koh Samui som desimaltall (15.5 = 15:30). ?time=23 overstyrer, for testing. */
export function samuiHour(): number {
  const o = new URLSearchParams(location.search).get('time');
  if (o !== null && o !== '' && !isNaN(+o)) return +o;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const h = +parts.find(p => p.type === 'hour')!.value % 24;
  const m = +parts.find(p => p.type === 'minute')!.value;
  return h + m / 60;
}

/** Åpent 14:00–02:00 hver dag (går over midnatt). */
export const isOpen = (h: number) => h >= 14 || h < 2;
