// ============================================================
// Die Sektionen der Seite.
//
// Je eine reine render*(…)-Funktion, kein gemeinsamer Zustand.
// Inhalte kommen ausschließlich aus data.js.
//
// Für freie Slots und fehlende Fotos gibt es eine Einladung zum Mitmachen.
// ============================================================

import {
  ANFAHRT, BAR, FAQ, FESTIVAL, KODEX, LINEUP, LINEUP_HINWEIS,
  RUECKBLICK, SOUND, SPOTIFY, TICKETS, TICKETS_HINWEIS, TIMETABLE, WUENSCHE,
} from './data.js';
import { phase } from './countdown.js';
import { uebergang } from './register.js';

const el = (tag, klasse, text) => {
  const k = document.createElement(tag);
  if (klasse) k.className = klasse;
  if (text != null) k.textContent = text;
  return k;
};

/** Leerzustand: gestrichelte Fläche mit Hinweis. */
const leer = (text) => el('p', 'leer mono', text);

// ---------- DER SOUND ----------

export function renderSound(bpm, satz, liste) {
  bpm.textContent = SOUND.bpm;
  satz.textContent = SOUND.satz;
  SOUND.genres.forEach((genre) => {
    const zeile = el('li', 'genre auf' + (genre.selten ? ' genre--selten' : ''));
    zeile.append(el('span', 'genre__name disp', genre.name));
    if (genre.selten) zeile.append(el('span', 'genre__marke mono', 'ab und zu'));
    liste.append(zeile);
  });
}

// ---------- LINE-UP ----------

export function renderLineup(liste, hinweis) {
  // Die Slots stehen immer — auch ohne Namen. "Freitag 20:00 Opening"
  // sagt mehr als ein Sammelstempel, und die Lücke macht neugierig.
  for (const [i, act] of LINEUP.entries()) {
    const zeile = el('li', 'slot auf');
    zeile.append(el('span', 'slot__tag mono', act.tag));
    zeile.append(el('span', 'slot__zeit mono', `${act.zeit} Uhr`));
    const name = act.name.trim();
    const kopf = el('span', 'slot__name disp', name || act.rolle);
    zeile.append(kopf);
    if (name) {
      const profil = el('details','slot__profil');
      profil.append(el('summary','slot__info mono', [act.rolle, act.genre].filter(Boolean).join(' · ')));
      if (act.bio) profil.append(el('p',null,act.bio));
      if (act.track) profil.append(el('p',null,'Lieblingstrack · ' + act.track));
      zeile.append(act.bio || act.track ? profil : el('span','slot__info mono',profil.firstElementChild.textContent));
    } else {
      const anfrage = el('button', 'slot__frei', 'Slot anfragen');
      anfrage.type = 'button';
      anfrage.dataset.slot = i;
      anfrage.setAttribute('aria-label', `Slot anfragen – ${act.rolle}, ${act.tag} ${act.zeit} Uhr`);
      zeile.append(anfrage);
    }
    liste.append(zeile);
  }
  hinweis.textContent = LINEUP.some(act => !act.name.trim()) ? LINEUP_HINWEIS : 'Das Line-up steht.';
}

// ---------- LAUFPLAN ----------

/**
 * Der JETZT-Marker läuft nur während des Festivals. Slots nach
 * Mitternacht (z. B. 01:00 Afterhour) werden bewusst dem Vorabend
 * zugeschlagen, so wie es auf einem Festival auch gelesen wird.
 */
function ortszeit() {
  const format = new Intl.DateTimeFormat('de-DE', {
    timeZone:'Europe/Berlin',weekday:'long',hour:'2-digit',minute:'2-digit',
  });
  const zeit = Object.fromEntries(format.formatToParts(new Date()).map(x=>[x.type,x.value]));
  return { tag: TIMETABLE.findIndex(t=>t.day===zeit.weekday), stunde:Number(zeit.hour), minute:Number(zeit.minute) };
}
function festivalTag() {
  const { tag, stunde } = ortszeit();
  // Die Afterhour gehört zum Programm des Vorabends.
  return Math.max(0,tag - Number(stunde < 6));
}

