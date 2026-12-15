// ============================================================
// WER KOMMT
//
// Öffentlich steht hier ausschließlich die ZAHL. Namen gehen in die
// Datenbank und sind für die freigeschaltete Orga einsehbar —
// die Seite fragt die Liste nie ab. Das war eine bewusste
// Entscheidung des Organisators gegen den sozialen Effekt einer
// sichtbaren Gästeliste.
// ============================================================

import { TICKETS } from './data.js';
import { standardPreis } from './budget.js';
import { deleteRsvp, eigeneZusage, fetchRsvpCount, liveEnabled, saveRsvp } from './live.js';
import { puls } from './register.js';

let stand = { gesamt: 0, nach: {}, lokal: !liveEnabled() };
let geladen = false;

const ticketName = (key) => TICKETS.find((t) => t.key === key)?.name ?? key;

function zeichneZaehler(zaehlerEl, aufteilungEl) {
  if (!geladen) {
    zaehlerEl.textContent = 'Zusagen werden geholt';
    aufteilungEl.textContent = '';
    return;
  }

  if (stand.lokal && liveEnabled()) {
    zaehlerEl.textContent = 'Zahl der Zusagen gerade unbekannt';
    aufteilungEl.textContent = 'Wir versuchen es wieder, sobald die Verbindung steht.';
    return;
  }
  const n = stand.gesamt;
  if (!n) {
    zaehlerEl.textContent = 'Noch niemand — mach den Anfang';
  } else {
    zaehlerEl.textContent = `${n} ${n === 1 ? 'ist' : 'sind'} dabei`;
  }

  const teile = Object.entries(stand.nach)
    .filter(([, anzahl]) => anzahl > 0)
    .map(([key, anzahl]) => `${anzahl}× ${ticketName(key)}`);

  if (stand.lokal) {
    aufteilungEl.textContent =
      'Gezählt wird bisher nur auf diesem Gerät — die gemeinsame Zählung kommt, sobald die Datenbank steht.';
  } else {
    aufteilungEl.textContent = teile.length ? teile.join(' · ') : 'Nur für unseren Freundeskreis';
  }
}

/**
 * Einmal bauen, danach nur noch den Zustand umschalten — sonst
 * verliert die Tastatur beim Klick den Fokus auf das Element.
 * Gibt eine Funktion zurück, die die Auswahl setzt.
 */
function baueTicketwahl(wurzel) {
  const knoepfe = TICKETS.map((ticket) => {
    const knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.className = 'reiter__knopf';
    knopf.dataset.ticket = ticket.key;
    knopf.dataset.cent = standardPreis(ticket.key);
    knopf.textContent = `${ticket.name} · ${ticket.preis}`;
    knopf.addEventListener('click', () => waehle(ticket.key));
    wurzel.append(knopf);
    return knopf;
  });

  function waehle(key) {
    const zelt = wurzel.closest('form').elements.zelt;
    zelt.parentElement.hidden = key === 'day';
    if (key === 'day') zelt.value = '';
    for (const knopf of knoepfe) {
      knopf.setAttribute('aria-pressed', String(knopf.dataset.ticket === key));
    }
  }
  return waehle;
}

const gewaehltesTicket = (wurzel) =>
  wurzel.querySelector('[aria-pressed="true"]')?.dataset.ticket ?? null;

