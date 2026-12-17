import { mottoFormular, mottosLaden } from './mottos.js';
import { FESTIVAL, UMFRAGEN, UMFRAGEN_SHARE } from './data.js';
import {
  aendereWahl, ausstehend, eigeneWahl, fetchResults, flushOutbox,
  liveEnabled, outboxOffen, toPercent, wahlFehler, wahlStart,
} from './live.js';
import { puls } from './register.js';

const AKTUALISIERUNG = 20_000;

let stand = {};          // { [pollId]: { counts, voters } }
let geladen = false;     // lag schon einmal eine Auszählung vor?
let lokal = !liveEnabled();
let anfrage = 0;
const laufend = new Map();
let ticker = 0;
const sichtbare = new Set();

const aktiveUmfragen = () => UMFRAGEN.filter(p => p.id !== 'termin' || !FESTIVAL.datumBekannt);
const motto = UMFRAGEN.find(p => p.id === 'motto');
let mottoFehler = false;
let bereit = false;
let standZeit;
const zuletzt = new Map();
const veraltet = new Set();
let terminGeschlossen = false;

const uhrzeit = () =>
  new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function fussText(poll, hatGewaehlt) {
  const voters = stand[poll.id]?.voters ?? 0;
  if (!bereit) return 'Zum Abstimmen muss der Browser die Auswahl speichern können.';
  const fehler = wahlFehler(poll.id);
  if (fehler === 'geschlossen' && terminGeschlossen) return 'Das Wochenende steht fest. Bitte lade die Seite neu.';
  if (fehler === 'entfernt') return 'Ein Motto wurde entfernt. Bitte prüfe deine Auswahl.';
  if (fehler) return 'Auswahl nicht übernommen. Bitte prüfe deine Häkchen und speichere erneut.';
  if (laufend.has(poll.id)) return 'Deine Auswahl wird gespeichert …';
  if (ausstehend(poll.id)) return 'Auf diesem Gerät vorgemerkt. Wir versuchen es gleich noch einmal.';
  if (!geladen || veraltet.has(poll.id)) return 'Auszählung wird geholt';
  if (lokal && liveEnabled()) return 'Die gemeinsame Auszählung ist gerade nicht erreichbar.';
  if (poll === motto && mottoFehler) return 'Mottos gerade nicht abrufbar. Wir versuchen es gleich noch einmal.';
  if (poll === motto && eigeneWahl().motto?.some(k => !poll.options.some(o => o.key === k))) {
    return 'Ein gewähltes Motto wurde entfernt. Bitte prüfe deine Auswahl.';
  }
  if (poll === motto && !poll.options.length) return 'Noch kein Motto im Rennen. Hast du eine Idee?';
  if (!hatGewaehlt) {
    if (!voters) return 'Noch keine Stimme. Du machst den Anfang';
    return `Noch nicht abgestimmt · ${voters} ${voters === 1 ? 'hat' : 'haben'} schon`;
  }
  if (lokal) return 'Gezählt wird bisher nur auf diesem Gerät — die gemeinsame Auszählung kommt, sobald die Datenbank steht';
  return `${voters} ${voters === 1 ? 'Person hat' : 'Personen haben'} abgestimmt · Stand ${standZeit}`;
}