function laufenderSlot(tagIndex) {
  if (phase() !== 'live' || tagIndex !== festivalTag()) return -1;
  const jetzt = ortszeit();
  const minuten = (h, m) => (h < 6 ? h + 24 : h) * 60 + m;
  const aktuell = minuten(jetzt.stunde, jetzt.minute);
  return TIMETABLE[tagIndex].slots.findLastIndex(({ time }) => {
    const [h, m] = time.split(':').map(Number);
    return minuten(h, m) <= aktuell;
  });
}

export function renderLaufplan(reiterWurzel, listeWurzel) {
  let aktiv = phase() === 'live' ? festivalTag() : 0;

  // Die Reiter werden EINMAL gebaut. Würden sie bei jedem Klick neu
  // entstehen, verlöre die Tastatur mitten in der Bedienung den Fokus.
  const knoepfe = TIMETABLE.map((tag, i) => {
    const knopf = el('button', 'reiter__knopf', tag.day);
    knopf.type = 'button';
    knopf.id = `tag-${i}`;
    knopf.setAttribute('role', 'tab');
    knopf.addEventListener('keydown', (event) => {
      const n = knoepfe.length;
      const ziel = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[event.key];
      if (ziel == null) return;
      event.preventDefault();
      knoepfe[ziel].focus();
      knoepfe[ziel].click();
    });
    knopf.setAttribute('aria-controls', 'lauf-liste');
    knopf.addEventListener('click', () => {
      if (aktiv === i) return;
      aktiv = i;
      uebergang(() => { markiere(); zeichne(); });
    });
    reiterWurzel.append(knopf);
    return knopf;
  });

  function markiere() {
    knoepfe.forEach((knopf, i) => {
      knopf.setAttribute('aria-selected', String(i === aktiv));
      knopf.tabIndex = i === aktiv ? 0 : -1;
    });
    listeWurzel.setAttribute('aria-labelledby', knoepfe[aktiv].id);
  }

  function zeichne() {
    listeWurzel.replaceChildren();
    const jetztIndex = laufenderSlot(aktiv);
    TIMETABLE[aktiv].slots.forEach((slot, i) => {
      const zeile = el('li', 'lauf');
      if (i === jetztIndex) zeile.setAttribute('data-jetzt', '');
      zeile.append(el('span', 'lauf__zeit disp', slot.time));
      const text = el('div', 'lauf__text');
      text.append(el('p', 'lauf__titel', [slot.title,slot.act].filter(Boolean).join(' · ')));
      if (slot.note) text.append(el('p', 'lauf__notiz', slot.note));
      zeile.append(text);
      if (i === jetztIndex) zeile.append(el('span', 'lauf__jetzt mono', 'Jetzt'));
      listeWurzel.append(zeile);
    });
  }

  markiere();
  zeichne();

  // Bei geöffneter Seite wandert der Jetzt-Marker zum nächsten Slot.
  function liveStand() {
    const el = document.getElementById('live-jetzt');
    el.hidden = phase() !== 'live';
    if (el.hidden) return;
    const tag = festivalTag();
    const nr = laufenderSlot(tag);
    const plan = TIMETABLE[tag].slots;
    const jetzt = plan[nr];
    const danach = plan[nr+1] || TIMETABLE[tag+1]?.slots[0];
    const wann = plan[nr+1] ? '' : (TIMETABLE[tag+1]?.day || '') + ' ';
    const text = [
      jetzt && 'Jetzt · ' + (jetzt.act || jetzt.title),
      danach && 'Danach · ' + wann + danach.time + ' Uhr · ' + (danach.act || danach.title),
    ].filter(Boolean).join('   /   ');
    if (el.textContent !== text) el.textContent = text;
  }
  liveStand();
  function aktualisieren() {
    liveStand();
    if (document.hidden) return;
    const jetzt = laufenderSlot(aktiv);
    const bisher = Array.from(listeWurzel.children).findIndex(k => k.hasAttribute('data-jetzt'));
    if (jetzt !== bisher) zeichne();
  }
  if (FESTIVAL.datumBekannt) {
    setInterval(aktualisieren, 30_000);
    document.addEventListener('visibilitychange', aktualisieren);
  }
}

// ---------- TICKETS & BAR ----------

