import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPABASE } from '../src/config-live.js';
import {
  castVote, deleteRsvp, eigeneWahl, eigeneZusage, flushOutbox, getVoterId,
  outboxOffen, saveRsvp,
} from '../src/live.js';

// Keine echten Stimmen oder Zusagen – auch bei leerer lokaler Konfiguration.
SUPABASE.url = 'https://woodbeat.invalid';
SUPABASE.key = 'test';

function speicher() {
  const daten = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => daten.get(key) ?? null,
      setItem: (key, wert) => daten.set(key, wert),
      removeItem: key => daten.delete(key),
    },
  });
}

const offline = () => Promise.reject(new Error('offline'));
const ok = () => new Response(null, { status: 204 });

test('Nach schnellem Umwählen kommt die letzte Kombination an', async () => {
  speicher();
  const stimmen = [];
  let weiter;
  globalThis.fetch = async (_, { body }) => {
    stimmen.push(JSON.parse(body).p_options);
    if (stimmen.length === 1) await new Promise(resolve => weiter = resolve);
    return ok();
  };
  const zuerst = castVote('sound', ['hardstyle']);
  const beide = castVote('sound', ['hardstyle', 'hardcore']);
  const zuletzt = castVote('sound', ['hardcore']);
  assert.equal(stimmen.length, 1);
  weiter();
  await Promise.all([zuerst, beide, zuletzt]);
  assert.deepEqual(stimmen, [['hardstyle'], ['hardcore']]);
  assert.equal(outboxOffen(), false);
});

test('Auch die Rücknahme einer Stimme übersteht einen Verbindungsabbruch', async () => {
  speicher();
  globalThis.fetch = offline;
  await castVote('sound', ['hardstyle']);
  await castVote('sound', []);
  assert.equal(outboxOffen(), true);
  assert.deepEqual(eigeneWahl(), {});
  const gesendet = [];
  globalThis.fetch = async (_, { body }) => {
    gesendet.push(JSON.parse(body).p_options);
    return Response.json(null);
  };
  await flushOutbox();
  assert.deepEqual(gesendet, [[]]);
  assert.equal(outboxOffen(), false);
});

test('Zusage bleibt bis zur Bestätigung ein Entwurf und bei Löschfehlern erhalten', async () => {
  speicher();
  const zusage = { name: 'Test', ticket: 'day', notiz: '' };
  globalThis.fetch = offline;
  assert.equal(await saveRsvp(zusage), false);
  assert.equal(eigeneZusage().ausstehend, true);
  globalThis.fetch = ok;
  assert.equal(await saveRsvp(zusage), true);
  globalThis.fetch = () => new Response(null, { status: 503 });
  assert.equal(await deleteRsvp(), false);
  assert.deepEqual(eigeneZusage(), zusage);
  globalThis.fetch = ok;
  assert.equal(await deleteRsvp(), true);
  assert.equal(eigeneZusage(), null);
});

test('Bei blockiertem Browserspeicher gilt die Kennung für die Sitzung', async () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('Zugriff gesperrt'); },
  });
  const id = getVoterId();
  globalThis.fetch = ok;
  await castVote('sound', ['hardstyle']);
  assert.deepEqual(eigeneWahl().sound, ['hardstyle']);
  assert.equal(getVoterId(), id);
});

test('Ein entferntes Motto blockiert keine weiteren Stimmen in der Outbox', async () => {
  speicher();
  globalThis.fetch = offline;
  await castVote('motto', ['weg']);
  await castVote('sound', ['goa']);
  globalThis.fetch = async (_, { body }) => JSON.parse(body).p_poll === 'motto'
    ? new Response(null, { status: 410 }) : ok();
  await flushOutbox();
  assert.equal(outboxOffen(), false);
  assert.deepEqual(eigeneWahl(), { sound: ['goa'] });
});
