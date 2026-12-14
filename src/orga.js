import '@fontsource/anton/latin-400.css';
import '@fontsource-variable/familjen-grotesk/wght.css';
import './style.css';
import './orga.css';
import { anfrage } from './team-api.js';
import { TEAMS, TICKETS, FESTIVAL } from './data.js';
import { teilen } from './teilen.js';

const $ = id => document.getElementById(id);
const login = $('login');
const liste = $('liste');
const meldung = $('meldung');
const ticket = g => TICKETS.find(t => t.key === g.ticket);
let token;
let stand;
let seite = 'gaeste';
let timer;

function zeile(name, details) {
  const block = document.createElement('article');
  const kopf = document.createElement('div');
  const titel = document.createElement('h3');
  titel.textContent = name;
  const text = document.createElement('p');
  text.textContent = details;
  kopf.append(titel, text);
  block.append(kopf);
  liste.append(block);
  return block;
}
function knopf(block, text, klick) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = klick;
  block.append(b);
}
function absatz(text) {
  const p = document.createElement('p');
  p.textContent = text;
  liste.append(p);
}

function gaeste() {
  const suche = $('suche').value.toLowerCase().trim();
  const status = $('zahlung').value;
  const treffer = stand.gaeste.filter(g => g.name.toLowerCase().includes(suche)
    && (status === 'alle' || g.bezahlt === (status === 'ja')));
  if (!treffer.length) absatz(stand.gaeste.length ? 'Keine passenden Zusagen.' : 'Noch keine Zusagen. Unter Einladungen kannst du den ersten Link erstellen.');
  for (const g of treffer) {
    const t = ticket(g);
    const bezahlt = g.bezahlt ? 'Bestätigt' : g.abweichung ? 'Angaben geändert · bitte prüfen' : 'Offen';
    const zeileGast = zeile(g.name, [t.name + ' · ' + t.preis, bezahlt, g.notiz].filter(Boolean).join(' · '));
    if (!g.bezahlt) {
      knopf(zeileGast, 'Erinnerung teilen', () => teilen(
        'Hey ' + g.name + ', wir gleichen gerade die Beiträge für WoodBeat ab. Für dein ' + t.name +
        ' sind es ' + t.preis + '. Falls du schon gezahlt hast, sag bitte kurz Bescheid. Danke!',
        new URL('./#dabei', location.href).href,
      ));
    }
    knopf(zeileGast, g.bezahlt ? 'Wieder öffnen' : 'Beitrag bestätigen', () => {
      const frage = g.bezahlt ? 'Bestätigung aufheben?' : 'Geldeingang im Pool geprüft?';
      if (confirm(g.name + ' · ' + t.preis + ' — ' + frage)) lade('beitrag', g.id, g.bezahlt ? 'nein' : 'ja', g.stand);
    });
  }
}

function teams() {
  for (const [key, [titel]] of Object.entries(TEAMS)) {
    const offen = stand.teams[key];
    const bewerber = stand.gaeste.flatMap(g =>
      g.wuensche.filter(w => w.team === key).map(w => ({ ...w, name: g.name })));
    const block = zeile(titel, bewerber.filter(w => w.status === 'ja').length +
      ' bestätigt · ' + (offen ? 'offen für Anfragen' : 'geschlossen'));
    block.className = 'teamkopf';
    knopf(block, offen ? 'Team schließen' : 'Team öffnen', () => lade('team', null, key, String(offen)));
    if (!bewerber.length) absatz('Noch keine Wünsche.');
    for (const w of bewerber) {
      const z = zeile(w.name, { ja: 'Bestätigt', nein: 'Abgelehnt', offen: 'Angefragt' }[w.status]);
      for (const [wert, label] of [['ja','Annehmen'],['nein','Ablehnen'],['offen','Wieder öffnen']]) {
        if (w.status !== wert) knopf(z, label, () => lade('entscheiden', w.id, wert, w.status));
      }
    }
  }
}

function links() {
  if (!stand.links.length) absatz('Noch keine Einladungen erstellt.');
  for (const link of stand.links) {
    const gast = stand.gaeste.find(g => g.id === link.pass);
    const status = link.benutzt ? (gast ? 'Zugesagt · ' + gast.name : 'Zusage zurückgezogen')
      : link.abgelaufen ? 'Abgelaufen' : 'Offen';
    const z = zeile(link.name, (link.meins ? 'Von dir' : 'Von der Crew') + ' · ' + status);
    if (!link.benutzt) knopf(z, 'Widerrufen', () => {
      if (confirm('Einladung für ' + link.name + ' widerrufen?')) lade('widerrufen', link.id);
    });
  }
}

