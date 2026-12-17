import { FESTIVAL, TEAMS, TICKETS } from './data.js';
import { eigeneZusage, getVoterId } from './live.js';
import { passbild } from './passbild.js';
import { poolAdresse, standardPreis } from './budget.js';
import { euro, zeiten } from './plan.js';
import { anfrage } from './team-api.js';

const $ = id => document.getElementById(id);
const entscheidung = { offen: 'Angefragt', ja: 'Bestätigt', nein: 'Abgelehnt' };

export function initPass() {
  const bild = passbild();
  const pool = $('pool');
  const absagen = $('absagen');
  const pass = $('pass');
  const info = $('team-info');
  const form = $('rsvp-form');
  const liste = $('teams');
  const einladung = $('einladung');
  const codeKey = 'woodbeat-einladung';
  let code = location.hash.match(/^#einladung=([0-9a-f-]{36})$/i)?.[1];
  if (code) history.replaceState(null, '', location.pathname + location.search);
  try {
    if (code) sessionStorage.setItem(codeKey, code);
    else code = sessionStorage.getItem(codeKey);
  } catch { /* Bei gesperrtem Speicher nur in diesem Tab nutzen. */ }
  let stand;
  let lauf = 0;
  let hinweis = '';
  let schreibt = false;
  const zeilen = new Map();

  for (const [team, [titel, text]] of Object.entries(TEAMS)) {
    const li = document.createElement('li');
    const name = document.createElement('h3');
    name.className = 'disp';
    name.textContent = titel;
    const beschreibung = document.createElement('p');
    beschreibung.textContent = [zeiten[team],text].filter(Boolean).join(' · ');
    const status = document.createElement('span');
    status.className = 'mono';
    const knopf = document.createElement('button');
    knopf.className = 'knopf knopf--rand';
    knopf.dataset.team = team;
    knopf.addEventListener('click', () => {
      if (!stand) return laden();
      if (!stand.dabei) {
        location.hash = 'dabei';
        $('rsvp-name').focus({ preventScroll: true });
        return;
      }
      const jetzt = stand.wunsch[team];
      if (jetzt === 'ja' && !confirm('Deine bestätigte Hilfe für ' + titel + ' zurückziehen?')) return;
      laden(jetzt ? 'zurueck' : 'helfen', team);
    });
    li.append(name, beschreibung, status, knopf);
    liste.append(li);
    zeilen.set(team, { knopf, status });
  }

  function zeichne() {
    const ich = eigeneZusage();
    const dabei = !!ich && !ich.ausstehend && stand?.dabei;
    const zuletzt = stand === null && !ich?.ausstehend && Number.isInteger(ich?.preis);
    for (const [team, { knopf, status }] of zeilen) {
      const wunsch = stand?.wunsch[team];
      const voll = stand && !stand.teams[team];
      status.textContent = entscheidung[wunsch] || (stand ? (voll ? 'Besetzt' : 'Offen') : '');
      knopf.textContent = !stand ? 'Neu laden' : wunsch ? 'Zurückziehen' : voll ? 'Team voll'
        : dabei ? 'Hilfe anbieten' : 'Erst zusagen';
      knopf.setAttribute('aria-label', knopf.textContent + ' · ' + TEAMS[team][0]);
      knopf.disabled = schreibt || (voll && !wunsch);
      knopf.classList.toggle('knopf--orange', !!dabei && !voll && !wunsch);
      knopf.classList.toggle('knopf--rand', !dabei || !!voll || !!wunsch);
    }
    $('team-link').textContent = dabei ? 'Zu meinem Pass' : 'Zur Zusage';
    info.textContent = hinweis;
    pass.hidden = !dabei && !zuletzt;
    absagen.hidden = !code || !!ich || !!stand?.verbunden || !stand;
    pool.hidden = true;
    pool.removeAttribute('href');
    if (pass.hidden) bild(null);
    const art = stand?.ticket ?? ich?.ticket;
    for (const t of TICKETS) {
      const wahl = form.querySelector('[data-ticket="' + t.key + '"]');
      const alt = art === t.key ? stand?.preis ?? ich?.preis : stand?.rueckkehr?.[t.key];
      const preis = !pass.hidden && alt != null ? alt : standardPreis(t.key);
      wahl.dataset.cent = preis;
      wahl.textContent = t.name + ' · ' + euro(preis);
    }
    if (!pass.hidden) {
      $('pass-plan').textContent = [ich.plan?.anreise, ich.plan?.essen, ich.plan?.zelt === 'Ja' ? 'Camping' : ''].filter(Boolean).join(' · ');
      $('pass-name').textContent = ich.name;
      $('pass-wann').textContent = FESTIVAL.datumBekannt ? FESTIVAL.datumKurz : FESTIVAL.saison;
      const ticket = TICKETS.find(t => t.key === art);
      const preis = stand?.preis ?? ich.preis ?? standardPreis(art);
      const betrag = euro(preis);
      $('pass-ticket').textContent = ticket.name + ' · ' + betrag;
      bild([ich.name,$('pass-wann').textContent,ticket.name,betrag]);
      const link = poolAdresse(stand?.pool);
      $('pass-beitrag').textContent = zuletzt ? 'Letzter gespeicherter Pass. Dein aktueller Beitragsstatus ist gerade nicht erreichbar.' :
        !preis ? 'Für dich fällt kein Beitrag an.' :
        stand.bezahlt ? 'Beitrag bestätigt ✓' : stand.abweichung ? 'Angaben geändert. Bitte kläre den Beitrag mit der Orga, bevor du erneut zahlst.' :
        link ? 'Schon eingezahlt? Bitte nicht noch einmal zahlen. Die Orga bestätigt den Eingang von Hand.' :
        'Beitrag noch nicht bestätigt. Falls dir der Pool-Link fehlt, frag die Orga.';
      if (link && preis && !stand.bezahlt && !stand.abweichung) {
        pool.href = link;
        pool.hidden = false;
        pool.textContent = 'Zum PayPal-Pool · ' + betrag;
      }
      $('pass-crew').textContent = Object.entries(stand?.wunsch ?? {})
        .map(([team, wert]) => [TEAMS[team][0],entscheidung[wert],zeiten[team]].filter(Boolean).join(' · ')).join(' / ');
    }
    einladung.replaceChildren();
    einladung.hidden = !code && !stand?.verbunden;
    if (stand?.verbunden || stand?.abgesagt) {
      einladung.textContent = stand.abgesagt ? 'Schade, bis zum nächsten Mal! Die Orga sieht deine Absage.' : 'Deine Zusage ist mit einer persönlichen Einladung verbunden.';
      code = null;
      try { sessionStorage.removeItem(codeKey); } catch { /* optional */ }
    } else if (code) {
      einladung.textContent = dabei
        ? 'Möchtest du der Orga deine Zusage unter dieser Einladung anzeigen?'
        : 'Du hast eine persönliche Einladung. Nach der Zusage kannst du sie hier verknüpfen.';
      if (dabei) {
        const verknuepfen = document.createElement('button');
        verknuepfen.className = 'knopf knopf--dunkel';
        verknuepfen.textContent = 'Einladung verknüpfen';
        verknuepfen.disabled = schreibt;
        verknuepfen.onclick = () => laden('einloesen');
        einladung.append(verknuepfen);
      }
    }
  }

  async function laden(aktion = 'stand', bereich = null) {
    if (schreibt && aktion === 'stand') return;
    const nr = ++lauf;
    schreibt = aktion !== 'stand';
    const ich = eigeneZusage();
    if (schreibt) {
      hinweis = 'Wird gespeichert …';
      zeichne();
    }
    try {
      const daten = await anfrage('/rest/v1/rpc/wb_gast', {
        geraet: ich && !ich.ausstehend ? getVoterId() : null, aktion, bereich,
        code: ['einloesen','absagen'].includes(aktion) ? code : null,
      });
      if (nr !== lauf) return;
      if (!daten?.teams || !daten.wunsch) throw new Error();
      stand = daten;
      hinweis = aktion === 'helfen' ? 'Danke! Deine Anfrage liegt jetzt bei der Orga.'
        : aktion === 'zurueck' ? 'Dein Wunsch wurde zurückgezogen.' : '';
    } catch (e) {
      if (nr !== lauf) return;
      if (['einloesen','absagen'].includes(aktion)) {
        schreibt = false;
        zeichne();
        einladung.prepend(e.status === 400 ? 'Link ungültig, abgelaufen oder schon benutzt. ' : 'Verbindung fehlgeschlagen. ');
        return;
      }
      stand = null;
      hinweis = 'Stand gerade unbekannt. Bitte lade die Teams neu.';
    }
    schreibt = false;
    zeichne();
  }
  absagen.onclick = () => {
    if (!schreibt && confirm('Für dieses Wochenende absagen? Damit ist der Link verbraucht.')) laden('absagen');
  };
  form.addEventListener('zusage', () => {
    stand = null;
    schreibt = false;
    zeichne();
    laden().then(() => {
      if (!pass.hidden && document.activeElement !== $('rsvp-name')) {
        pass.scrollIntoView({ block: 'center' });
      }
    });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) laden(); });
  addEventListener('online', () => laden());
  addEventListener('hashchange', () => {
    if (['#crew','#dabei'].includes(location.hash)) laden();
  });
  const aktualisieren = document.createElement('button');
  aktualisieren.className = 'stand-laden';
  aktualisieren.textContent = 'Stand aktualisieren';
  aktualisieren.onclick = async () => {
    aktualisieren.disabled = true;
    await laden();
    aktualisieren.disabled = false;
    if (stand) info.textContent = 'Stand aktualisiert.';
  };
  $('team-link').after(aktualisieren);
  if (code) {
    $('hero-wann').textContent = 'Du bist eingeladen';
    $('hero-wann').href = '#dabei';
  }
  for (const { knopf } of zeilen.values()) {
    knopf.textContent = 'Lädt …';
    knopf.disabled = true;
  }
  laden();
}

