// Die Wellen neben dem Datum reagieren auf den Beat und auf Stimmen.
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let timer = 0;

/**
 * Ein Schlag.
 * @param {number} px  Stärke; 9 = Stimmabgabe, 6 = Taktschlag des Tons
 * @param {number} ms  Wie lange
 */
export function puls(px = 9, ms = 140) {
  if (reducedMotion) return;
  const wurzel = document.documentElement;
  wurzel.style.setProperty('--kick', String(Math.min(1, px / 9)));
  clearTimeout(timer);
  timer = setTimeout(() => wurzel.style.setProperty('--kick', '0'), ms);
}

/**
 * Zustandswechsel überblenden, wenn der Browser es kann.
 *
 * Die drei Promises MÜSSEN behandelt werden: bricht der Übergang ab
 * — weil jemand weiterklickt, den Tab wechselt oder die Seite
 * verlässt — lehnen sie ab, und eine unbehandelte Ablehnung landet
 * als Fehler in der Konsole. Ein abgebrochener Übergang ist aber
 * kein Fehler, sondern der Normalfall.
 */
export function uebergang(male) {
  if (reducedMotion || !document.startViewTransition) {
    male();
    return;
  }
  const wechsel = document.startViewTransition(male);
  wechsel.ready.catch(() => {});
  wechsel.finished.catch(() => {});
  wechsel.updateCallbackDone.catch(() => {});
}
