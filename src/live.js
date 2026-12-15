// ============================================================
// Datenzugang für Umfragen und Zusagen.
//
// Grundregel: NICHTS hier wirft je eine Exception. Bei Netzwerk-
// fehler, pausiertem Projekt oder fehlender Konfiguration kommt
// `null` zurück und die Oberfläche zeigt den lokalen Stand.
// Der Unterschied zwischen "geht gerade nicht" und "ist kaputt"
// ist reine Präsentation.
// ============================================================

import { SUPABASE } from './config-live.js';

const VOTER_KEY = 'woodbeat-voter';
const WAHL_KEY = 'woodbeat-wahl';
const OUTBOX_KEY = 'woodbeat-outbox';
const RSVP_KEY = 'woodbeat-rsvp';

/** Läuft die Auszählung über den Server oder nur lokal? */
export const liveEnabled = () => Boolean(SUPABASE.url && SUPABASE.key);

// Blockierter Browserspeicher darf weder Auswahl noch Geräte-ID bei
// jedem Klick zurücksetzen. Der Ersatz gilt nur bis zum nächsten Laden.
const sitzung = new Map();

function lies(key, fallback) {
  if (sitzung.has(key)) return sitzung.get(key);
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') ?? fallback;
  } catch {
    return fallback;
  }
}

function schreib(key, wert) {
  try {
    localStorage.setItem(key, JSON.stringify(wert));
    sitzung.delete(key);
  } catch {
    sitzung.set(key, wert);
  }
}

/**
 * Anonyme Geräte-Kennung. Ersetzt einen Login: sie ist der einzige
 * Schlüssel zu den eigenen Stimmen. Wer den Browserspeicher leert,
 * kann erneut abstimmen — für einen Freundeskreis ausreichend.
 */
export function getVoterId() {
  if (sitzung.has(VOTER_KEY)) return sitzung.get(VOTER_KEY);
  let id = null;
  try {
    id = localStorage.getItem(VOTER_KEY);
  } catch {
    /* ignorieren */
  }
  if (!id) {
    id = crypto.randomUUID();
    try {
      localStorage.setItem(VOTER_KEY, id);
    } catch {
      sitzung.set(VOTER_KEY, id);
    }
  }
  return id;
}

/** Die eigene Auswahl: { [pollId]: [optionKey, …] } */
export const eigeneWahl = () => lies(WAHL_KEY, {});

function merkeWahl(pollId, keys) {
  const alle = eigeneWahl();
  if (keys.length) alle[pollId] = keys;
  else delete alle[pollId];
  schreib(WAHL_KEY, alle);
}

// Ohne Zeitlimit hängt ein pausiertes Projekt oder eine tote Adresse
// minutenlang, und die Seite stünde die ganze Zeit auf "wird geholt".
// Lieber schnell aufgeben und den lokalen Stand zeigen.
const ZEITLIMIT = 6000;