export function renderTickets(wurzel, hinweis) {
  for (const ticket of TICKETS) {
    const karte = el('article', 'ticket kippen' + (ticket.featured ? ' ticket--haupt' : ''));

    const inhalt = el('div', 'ticket__inhalt');
    const kopf = el('div', 'ticket__kopf');
    // h3: darüber steht die h2 der Sektion.
    kopf.append(el('h3', 'ticket__name mono', ticket.name));
    if (ticket.badge) kopf.append(el('span', 'ticket__marke mono', ticket.badge));
    inhalt.append(kopf);
    inhalt.append(el('p', 'ticket__preis disp', ticket.preis));
    inhalt.append(el('p', 'ticket__einheit mono', ticket.einheit));

    const liste = el('ul', 'ticket__liste');
    for (const punkt of ticket.includes) liste.append(el('li', null, punkt));
    inhalt.append(liste);

    const knopf = el('a', 'knopf ' + (ticket.featured ? 'knopf--dunkel' : 'knopf--rand'), 'Ticket wählen');
    knopf.setAttribute('aria-label', `${ticket.name} wählen, ${ticket.preis}`);
    knopf.href = '#dabei';
    knopf.dataset.ticket = ticket.key;
    inhalt.append(knopf);

    const abriss = el('div', 'ticket__abriss');
    abriss.setAttribute('aria-hidden', 'true');
    abriss.append(el('span', 'ticket__code disp', `WB·${String(FESTIVAL.jahr).slice(-2)}·${ticket.key === 'weekend' ? 'FR–SO' : 'TAG'}`));

    karte.append(inhalt, abriss);
    wurzel.append(karte);
  }
  hinweis.textContent = TICKETS_HINWEIS;
}

export function renderBar(wurzel) {
  wurzel.replaceChildren();
  for (const gruppe of BAR) {
    const block = el('div', 'bar__gruppe');
    block.append(el('h4', 'bar__kategorie mono', gruppe.kategorie));
    const liste = el('ul', 'bar__liste');
    for (const drink of gruppe.drinks) {
      const zeile = el('li', 'bar__zeile');
      zeile.append(el('span', null, drink.name), el('span', 'bar__preis', drink.preis));
      liste.append(zeile);
    }
    block.append(liste);
    wurzel.append(block);
  }
}

// ---------- RÜCKBLICK ----------

export function renderRueckblick(titel, geist, text, bilder) {
  titel.textContent = `Rückblick ${RUECKBLICK.jahr}`;
  geist.textContent = RUECKBLICK.jahr;
  text.textContent = RUECKBLICK.text;

  if (!RUECKBLICK.bilder.length) {
    bilder.append(el('p', 'text', 'Noch Fotos vom letzten Mal auf dem Handy? Schick deine Lieblinge in die Gruppe.'));
    return;
  }
  for (const bild of RUECKBLICK.bilder) {
    const rahmen = el('figure', 'foto');
    const img = document.createElement('img');
    img.src = bild.src;
    img.alt = bild.alt ?? '';
    img.loading = 'lazy';
    img.decoding = 'async';
    rahmen.append(img);
    bilder.append(rahmen);
  }
}

// ---------- ANFAHRT ----------

export function renderLageplan(wurzel, hinweise) {
  const offen = !ANFAHRT.name || ANFAHRT.name.startsWith('TBD');

  if (offen) {
    // Kein Routen-Knopf, solange es kein Ziel gibt.
    wurzel.append(el('p', 'ort__name disp', 'Ort folgt'));
    wurzel.append(el('p', 'text', ANFAHRT.address));
  } else {
    wurzel.append(el('p', 'ort__name disp', ANFAHRT.name));
    wurzel.append(el('p', 'text', ANFAHRT.address));
    if (ANFAHRT.mapsUrl) {
      const link = el('a', 'knopf knopf--orange', 'Route planen ↗');
      link.href = ANFAHRT.mapsUrl;
      link.target = '_blank';
      link.rel = 'noopener';
      wurzel.append(link);
    }
  }

  for (const hint of ANFAHRT.hints) {
    const zeile = el('li', 'hinweis');
    zeile.append(el('span', 'hinweis__titel mono', hint.titel));
    zeile.append(el('span', 'hinweis__text', hint.text));
    hinweise.append(zeile);
  }
}

// ---------- MITBRINGEN ----------

const PACK_KEY = 'woodbeat-checked';