function zeichne() {
  const wahl = eigeneWahl();
  const teilen = document.getElementById('abstimmen-teilen');
  teilen.disabled = !geladen || lokal || outboxOffen() || laufend.size > 0 || veraltet.size > 0;
  teilen.hidden = lokal || !geladen || mottoFehler || !aktiveUmfragen().some(p => stand[p.id]?.voters);

  for (const poll of aktiveUmfragen()) {
    const feld = document.querySelector(`[data-poll="${poll.id}"]`);
    if (!feld) continue;

    const fehler = wahlFehler(poll.id);
    const offen = ausstehend(poll.id);
    feld.disabled = !bereit || (poll.id === 'termin' && terminGeschlossen);
    const meine = (wahl[poll.id] ?? []).filter(key => poll.options.some(o => o.key === key));
    const hatGewaehlt = meine.length > 0;
    const topf = stand[poll.id];
    const voters = topf?.voters ?? 0;
    // Zahlen erst zeigen, wenn abgestimmt UND eine Auszählung vorliegt.
    // Sonst stünde nach dem Neuladen kurz "0 %" statt "– –".
    const zeigeZahlen = hatGewaehlt && geladen && !lokal && !offen &&
      !laufend.has(poll.id) && !veraltet.has(poll.id) && !fehler && !(poll === motto && mottoFehler) && voters > 0;
    feld.toggleAttribute('data-verdeckt', !zeigeZahlen);

    for (const option of poll.options) {
      const zeile = feld.querySelector(`[data-key="${option.key}"]`);
      if (!zeile) continue;
      const istMeine = meine.includes(option.key);
      zeile.toggleAttribute('data-mine', istMeine);
      zeile.querySelector('input').checked = istMeine;
      zeile.toggleAttribute('data-geaendert', zuletzt.get(poll.id) === option.key);
      zeile.querySelector('.opt__mein').textContent = fehler ? 'Nicht übernommen'
        : offen ? (laufend.has(poll.id) ? 'Wird gespeichert …' : 'Noch nicht bestätigt')
        : !liveEnabled() ? 'Nur lokal'
        : istMeine ? 'Gespeichert' : 'Abwahl gespeichert';

      const anzahl = topf?.counts?.[option.key] ?? 0;
      const prozent = toPercent(anzahl, voters);
      zeile.style.setProperty('--anteil', zeigeZahlen ? String(prozent / 100) : '0');
      zeile.querySelector('.opt__zahl').textContent = zeigeZahlen ? `${prozent} %` : '';
    }

    const nochmal = feld.querySelector('.umfrage__nochmal');
    nochmal.hidden = feld.disabled || laufend.has(poll.id) ||
      !(offen || (fehler && fehler !== 'entfernt') || (poll === motto && mottoFehler));
    nochmal.textContent = offen || fehler ? 'Erneut speichern' : 'Mottos neu laden';
    const fuss = feld.querySelector('.umfrage__fuss');
    const meldung = fussText(poll, hatGewaehlt);
    if (fuss.textContent !== meldung) fuss.textContent = meldung;
  }
}

function baueUmfrage(poll, wurzel) {
  const feld = document.createElement('fieldset');
  feld.className = 'umfrage auf';
  feld.dataset.poll = poll.id;

  const frage = document.createElement('legend');
  frage.className = 'umfrage__frage';
  frage.textContent = poll.frage;
  if (poll.multi) {
    const modus = document.createElement('span');
    modus.className = 'umfrage__modus mono';
    modus.textContent = 'Mehrfachauswahl';
    frage.append(' ', modus);
  }

  const liste = document.createElement('div');
  liste.className = 'umfrage__liste';

  const fuss = document.createElement('p');
  fuss.className = 'umfrage__fuss mono';
  fuss.setAttribute('aria-live', 'polite');

  const nochmal = document.createElement('button');
  nochmal.type = 'button';
  nochmal.className = 'knopf knopf--rand umfrage__nochmal';
  nochmal.hidden = true;
  nochmal.onclick = () => {
    if (ausstehend(poll.id) || wahlFehler(poll.id)) stimmeAb(poll);
    else hole();
  };
  feld.append(frage, liste, fuss, nochmal);
  optionen(poll, liste);
  if (poll === motto) feld.append(mottoFormular(hole));
  wurzel.append(feld);
}

function optionen(poll, liste) {
  liste.replaceChildren();
  for (const option of poll.options) {
    const zeile = document.createElement('label');
    zeile.className = 'opt';
    zeile.dataset.key = option.key;

    const feldchen = document.createElement('input');
    feldchen.type = poll.multi ? 'checkbox' : 'radio';
    feldchen.name = `poll-${poll.id}`;
    feldchen.value = option.key;
    feldchen.className = 'opt__input';
    feldchen.addEventListener('change', () => stimmeAb(poll, option.key, feldchen.checked));

    const fuellung = document.createElement('span');
    fuellung.className = 'opt__fuell';
    fuellung.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.className = 'opt__label';
    text.append(option.label);

    const zahl = document.createElement('span');
    zahl.className = 'opt__zahl mono';

    const mein = document.createElement('span');
    mein.className = 'opt__mein mono';
    mein.textContent = 'Deine Stimme';

    zeile.append(feldchen, fuellung, text, zahl, mein);
    liste.append(zeile);
  }
}

async function stimmeAb(poll, key, checked) {
  puls();
  if (navigator.userActivation?.isActive) navigator.vibrate?.(12);
  const vorgang = {};
  laufend.set(poll.id, vorgang);
  veraltet.add(poll.id);
  if (key) zuletzt.set(poll.id, key);
  ++anfrage;
  try {
    const { versand } = await aendereWahl(poll, key, checked, zeichne);
    await versand;
  } catch {
    speicherFehler();
  }
  if (laufend.get(poll.id) !== vorgang) return;
  laufend.delete(poll.id);
  if (poll.id === 'termin' && wahlFehler(poll.id) === 'geschlossen') terminGeschlossen = true;
  zeichne();
  await hole();
}