async function rpc(fn, body) {
  if (!liveEnabled()) return null;
  try {
    const res = await fetch(`${SUPABASE.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE.key,
        Authorization: `Bearer ${SUPABASE.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(ZEITLIMIT),
    });
    if (res.status === 410 && fn === 'cast_vote' && body.p_poll === 'motto') return 'entfernt';
    if (res.status === 409 && fn === 'upsert_rsvp') return 'preis';
    if (!res.ok) return null;
    // Die drei Schreibfunktionen geben laut setup.sql void zurück.
    // PostgREST kann das als 204 oder als JSON-null ausliefern.
    if (body) return true;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Auszählung ohne Server: nur die eigene Stimme zählt.
 * Ehrlich statt erfunden — die Oberfläche sagt das auch dazu.
 */
function lokaleAuszaehlung() {
  const wahl = eigeneWahl();
  const ergebnis = {};
  for (const [pollId, keys] of Object.entries(wahl)) {
    const counts = {};
    for (const key of keys) counts[key] = 1;
    ergebnis[pollId] = { counts, voters: keys.length ? 1 : 0 };
  }
  return ergebnis;
}

/**
 * Aggregierte Ergebnisse aller Umfragen.
 * @returns {Promise<{[pollId: string]: {counts: object, voters: number}}>}
 */
export async function fetchResults() {
  const zeilen = await rpc('poll_results');
  if (!zeilen || !Array.isArray(zeilen)) return { ...lokaleAuszaehlung(), _lokal: true };

  // Spaltennamen müssen exakt zu supabase/setup.sql passen.
  const ergebnis = {};
  for (const z of zeilen) {
    const topf = (ergebnis[z.poll_id] ??= { counts: {}, voters: 0 });
    topf.counts[z.option_key] = Number(z.anzahl) || 0;
    topf.voters = Number(z.waehler) || 0;
  }
  return ergebnis;
}

// Pro Umfrage höchstens ein Schreibvorgang gleichzeitig. Bei schnellen
// Änderungen zählt danach nur die neueste Kombination aus der Outbox.
const sendungen = new Map();

export const ausstehend = (id) => Object.hasOwn(lies(OUTBOX_KEY, {}), id);
export const outboxOffen = () => Object.keys(lies(OUTBOX_KEY, {})).length > 0;

async function senden(id) {
  while (ausstehend(id)) {
    const keys = lies(OUTBOX_KEY, {})[id];
    const ok = await rpc('cast_vote', { p_poll: id, p_voter: getVoterId(), p_options: keys });
    if (ok === null) return false;
    const box = lies(OUTBOX_KEY, {});
    if (JSON.stringify(box[id]) === JSON.stringify(keys)) {
      if (ok === 'entfernt') merkeWahl(id, []);
      delete box[id];
      schreib(OUTBOX_KEY, box);
    }
  }
  return true;
}

function einreihen(id) {
  if (!sendungen.has(id)) {
    sendungen.set(id, senden(id).finally(() => sendungen.delete(id)));
  }
  return sendungen.get(id);
}

export async function castVote(pollId, keys) {
  merkeWahl(pollId, keys);
  if (!liveEnabled()) return false;
  schreib(OUTBOX_KEY, { ...lies(OUTBOX_KEY, {}), [pollId]: keys });
  return einreihen(pollId);
}

export async function flushOutbox() {
  if (!liveEnabled()) return;
  await Promise.all(Object.keys(lies(OUTBOX_KEY, {})).map(einreihen));
}

/** Anteil an den Abstimmenden — die Basis ist immer `voters`. */
export function toPercent(anzahl, voters) {
  if (!voters) return 0;
  return Math.round((anzahl / voters) * 100);
}

// ============================================================
// ZUSAGEN
//
// Öffentlich ist ausschließlich die ZAHL. Namen liegen in der
// Datenbank. Die Gästeliste sieht nur die freigeschaltete Orga.
// ============================================================

/** Die eigene Zusage — liegt zusätzlich lokal, damit das Formular gefüllt ist. */
export const eigeneZusage = () => lies(RSVP_KEY, null);

/**
 * Zusage speichern.
 * @returns {Promise<boolean|'preis'>} true = beim Server angekommen
 */
export async function saveRsvp({ name, ticket, notiz, plan, preis }) {
  const vorher = eigeneZusage();
  const zusage = { name, ticket, notiz, preis, ...(plan ? { plan } : {}) };
  schreib(RSVP_KEY, { ...zusage, ausstehend: liveEnabled() });
  if (!liveEnabled()) return false;
  const ok = await rpc('upsert_rsvp', {
    p_voter: getVoterId(),
    p_name: name,
    p_ticket: ticket,
    p_note: notiz || null,
    p_plan: plan || {},
    ...(Number.isInteger(preis) ? { p_cent: preis } : {}),
  });
  if (ok === 'preis') {
    schreib(RSVP_KEY, vorher);
    return ok;
  }
  if (ok !== null) schreib(RSVP_KEY, zusage);
  return ok !== null;
}

/** Eigene Zusage zurückziehen. */
export async function deleteRsvp() {
  // Erst nach Bestätigung zurücksetzen, damit ein erneuter Versuch möglich bleibt.
  if (liveEnabled() && await rpc('delete_rsvp', { p_voter: getVoterId() }) === null) return false;
  sitzung.delete(RSVP_KEY);
  try {
    localStorage.removeItem(RSVP_KEY);
  } catch {
    sitzung.set(RSVP_KEY, null);
  }
  return true;
}

/**
 * Wie viele sind dabei — aufgeschlüsselt nach Ticketart.
 * Ohne Server zählt nur die eigene Zusage.
 * @returns {Promise<{gesamt: number, nach: object, lokal: boolean}>}
 */
export async function fetchRsvpCount() {
  const zeilen = await rpc('rsvp_count');
  if (!zeilen || !Array.isArray(zeilen)) {
    const eigene = eigeneZusage();
    return {
      gesamt: eigene ? 1 : 0,
      nach: eigene ? { [eigene.ticket]: 1 } : {},
      lokal: true,
    };
  }
  const nach = {};
  let gesamt = 0;
  for (const z of zeilen) {
    const n = Number(z.anzahl) || 0;
    nach[z.ticket] = n;
    gesamt += n;
  }
  return { gesamt, nach, lokal: false };
}