export function renderMitbringen(liste, stand) {
  let gehakt;
  try {
    gehakt = new Set(JSON.parse(localStorage.getItem(PACK_KEY) ?? '[]'));
  } catch {
    gehakt = new Set();
  }

  function schreibStand() {
    try {
      localStorage.setItem(PACK_KEY, JSON.stringify([...gehakt]));
    } catch {
      /* privater Modus — Haken gelten dann nur für diese Sitzung */
    }
    const n = WUENSCHE.filter((w) => gehakt.has(w.item)).length;
    stand.textContent = n === WUENSCHE.length ? 'Alles gepackt' : `${n} / ${WUENSCHE.length} gepackt`;
    stand.toggleAttribute('data-voll', n === WUENSCHE.length);
    liste.style.setProperty('--gepackt', String(n / WUENSCHE.length));
  }

  for (const wunsch of WUENSCHE) {
    const zeile = el('li');
    const label = el('label', 'pack');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = gehakt.has(wunsch.item);
    box.addEventListener('change', () => {
      if (box.checked) gehakt.add(wunsch.item);
      else gehakt.delete(wunsch.item);
      schreibStand();
    });
    const haken = el('span', 'pack__haken');
    haken.setAttribute('aria-hidden', 'true');
    const text = el('span', 'pack__text');
    text.append(el('span', 'pack__item', wunsch.item));
    if (wunsch.note) text.append(el('span', 'pack__notiz', wunsch.note));
    label.append(box, haken, text);
    zeile.append(label);
    liste.append(zeile);
  }
  schreibStand();
}

// ---------- PLAYLIST ----------

export function renderPlaylist(wurzel) {
  const id = SPOTIFY.playlistUrl?.match(/playlist\/([A-Za-z0-9]+)/)?.[1];
  if (!id) {
    wurzel.append(leer('Playlist folgt'));
    return;
  }
  const kopf = el('div', 'playlist__kopf');
  kopf.append(el('h3', 'untertitel disp', 'Unsere Playlist'));
  const link = el('a', 'knopf knopf--rand', 'In Spotify öffnen');
  link.href = SPOTIFY.playlistUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  kopf.append(link);
  wurzel.append(kopf);

  // Der Player lädt erst auf Klick: spart ~1 MB Spotify-Skripte für
  // alle, die nur das Datum nachschauen wollen.
  const platz = el('button', 'playlist__platz');
  platz.type = 'button';
  platz.append(el('span', 'playlist__play'), el('span', 'mono', 'Spotify-Player laden'));
  const welle = el('span', 'playlist__welle');
  welle.setAttribute('aria-hidden', 'true');
  platz.append(welle);
  platz.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.src = `https://open.spotify.com/embed/playlist/${id}?theme=0`;
    iframe.width = '100%';
    iframe.height = '352';
    iframe.allow = 'clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    iframe.title = 'WoodBeat-Playlist bei Spotify';
    platz.replaceWith(iframe);
    iframe.focus({ preventScroll: true });
  });
  wurzel.append(platz);
}

// ---------- WALDKODEX & CREW ----------

const ROEMISCH = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function renderKodex(liste) {
  KODEX.forEach((eintrag, i) => {
    const zeile = el('li', 'regel auf');
    zeile.append(el('span', 'regel__nr mono', ROEMISCH[i] ?? String(i + 1)));
    zeile.append(el('span', 'regel__titel disp', eintrag.regel));
    zeile.append(el('span', 'regel__text', eintrag.text));
    liste.append(zeile);
  });
}

// ---------- FRAGEN ----------

export function renderFaq(wurzel) {
  for (const eintrag of FAQ) {
    const block = el('details', 'frage');
    const kopf = el('summary', 'frage__q');
    kopf.append(el('span', null, eintrag.q), el('span', 'frage__zeichen disp'));
    block.append(kopf, el('p', 'frage__a', eintrag.a));
    wurzel.append(block);
  }
}

// ---------- "Ticket sichern" → Formular vorauswählen ----------

export function ticketKnoepfeVerbinden(waehleTicket) {
  for (const link of document.querySelectorAll('[data-ticket]')) {
    if (link.tagName !== 'A') continue;
    link.addEventListener('click', () => waehleTicket(link.dataset.ticket));
  }
}