function speicherFehler() {
  bereit = false;
  const hinweis = document.getElementById('wahl-hinweis');
  hinweis.hidden = false;
  hinweis.textContent = 'Dieser Browser kann deine Stimme nicht dauerhaft zuordnen. Erlaube Websitedaten und lade die Seite neu, um Doppelstimmen zu vermeiden.';
  zeichne();
}

async function hole() {
  const nr = ++anfrage;
  const fertig = [...veraltet].filter(id => !laufend.has(id) && !ausstehend(id));
  const [frisch, ideen] = await Promise.all([
    fetchResults(), mottosLaden().catch(() => null),
  ]);
  if (nr !== anfrage) return;
  for (const id of fertig) veraltet.delete(id);
  lokal = Boolean(frisch._lokal) || !liveEnabled();
  mottoFehler = !ideen;
  if (ideen && JSON.stringify(ideen) !== JSON.stringify(motto.options)) {
    motto.options = ideen;
    optionen(motto, document.querySelector('[data-poll="motto"] .umfrage__liste'));
  }
  stand = frisch;
  standZeit = uhrzeit();
  geladen = true;
  zeichne();
}

async function aktualisiere() {
  if (bereit && outboxOffen()) {
    for (const p of aktiveUmfragen()) if (ausstehend(p.id)) veraltet.add(p.id);
    await flushOutbox();
    zeichne();
    takt();
  }
  await hole();
}

function takt() {
  clearInterval(ticker);
  if ((!sichtbare.size && !outboxOffen()) || document.hidden || !liveEnabled()) return;
  ticker = setInterval(aktualisiere, AKTUALISIERUNG);
}

export async function initPolls({ umfragen, modus }) {
  if (!umfragen) return;
  for (const poll of aktiveUmfragen()) baueUmfrage(poll, umfragen);
  zeichne();

  if (modus) {
    modus.textContent = liveEnabled()
      ? 'Kreuze alles an, was für dich passt. Jedes Häkchen wird automatisch gespeichert. Zum Ändern im selben Browser erneut tippen. Das ist noch keine Zusage.'
      : 'Die gemeinsame Auszählung ist noch nicht angeschlossen — deine Auswahl bleibt vorerst auf diesem Gerät.';
  }

  bereit = !liveEnabled() || await wahlStart().catch(() => false);
  if (!bereit) speicherFehler();
  else zeichne();

  addEventListener('storage', e => {
    if (e.key === null || e.key === 'woodbeat-voter') {
      if (!e.newValue || e.oldValue) speicherFehler();
    } else if (e.key.startsWith('woodbeat-wahl-')) {
      const id = e.key.slice('woodbeat-wahl-'.length);
      if (!UMFRAGEN.some(p => p.id === id)) return;
      zuletzt.delete(id);
      veraltet.add(id);
      ++anfrage;
      zeichne();
      if (!ausstehend(id)) hole();
    }
  });

  // Einmal sofort holen (auch mit Server — eine kleine Anfrage), damit
  // nie dauerhaft "wird geholt" stehen bleibt. Das 20-s-Nachladen
  // läuft weiterhin nur, solange eine Abstimmung im Bild ist.
  aktualisiere();

  const beobachter = new IntersectionObserver((eintraege) => {
    let neuSichtbar = false;
    for (const e of eintraege) {
      if (e.isIntersecting) {
        if (!sichtbare.size) neuSichtbar = true;
        sichtbare.add(e.target);
      } else sichtbare.delete(e.target);
    }
    if (neuSichtbar && geladen) aktualisiere();
    takt();
  }, { threshold: 0 });
  beobachter.observe(umfragen);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (sichtbare.size || outboxOffen())) aktualisiere();
    takt();
  });

  addEventListener('online', aktualisiere);
}

/** Text für den Teilen-Button: die Auszählung, nicht die eigene Stimme. */
export function auszaehlungAlsText() {
  const zeilen = [UMFRAGEN_SHARE];
  for (const poll of aktiveUmfragen()) {
    const topf = stand[poll.id];
    if (!topf?.voters) continue;
    const sortiert = poll.options
      .map((o) => ({ ...o, n: topf.counts?.[o.key] ?? 0 }))
      .sort((a, b) => b.n - a.n)
      .filter((o) => o.n > 0)
      .slice(0, 3)
      .map((o) => `${o.label} ${toPercent(o.n, topf.voters)}%`);
    if (sortiert.length) zeilen.push(`${poll.frage}\n  ${sortiert.join(' · ')}`);
  }
  if (zeilen.length === 1) zeilen.push('Noch keine Stimmen. Mach den Anfang.');
  return zeilen.join('\n\n');
}