export function initRsvp({ form, zaehler, aufteilung, ticketWahl, name, notiz, senden, loeschen, status }) {
  if (!form) return () => {};

  senden.disabled = false;
  const meine = eigeneZusage();
  const waehleTicket = baueTicketwahl(ticketWahl);
  waehleTicket(meine?.ticket ?? TICKETS[0].key);

  if (meine) {
    for (const key of ['anreise','zelt','essen']) form.elements[key].value = meine.plan?.[key] || '';
    name.value = meine.name;
    notiz.value = meine.notiz ?? '';
    senden.textContent = 'Eintrag ändern';
    loeschen.hidden = false;
    if (meine.ausstehend) {
      status.textContent = 'Deine Zusage wurde noch nicht bestätigt. Bitte versuche es erneut.';
      senden.textContent = 'Erneut senden';
    } else {
      status.textContent = liveEnabled() ? 'Du stehst auf der Liste.' : 'Auf diesem Gerät gespeichert.';
    }
  }

  zeichneZaehler(zaehler, aufteilung);

  function sperren(aktiv) {
    for (const feld of form.elements) feld.disabled = aktiv;
    form.setAttribute('aria-busy', String(aktiv));
  }

  let anfrage = 0;
  async function hole() {
    const nr = ++anfrage;
    const ergebnis = await fetchRsvpCount();
    if (nr !== anfrage) return;
    stand = ergebnis;
    geladen = true;
    zeichneZaehler(zaehler, aufteilung);
  }

  // Sofort holen — eine winzige Anfrage. Früher erst beim Reinscrollen
  // (IntersectionObserver); das hing, wo der Observer nie feuerte.
  hole();

  addEventListener('online', hole);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) hole();
  });

  form.addEventListener('submit', async (ereignis) => {
    ereignis.preventDefault();

    const gewaehlt = name.value.trim();
    if (gewaehlt.length < 2) {
      // Die Meldung muss AM FELD hängen, nicht nur am Formularende:
      // sonst springt der Fokus nach oben und die Erklärung bleibt
      // auf einem 390-px-Schirm außerhalb des Bildes.
      status.textContent = 'Bitte trag einen Namen ein — Vorname reicht.';
      name.setAttribute('aria-invalid', 'true');
      name.setAttribute('aria-describedby', status.id);
      name.focus();
      return;
    }
    name.removeAttribute('aria-invalid');
    name.removeAttribute('aria-describedby');
    const ticket = gewaehltesTicket(ticketWahl);
    if (!ticket) {
      status.textContent = 'Bitte wähl aus, was du nimmst.';
      return;
    }

    sperren(true);
    status.textContent = 'Wird eingetragen …';
    puls(9, 140);
    if (navigator.userActivation?.isActive) navigator.vibrate?.(12);

    const plan = Object.fromEntries(['anreise','zelt','essen'].map(key => [key,form.elements[key].value]));
    const preis = Number(ticketWahl.querySelector('[aria-pressed=true]').dataset.cent);
    const angekommen = await saveRsvp({ name: gewaehlt, ticket, notiz: notiz.value.trim(), plan, preis });
    sperren(false);
    if (angekommen === 'preis') {
      status.textContent = 'Der Preis hat sich geändert. Bitte lade die Seite neu und prüfe den Beitrag vor deiner Zusage.';
      document.getElementById('neustand').hidden = false;
      return;
    }
    senden.textContent = 'Eintrag ändern';
    loeschen.hidden = false;

    if (angekommen) {
      status.textContent = 'Eingetragen. Bis auf dem Stückle!';
    } else if (liveEnabled()) {
      senden.textContent = 'Erneut senden';
      status.textContent = 'Noch keine Bestätigung von der Orga. Deine Eingaben bleiben auf diesem Gerät. Bitte versuche es erneut.';
    } else {
      status.textContent = 'Eingetragen — bisher nur auf diesem Gerät.';
    }
    form.dispatchEvent(new Event('zusage'));
    hole();
  });

  loeschen.addEventListener('click', async () => {
    sperren(true);
    status.textContent = 'Zusage wird zurückgezogen …';
    const geloescht = await deleteRsvp();
    sperren(false);
    if (!geloescht) {
      status.textContent = 'Löschen nicht bestätigt. Bitte versuche es erneut oder melde dich bei der Orga.';
      return;
    }
    name.removeAttribute('aria-invalid');
    name.removeAttribute('aria-describedby');
    form.reset();
    waehleTicket(TICKETS[0].key);
    senden.textContent = 'Ich bin dabei';
    loeschen.hidden = true;
    status.textContent = 'Eintrag gelöscht.';
    form.dispatchEvent(new Event('zusage'));
    name.focus({ preventScroll: true });
    hole();
  });

  return waehleTicket;
}
