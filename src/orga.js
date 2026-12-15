import { mottoVerwaltung } from "./mottos.js";
import '@fontsource/anton/latin-400.css';
import '@fontsource-variable/familjen-grotesk/wght.css';
import './style.css';
import './orga.css';
import { anfrage } from './team-api.js';
import { TEAMS, TICKETS, FESTIVAL } from './data.js';
import { editor, rechte } from './redaktion.js';
import { preisVon } from './budget.js';
import { budgetEditor, poolEditor } from './finanzen.js';
import { euro } from './plan.js';
import { teilen } from './teilen.js';

const $ = id => document.getElementById(id);
const login = $('login');
if (new URLSearchParams(location.search).has('code')) history.replaceState(null,'',location.pathname);
const liste = $('liste');
const meldung = $('meldung');
const ticket = g => TICKETS.find(t => t.key === g.ticket);
let token;
let stand;
let seite = 'gaeste';
let timer;
let warnung;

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
    && (status === 'alle' || (g.bezahlt || !preisVon(stand,g)) === (status === 'ja')));
  if (!treffer.length) absatz(stand.gaeste.length ? 'Keine passenden Zusagen.' : 'Noch keine Zusagen. Unter Einladungen kannst du den ersten Link erstellen.');
  if (stand.planung && treffer.length) {
    const plaene = treffer.map(g => stand.planung[g.id] || {});
    const haeufigkeit = (key, wert) => plaene.filter(p => p[key] === wert).length;
    absatz('Auswahl · ' + treffer.length + (treffer.length === 1 ? ' Gast · Camping ' : ' Gäste · Camping ') + haeufigkeit('zelt','Ja') +
      ' · ' + ['Gemischt','Vegetarisch','Vegan','Selbstversorgung'].map(x => x + ' ' + haeufigkeit('essen',x)).join(' · '));
  }
  for (const g of treffer) {
    const preis = preisVon(stand,g);
    const t = { ...ticket(g), preis:euro(preis) };
    const bezahlt = !preis ? 'Beitragsfrei' : g.bezahlt ? 'Bestätigt' : g.abweichung ? 'Angaben geändert · bitte prüfen' : 'Offen';
    const plan = stand.planung?.[g.id] || {};
    const zeileGast = zeile(g.name, [t.name + ' · ' + t.preis, bezahlt, plan.anreise, plan.essen,
      plan.zelt && 'Camping ' + plan.zelt, g.notiz].filter(Boolean).join(' · '));
    if (g.abweichung) {
      knopf(zeileGast, 'Als offen markieren', () => {
        if (confirm('Alte Bestätigung für ' + g.name + ' nach Prüfung aufheben?')) lade('beitrag',g.id,'nein',g.stand);
      });
    }
    if (!preis) continue;
    if (!g.bezahlt && !g.abweichung) {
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
  const absagen = stand.absagen || [];
  const zugesagt = stand.links.filter(l => l.pass).length;
  const offen = stand.links.filter(l => !l.benutzt && !l.abgelaufen).length;
  if (stand.links.length) absatz(stand.links.length + (stand.links.length === 1 ? ' Einladung · ' : ' Einladungen · ') + zugesagt + ' zugesagt · ' +
    (stand.links.filter(l=>l.benutzt && !l.pass).length) + ' abgesagt · ' + offen + ' offen');
  if (!stand.links.length) absatz('Noch keine Einladungen erstellt.');
  for (const link of stand.links) {
    const gast = stand.gaeste.find(g => g.id === link.pass);
    const status = absagen.includes(link.id) ? 'Abgesagt' : link.benutzt ? (gast ? 'Zugesagt · ' + gast.name : 'Zusage zurückgezogen')
      : link.abgelaufen ? 'Abgelaufen' : 'Offen';
    const z = zeile(link.name, (link.meins ? 'Von dir' : 'Von der Crew') + ' · ' + status);
    if (!link.benutzt) knopf(z, 'Widerrufen', () => {
      if (confirm('Einladung für ' + link.name + ' widerrufen?')) lade('widerrufen', link.id);
    });
  }
}

function zeige() {
  liste.replaceChildren();
  const pflicht = stand.gaeste.filter(g => preisVon(stand,g));
  const bezahlt = pflicht.filter(g => g.bezahlt);
  const betrag = bezahlt.reduce((summe, g) => summe + preisVon(stand,g), 0);
  const n = stand.gaeste.length;
  $('bilanz').textContent = n + (n === 1 ? ' Zusage' : ' Zusagen') + ' · ' + bezahlt.length +
    (bezahlt.length === 1 ? ' Beitrag' : ' Beiträge') + ' bestätigt (' + euro(betrag) + ') · ' + (pflicht.length - bezahlt.length) + ' offen';
  $('filter').hidden = seite !== 'gaeste';
  $('einladen').hidden = seite !== 'links';
  document.querySelector('[data-seite=zugang]').hidden = !stand.zugang;
  if (seite === 'zugang' && !stand.zugang) seite = 'gaeste';
  $('bereich-auswahl').replaceChildren();
  for (const b of $('bereiche').children) {
    b.setAttribute('aria-pressed', String(b.dataset.seite === seite));
    if (!b.hidden) $('bereich-auswahl').add(new Option(b.textContent,b.dataset.seite));
  }
  $('bereich-auswahl').value = seite;
  if (seite === 'zugang') rechte(liste,stand,lade);
  else if (['gaeste','teams','links'].includes(seite)) ({gaeste,teams,links})[seite]();
  else if (seite === 'budget' || seite === 'tickets') {
    if (!stand.finanzen) absatz('Die Finanzplanung ist noch nicht verfügbar.');
    else if (seite === 'budget') budgetEditor(liste,stand,lade);
    else poolEditor(liste,stand,lade);
  }
  else if (seite === 'mottos') mottoVerwaltung(liste,token);
  else if (stand.redaktion) editor(liste,seite,stand,lade,betrag);
  else absatz('Bitte lade die Seite erneut. Die Verwaltung ist noch nicht verfügbar.');
}
function sperre(text = '') {
  clearTimeout(timer);
  clearTimeout(warnung);
  $('sitzungswarnung').hidden = true;
  token = stand = null;
  seite = 'gaeste';
  login.reset();
  login.hidden = false;
  $('aus').hidden = $('pult').hidden = $('versand').hidden = true;
  liste.replaceChildren();
  $('bereich-auswahl').replaceChildren();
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
    if (['speichern','tickets','budget','verbuchen'].includes(aktion)) {
      const fertig = aktion === 'verbuchen' ? 'Ausgabe in die Kasse gebucht.' : aktion === 'budget' ? 'Budget gespeichert.' :
        seite === 'kasse' ? 'Kasse gespeichert.' : 'Gespeichert und veröffentlicht.';
      meldung.textContent = fertig;
      liste.querySelector('.editor__rand [role=status]').textContent = fertig;
    }
    return true;
  } catch (e) {
    if (sitzung !== token) return;
    if ([401,403].includes(e.status)) sperre('Zugang fehlt oder ist abgelaufen. Bitte prüfe deine Freigabe und melde dich erneut an.');
    else if (e.status === 409) meldung.textContent = 'Jemand war schneller. Entwurf prüfen, dann aktualisieren und neu eintragen.';
    else if (e.status === 400 && ['speichern','tickets','budget','verbuchen'].includes(aktion)) meldung.textContent = 'Eingaben prüfen. Dein Entwurf ist noch nicht gespeichert.';
    else if (pult.hidden) sperre('Der Orga-Bereich ist aktuell nicht erreichbar. Bitte versuche es erneut.');
    else meldung.textContent = 'Stand nicht bestätigt. Bitte aktualisieren und die Angaben prüfen.';
  } finally { pult.inert = false; }
}

