import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPABASE } from '../src/config-live.js';
import {
  castVote, deleteRsvp, eigeneWahl, eigeneZusage, flushOutbox, getVoterId,
  outboxOffen, saveRsvp, aendereWahl, wahlFehler, fetchResults, wahlStart,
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

test('Übernahme alter Auswahl und offener Rücknahmen ohne historische Umfragen', async () => {
  speicher();
  localStorage.setItem('woodbeat-wahl', JSON.stringify({ sound: ['alt','goa'], termin: 'defekt' }));
  localStorage.setItem('woodbeat-outbox', JSON.stringify({ features: ['alt'], termin: [], motto: {} }));
  const gesendet = [];
  globalThis.fetch = async (_, { body }) => { gesendet.push(JSON.parse(body)); return ok(); };
  await flushOutbox();
  assert.deepEqual(eigeneWahl(), { sound: ['goa'] });
  assert.deepEqual(gesendet.map(x => [x.p_poll,x.p_options]), [['termin',[]]]);
  assert.equal(outboxOffen(),false);
});

test('Ein Tab mit älterer Liste erhält die neue Motto-Wahl aus dem anderen Tab', async () => {
  speicher();
  globalThis.fetch = ok;
  await castVote('motto',['neu']);
  const poll = { id: 'motto', options: [{ key: 'alt' }] };
  const { versand } = await aendereWahl(poll,'alt',true,()=>{});
  await versand;
  assert.deepEqual(eigeneWahl().motto,['neu','alt']);
});

test('Alte offene Musikmischung sendet aktive Auswahl, unbekannte Optionen lösen keine Löschung aus', async () => {
  speicher();
  localStorage.setItem('woodbeat-outbox', JSON.stringify({sound:['alt','goa'],termin:['alt']}));
  const anfragen = [];
  globalThis.fetch = async (_, { body }) => { anfragen.push(JSON.parse(body)); return ok(); };
  await flushOutbox();
  assert.deepEqual(anfragen.map(z=>[z.p_poll,z.p_options]),[['sound',['goa']]]);
});

test('Ein Wechsel der Kennung versendet keine zweite Stimme unter neuer Identität', async () => {
  speicher();
  let anzahl = 0, weiter;
  globalThis.fetch = async () => {
    if (++anzahl === 1) await new Promise(resolve => weiter=resolve);
    return ok();
  };
  const versand = castVote('sound',['goa']);
  localStorage.setItem('woodbeat-voter',crypto.randomUUID());
  weiter();
  assert.equal(await versand,false);
  await flushOutbox();
  assert.equal(anzahl,1);
});

test('Wiederholung behält die Revision, neue Wahl erhält eine höhere', async () => {
  speicher();
  const gesendet = [];
  globalThis.fetch = async (_, { body }) => {
    gesendet.push(JSON.parse(body));
    return gesendet.length === 1 ? new Response('<html>Fehler</html>') : ok();
  };
  assert.equal(await castVote('sound',['goa','goa']),false);
  assert.ok(outboxOffen());
  await flushOutbox();
  await castVote('sound',[]);
  assert.deepEqual(gesendet[0].p_options,['goa']);
  assert.deepEqual(gesendet[0],gesendet[1]);
  assert.ok(gesendet[2].p_revision > gesendet[1].p_revision);
});

test('Alte ausstehende Stimme ist bereits vor der ersten Übertragung an ihre Kennung gebunden', async () => {
  speicher();
  localStorage.setItem('woodbeat-outbox', JSON.stringify({sound:['goa']}));
  assert.equal(await wahlStart(),false);
  localStorage.setItem('woodbeat-voter',crypto.randomUUID());
  assert.equal(await wahlStart(),true);
  let anzahl=0;
  globalThis.fetch = async () => {
    anzahl++;
    localStorage.setItem('woodbeat-voter',crypto.randomUUID());
    return ok();
  };
  await flushOutbox();
  assert.equal(await wahlStart(),false);
  await flushOutbox();
  assert.equal(anzahl,1);
});

test('Konflikte und geschlossene Termine werden nicht endlos gesendet', async () => {
  speicher();
  globalThis.fetch = async () => new Response(null,{status:409});
  assert.equal(await castVote('sound',['goa']),false);
  assert.equal(wahlFehler('sound'),'konflikt');
  globalThis.fetch = async () => new Response(null,{status:410});
  assert.equal(await castVote('termin',['2027-06-04']),false);
  assert.equal(wahlFehler('termin'),'geschlossen');
  assert.equal(outboxOffen(),false);
  globalThis.fetch = ok;
  await castVote('termin',[]);
  assert.equal(wahlFehler('termin'),null);
});

test('Defekte Auszählung zeigt keine falschen Prozentwerte', async () => {
  speicher();
  for (const z of [null, {poll_id:'sound', option_key:'goa', anzahl:2, waehler:1}]) {
    globalThis.fetch = async () => Response.json([z]);
    assert.ok((await fetchResults())._lokal);
  }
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