function zeige() {
  liste.replaceChildren();
  const bezahlt = stand.gaeste.filter(g => g.bezahlt);
  const betrag = bezahlt.reduce((summe, g) => summe + parseInt(ticket(g).preis, 10), 0);
  const n = stand.gaeste.length;
  $('bilanz').textContent = n + (n === 1 ? ' Zusage' : ' Zusagen') + ' · ' + bezahlt.length +
    (bezahlt.length === 1 ? ' Beitrag' : ' Beiträge') + ' bestätigt (' + betrag + ' €) · ' + (n - bezahlt.length) + ' offen';
  $('filter').hidden = seite !== 'gaeste';
  $('einladen').hidden = seite !== 'links';
  for (const b of $('bereiche').children) b.setAttribute('aria-pressed', String(b.dataset.seite === seite));
  ({ gaeste, teams, links })[seite]();
}
function sperre(text = '') {
  clearTimeout(timer);
  token = stand = null;
  login.reset();
  login.hidden = false;
  $('aus').hidden = $('pult').hidden = $('versand').hidden = true;
  liste.replaceChildren();
  $('bilanz').textContent = '';
  $('url').value = $('suche').value = $('empfaenger').textContent = '';
  $('linkform').reset();
  meldung.textContent = text;
}

async function lade(aktion = 'stand', ziel, wert, vorher) {
  const sitzung = token;
  const pult = $('pult');
  pult.inert = true;
  meldung.textContent = 'Wird geladen …';
  try {
    const daten = await anfrage('/rest/v1/rpc/wb_orga', { aktion, ziel, wert, vorher }, sitzung);
    if (!sitzung || sitzung !== token) return;
    stand = daten;
    pult.hidden = $('aus').hidden = false;
    login.hidden = true;
    meldung.textContent = '';
    if (daten.code) {
      $('empfaenger').textContent = 'Einladung für ' + wert;
      $('url').value = new URL('./#einladung=' + daten.code, location.href).href;
      $('versand').hidden = false;
      $('linkform').reset();
    }
    if (aktion === 'widerrufen') {
      $('versand').hidden = true;
      $('url').value = '';
    }
    zeige();
  } catch (e) {
    if (sitzung !== token) return;
    if ([401,403].includes(e.status)) sperre('Zugang fehlt oder ist abgelaufen. Bitte prüfe deine Freigabe und melde dich erneut an.');
    else if (pult.hidden) sperre('Der Orga-Bereich ist aktuell nicht erreichbar. Bitte versuche es erneut.');
    else meldung.textContent = 'Stand nicht bestätigt. Bitte aktualisieren und die Angaben prüfen.';
  } finally { pult.inert = false; }
}

login.onsubmit = async e => {
  e.preventDefault();
  login.inert = true;
  meldung.textContent = 'Anmeldung läuft …';
  try {
    const auth = await anfrage('/auth/v1/token?grant_type=password', {
      email: login.elements.email.value.trim(), password: login.elements.passwort.value,
    });
    login.reset();
    token = auth.access_token;
    timer = setTimeout(() => sperre('Sitzung abgelaufen. Bitte erneut anmelden.'), auth.expires_in * 1000);
    await lade();
  } catch (e) {
    sperre(e.status === 400 ? 'Anmeldung fehlgeschlagen. Prüfe E-Mail und Passwort.' : 'Anmeldung gerade nicht möglich. Bitte später erneut versuchen.');
  } finally { login.inert = false; }
};
$('aus').onclick = () => {
  anfrage('/auth/v1/logout?scope=local', {}, token).catch(() => {});
  sperre();
};
addEventListener('pagehide', () => sperre());
$('laden').onclick = () => lade();
$('suche').oninput = $('zahlung').onchange = zeige;
for (const b of $('bereiche').children) b.onclick = () => { seite = b.dataset.seite; zeige(); };
$('linkform').onsubmit = e => {
  e.preventDefault();
  $('versand').hidden = true;
  $('empfaenger').textContent = '';
  $('url').value = '';
  lade('einladen', null, e.target.elements.kuerzel.value.trim());
};
$('kopieren').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('url').value);
    meldung.textContent = 'Link kopiert.';
  } catch {
    $('url').select();
    meldung.textContent = 'Bitte kopiere den markierten Link.';
  }
};
$('teilen').onclick = () => teilen('Du bist beim WoodBeat ' + FESTIVAL.jahr +
  ' eingeladen! Sag bitte über deinen persönlichen Link zu und behalte ihn für dich.', $('url').value);