let neu = false;
function modus(an) {
  neu = an;
  $('anmelden').textContent = an ? 'Bestätigungsmail anfordern' : 'Anmelden';
  $('erst').textContent = an ? 'Zurück zur Anmeldung' : 'Erster Zugang · Passwort festlegen';
  login.elements.passwort.autocomplete = an ? 'new-password' : 'current-password';
  login.elements.passwort.minLength = an ? 12 : 1;
  login.elements.passwort.placeholder = an ? 'Neues Passwort, mind. 12 Zeichen' : '';
  login.elements.passwort.value = '';
  meldung.textContent = '';
}
$('erst').onclick = () => modus(!neu);
login.onsubmit = async e => {
  e.preventDefault();
  login.inert = true;
  meldung.textContent = 'Anmeldung läuft …';
  try {
    if (neu) {
      // Die Bestätigung prüft nur das Postfach. Der Server prüft jede Freigabe separat.
      const zufall = crypto.getRandomValues(new Uint8Array(32));
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',zufall));
      const challenge = btoa(String.fromCharCode(...hash)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
      await anfrage('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), {
        email:login.elements.email.value.trim(),password:login.elements.passwort.value,
        code_challenge:challenge, code_challenge_method:'s256',
      });
      modus(false);
      meldung.textContent = 'Bei einer neuen Adresse bekommst du eine Bestätigungsmail. Öffne den Link und melde dich danach hier mit deinem Passwort an.';
      return;
    }
    const auth = await anfrage('/auth/v1/token?grant_type=password', {
      email: login.elements.email.value.trim(), password: login.elements.passwort.value,
    });
    login.reset();
    token = auth.access_token;
    const rest = auth.expires_in * 1000;
    const ende = new Date(Date.now() + rest).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
    warnung = setTimeout(() => {
      $('sitzungswarnung').textContent = 'Sitzung endet um ' + ende + ' Uhr. Bitte speichere Änderungen vor der Abmeldung.';
      $('sitzungswarnung').hidden = false;
    }, Math.max(0,rest - 300000));
    timer = setTimeout(() => sperre('Sitzung abgelaufen. Bitte erneut anmelden.'), auth.expires_in * 1000);
    await lade();
  } catch (e) {
    if (neu) {
      meldung.textContent = e.status === 429 ? 'Zu viele Anfragen. Bitte versuche es später erneut.' : 'Registrierung fehlgeschlagen. Prüfe E-Mail und Passwort. Falls keine Mail ankommt, bitte die Orga um ein Konto über Supabase.';
      return;
    }
    sperre(e.status === 400 ? 'Anmeldung fehlgeschlagen. Prüfe E-Mail und Passwort.' : 'Anmeldung gerade nicht möglich. Bitte später erneut versuchen.');
  } finally { login.inert = false; }
};
$('aus').onclick = () => {
  if (!verlassen()) return;
  anfrage('/auth/v1/logout?scope=local', {}, token).catch(() => {});
  sperre();
};
addEventListener('pagehide', () => sperre());
const offen = () => !!liste.querySelector('form[data-offen]');
const verlassen = () => !offen() || confirm('Ungespeicherte Änderungen verwerfen?');
addEventListener('beforeunload', e => { if (offen()) { e.preventDefault(); e.returnValue = true; } });
$('laden').onclick = () => { if (verlassen()) lade(); };
$('suche').oninput = $('zahlung').onchange = zeige;
$('bereich-auswahl').onchange = e => {
  if (!verlassen()) { e.target.value = seite; return; }
  seite = e.target.value;
  meldung.textContent = '';
  zeige();
};
for (const b of $('bereiche').children) b.onclick = () => { if (verlassen()) { seite = b.dataset.seite; meldung.textContent=''; zeige(); } };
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