export function initLicht() {
  const geschichten = [
    ['Nur noch fünf Minuten.', 'Der Klassiker am Lagerfeuer. Wer zuletzt geht, löscht die Glut. Feuer bleibt in der Schale.'],
    ['Wer hat mein Wasser?', 'Am besten den eigenen Namen auf die Flasche schreiben. Am zweiten Tag sehen alle Kühlboxen gleich aus.'],
    ['Die Suite mit Waldblick.', 'Schlafsack, Isomatte und Ohrstöpsel einpacken. Der Reißverschluss vom Nachbarzelt spielt um sechs sein erstes Set.'],
  ];
  const punkte = document.querySelectorAll('.camp button');
  punkte.forEach((punkt, i) => {
    punkt.onclick = () => {
      const an = punkt.getAttribute('aria-pressed') !== 'true';
      for (const p of punkte) {
        p.setAttribute('aria-pressed', String(p === punkt && an));
        p.textContent = p === punkt && an ? '−' : '+';
      }
      const [titel, text] = an ? geschichten[i] : ['Nach dem letzten Set …', 'Was liegt da noch im Gras? Tipp dich durchs Camp.'];
      $('lagertext').firstElementChild.textContent = titel;
      $('lagertext').lastElementChild.textContent = text;
    };
  });

  const knopf = $('nacht');
  const hero = $('top');
  let klicks = 0;
  let zeit;
  function licht(an) {
    hero.classList.toggle('zugabe', an);
    knopf.setAttribute('aria-pressed', String(an));
    $('zugabe').textContent = an ? 'Vernunft hat Feierabend.' : '';
  }
  knopf.onclick = () => licht(!hero.classList.contains('zugabe'));
  document.querySelector('.hero__wort').onclick = () => {
    clearTimeout(zeit);
    if (++klicks === 5) { knopf.click(); klicks = 0; }
    zeit = setTimeout(() => klicks = 0, 1800);
  };
  addEventListener('keydown', e => { if (e.key === 'Escape') licht(false); });
}
