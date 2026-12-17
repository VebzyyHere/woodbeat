// ============================================================
// Datenzugang für Umfragen und Zusagen.
//
// Grundregel: NICHTS hier wirft je eine Exception. Bei Netzwerk-
// fehler, pausiertem Projekt oder fehlender Konfiguration kommt
// `null` zurück und die Oberfläche zeigt den lokalen Stand.
// Der Unterschied zwischen "geht gerade nicht" und "ist kaputt"
// ist reine Präsentation.
// ============================================================

import { UMFRAGEN } from './data.js';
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

function schreib(key, wert, dauerhaft = false) {
  try {
    localStorage.setItem(key, JSON.stringify(wert));
    sitzung.delete(key);
  } catch (fehler) {
    if (dauerhaft) throw fehler;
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
    id = crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
      return (c === 'x' ? n : (n & 3) | 8).toString(16);
    });
    try {
      localStorage.setItem(VOTER_KEY, id);
    } catch {
      sitzung.set(VOTER_KEY, id);
    }
  }
  return id;
}

// Nur kurze Lese-/Schreibvorgänge sperren, nie auf das Netz im Lock warten.
function exklusiv(aktion) {
  return globalThis.navigator?.locks?.request
    ? navigator.locks.request('woodbeat-wahl', aktion)
    : aktion();
}

export const wahlStart = async () => exklusiv(() => {
  try {
    // Eine verwaiste Warteschlange darf keine neue Identität erhalten.
    const alt = localStorage.getItem(VOTER_KEY);
    if (!alt && [...fragen.keys()].some(id => wahl(id).offen || wahl(id).keys.length)) return false;
    const id = getVoterId();
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return false;
    for (const key of fragen.keys()) {
      const eintrag = wahl(key);
      if (eintrag.voter && eintrag.voter !== id) return false;
      if (!eintrag.voter && eintrag.offen) {
        schreib(speicher(key), { ...eintrag, voter: id }, true);
      }
    }
    localStorage.setItem(VOTER_KEY, id);
    return localStorage.getItem(VOTER_KEY) === id;
  } catch {
    return false;
  }
});

// Auswahl und Versandstatus gemeinsam pro Frage sichern. Ältere Browserstände
// werden beim ersten Ändern bzw. Nachsenden übernommen.
const fragen = new Map(UMFRAGEN.map(p => [p.id, p]));
const speicher = id => 'woodbeat-wahl-' + id;
const gueltig = keys => Array.isArray(keys) && keys.every(k => typeof k === 'string' && k.length <= 36);

function wahl(id) {
  const neu = lies(speicher(id), null);
  if (neu && Number.isSafeInteger(neu.revision) && neu.revision > 0 && gueltig(neu.keys)) return neu;
  const offen = lies(OUTBOX_KEY, {})[id];
  const alt = lies(WAHL_KEY, {})[id];
  const keys = gueltig(offen) ? offen : gueltig(alt) ? alt : [];
  const aktiv = keys.filter(k => id === 'motto' || fragen.get(id).options.some(o => o.key === k));
  return {
    keys: [...new Set(aktiv)], revision: 1,
    offen: gueltig(offen) && (offen.length === 0 || aktiv.length > 0),
  };
}

export function eigeneWahl() {
  const alle = {};
  for (const id of fragen.keys()) {
    const { keys } = wahl(id);
    if (keys.length) alle[id] = keys;
  }
  return alle;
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
    if (fn === 'wb_vote') {
      if (res.status === 410) return body.p_poll === 'termin' ? 'geschlossen' : 'entfernt';
      if (res.status === 409) return 'konflikt';
      if (res.status === 400) return 'ungueltig';
      if (res.status === 204) return true;
      return res.status === 200 && await res.json() === null ? true : null;
    }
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
    if (!fragen.has(z?.poll_id) || typeof z.option_key !== 'string' ||
        !Number.isSafeInteger(Number(z.waehler)) || Number(z.waehler) <= 0 ||
        !Number.isSafeInteger(Number(z.anzahl)) || Number(z.anzahl) < 1 ||
        Number(z.anzahl) > Number(z.waehler)) return { _lokal: true };
    const topf = (ergebnis[z.poll_id] ??= { counts: {}, voters: 0 });
    topf.counts[z.option_key] = Number(z.anzahl) || 0;
    topf.voters = Number(z.waehler) || 0;
  }
  return ergebnis;
}

// Pro Umfrage höchstens ein Schreibvorgang gleichzeitig. Bei schnellen
// Änderungen zählt danach nur die neueste Kombination aus der Outbox.
const sendungen = new Map();

export const ausstehend = id => !!wahl(id).offen;
export const wahlFehler = id => wahl(id).fehler;
export const outboxOffen = () => [...fragen.keys()].some(ausstehend);

async function senden(id) {
  const voter = getVoterId();
  while (ausstehend(id)) {
    const eintrag = wahl(id);
    if (getVoterId() !== voter || (eintrag.voter && eintrag.voter !== voter)) return false;
    const ok = await rpc('wb_vote', {
      p_poll: id, p_voter: voter, p_options: eintrag.keys, p_revision: eintrag.revision,
    });
    if (ok === null) return false;
    await exklusiv(() => {
      const aktuell = wahl(id);
      if (getVoterId() !== voter || !aktuell.offen || aktuell.revision !== eintrag.revision) return;
      const keys = ok === 'entfernt' ? [] : eintrag.keys;
      schreib(speicher(id), { keys, voter, revision: eintrag.revision, fehler: ok === true ? null : ok });
    });
  }
  return !wahlFehler(id);
}

function einreihen(id) {
  if (!sendungen.has(id)) {
    sendungen.set(id, senden(id).finally(() => sendungen.delete(id)));
  }
  return sendungen.get(id);
}

export function castVote(pollId, keys, dauerhaft = false) {
  if (!fragen.has(pollId) || !gueltig(keys)) return false;
  const revision = Math.max(Date.now(), wahl(pollId).revision + 1);
  const voter = getVoterId();
  schreib(speicher(pollId), { keys: [...new Set(keys)], voter, revision, offen: liveEnabled() }, dauerhaft);
  if (!liveEnabled()) return false;
  return einreihen(pollId);
}

// Der tatsächliche Zustand des angeklickten Kästchens ist die Absicht.
// Änderungen an anderen Optionen aus einem zweiten Tab bleiben erhalten.
export function aendereWahl(poll, key, checked, anzeigen) {
  return exklusiv(() => {
    const keys = new Set(wahl(poll.id).keys);
    if (key) {
      if (checked) keys.add(key);
      else keys.delete(key);
    }
    const versand = castVote(poll.id, [...keys], liveEnabled());
    anzeigen();
    return { versand };
  });
}

export async function flushOutbox() {
  if (!liveEnabled()) return;
  await Promise.all([...fragen.keys()].filter(ausstehend).map(einreihen));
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
