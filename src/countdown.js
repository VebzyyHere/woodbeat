// ============================================================
// COUNTDOWN & FESTIVAL-PHASE
//
// Zwei Ziele, je nachdem ob der Termin feststeht:
//   datumBekannt: false → zählt bis zur Verkündung (enthuellungISO)
//   datumBekannt: true  → zählt bis zum ersten Kick (startISO)
// ============================================================

import { FESTIVAL } from './data.js';

/** 'offen' | 'verkuendet' | 'vor' | 'live' | 'nach' */
export function phase(now = Date.now()) {
  if (!FESTIVAL.datumBekannt) {
    return now < +new Date(FESTIVAL.enthuellungISO) ? 'offen' : 'verkuendet';
  }
  const start = +new Date(FESTIVAL.startISO);
  const ende = +new Date(FESTIVAL.endISO);
  if (now < start) return 'vor';
  return now <= ende ? 'live' : 'nach';
}

const zielISO = () => (FESTIVAL.datumBekannt ? FESTIVAL.startISO : FESTIVAL.enthuellungISO);

export function tminus(now = Date.now()) {
  const rest = Math.max(0, +new Date(zielISO()) - now);
  return {
    rest,
    tage: Math.floor(rest / 86_400_000),
    std: Math.floor(rest / 3_600_000) % 24,
    min: Math.floor(rest / 60_000) % 60,
    sek: Math.floor(rest / 1000) % 60,
  };
}

const zwei = (n) => String(n).padStart(2, '0');

const beschriftung = {
  offen: 'bis zur Verkündung',
  vor: 'bis zum ersten Kick',
  verkuendet: 'Termin folgt in der Gruppe',
  live: 'Wir sind mittendrin!',
  nach: 'Bis nächstes Jahr!',
};

export function initCountdown(uhr, beiWechsel) {
  const felder = ['tage', 'std', 'min', 'sek'].map((key) => [key, uhr.querySelector(`#uhr-${key}`)]);
  let stand;
  let timer;

  function tick() {
    const now = Date.now();
    const aktuell = phase(now);
    const zaehlt = aktuell === 'offen' || aktuell === 'vor';
    if (stand !== aktuell) {
      stand = aktuell;
      uhr.toggleAttribute('data-fertig', !zaehlt);
      uhr.querySelector('#uhr-label').textContent = beschriftung[stand];
      beiWechsel(stand);
    }
    if (zaehlt) {
      const t = tminus(now);
      uhr.toggleAttribute('data-dreistellig', t.tage >= 100);
      for (const [key, feld] of felder) {
        const wert = key === 'tage' ? String(t.tage) : zwei(t[key]);
        if (feld.textContent !== wert) feld.textContent = wert;
      }
    }
    // Nur bis zum nächsten sichtbaren Wechsel neu aufwachen.
    if (document.hidden) return;
    if (zaehlt) timer = setTimeout(tick, 1000 - now % 1000);
    else if (stand === 'live') timer = setTimeout(tick, 60_000);
  }

  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (!document.hidden) tick();
  });
  tick();
}
