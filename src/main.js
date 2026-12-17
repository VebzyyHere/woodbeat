import '@fontsource/anton/latin-400.css';
import '@fontsource/caveat-brush/latin-400.css';
import '@fontsource-variable/familjen-grotesk/wght.css';
import '@fontsource-variable/martian-mono/standard.css';
import './style.css';
import './wochenende.css';
import './festival.css';
import { planLaden } from './festival.js';
import { initPass, initLicht } from './wochenende.js';

import { initDj } from './dj.js';
import { FESTIVAL, HINTERGRUND, RSVP, UMFRAGEN_EINLADUNG } from './data.js';
import { initCountdown, phase } from './countdown.js';
import { auszaehlungAlsText, initPolls } from './polls.js';
import { initRsvp } from './rsvp.js';
import { initAudio } from './audio.js';
import { teilen } from './teilen.js';
import { reducedMotion } from './register.js';
import {
  renderBar, renderFaq, renderKodex, renderLageplan, renderLaufplan, renderLineup,
  renderMitbringen, renderPlaylist, renderSound, renderTickets, ticketKnoepfeVerbinden,
} from './sections.js';

const $ = (wahl) => document.querySelector(wahl);

// ---------- Kopf & Datum ----------

// Die Navigation und der Sound-Schalter bleiben auch bei langsamer Datenbank direkt nutzbar.
initMenue();
initNavZustand();
initLicht();
initAudio($('#ton'), $('#ton-label'), HINTERGRUND.soundcloud);
planLaden().catch(() => { $('#bar-status').hidden = false; }).then(start);

function start() {
  const datumSteht = FESTIVAL.datumBekannt;
  $('#hero-wann').textContent = datumSteht ? FESTIVAL.datumKurz : FESTIVAL.saison;
  $('#motto').textContent = FESTIVAL.jahresmotto
    ? `Unser Motto für ${FESTIVAL.jahr} ist „${FESTIVAL.jahresmotto}“.`
    : `Das Motto für ${FESTIVAL.jahr} ist noch offen. Unter „Abstimmen“ könnt ihr eigene Mottos vorschlagen und eure Favoriten wählen.`;
  function zeigeTermin(stand) {
    const offen = stand === 'offen';
    const texte = {
      offen: `Im ${FESTIVAL.saison} ist es wieder so weit. Das genaue Wochenende verraten wir bis Silvester.`,
      verkuendet: `Wir sehen uns im ${FESTIVAL.saison}. Welches Wochenende, erfahrt ihr in der Gruppe.`,
      vor: `${FESTIVAL.datumKurz} auf dem Stückle. Sag uns Bescheid, ob du dabei bist!`,
      live: 'Was läuft gerade? Im Zeitplan ist der aktuelle Programmpunkt markiert.',
      nach: 'Danke fürs Aufbauen, Auflegen, Mittanzen und Aufräumen!',
    };
    $('#datum-intro').textContent = texte[stand];
    $('#dabei-zeile').textContent = [
      datumSteht ? FESTIVAL.datumKurz : FESTIVAL.saison,
      offen && 'Datum folgt bis Silvester',
      FESTIVAL.locationShort,
    ].filter(Boolean).join(' · ');
  }

  $('#ab-preis').textContent = `${FESTIVAL.abPreis}.`;

  baueBand();

  initCountdown($('.uhr'), zeigeTermin);

  // ---------- Sektionen ----------

  initPolls({ umfragen: $('#umfragen'), modus: $('#abstimmen-modus') });
  const umfrageLink = new URL('./#abstimmen', location.href).href;
  $('#umfrage-teilen').onclick = () => teilen(UMFRAGEN_EINLADUNG(), umfrageLink);
  $('#abstimmen-teilen').onclick = () => teilen(auszaehlungAlsText(), umfrageLink);

  renderSound($('#sound-bpm'), $('#sound-satz'), $('#sound-liste'));
  renderLineup($('#lineup-liste'), $('#lineup-hinweis'));
  initDj($('#dj'), $('#lineup-liste'));
  renderLaufplan($('#tag-reiter'), $('#lauf-liste'));
  renderPlaylist($('#spotify'));
  renderTickets($('#tickets-liste'), $('#tickets-hinweis'));
  renderBar($('#bar-liste'));
  renderLageplan($('#lageplan-ort'), $('#lageplan-hinweise'));
  renderMitbringen($('#pack-liste'), $('#pack-stand'));
  renderKodex($('#kodex-liste'));
  renderFaq($('#faq-liste'));

  $('#rsvp-hinweis').textContent = RSVP.hinweis;
  const waehleTicket = initRsvp({
    form: $('#rsvp-form'),
    zaehler: $('#rsvp-zaehler'),
    aufteilung: $('#rsvp-aufteilung'),
    ticketWahl: $('#rsvp-ticket'),
    name: $('#rsvp-name'),
    notiz: $('#rsvp-notiz'),
    senden: $('#rsvp-senden'),
    loeschen: $('#rsvp-loeschen'),
    status: $('#rsvp-status'),
  });
  ticketKnoepfeVerbinden(waehleTicket);
  initPass();

  // Verhindert zwei gleichzeitig laufende Tonquellen beim Wechsel zur Playlist.
  $('#spotify').addEventListener('click', (e) => {
    const ton = $('#ton');
    if (e.target.closest('button, a') && ton.getAttribute('aria-pressed') === 'true') ton.click();
  }, true);
  if (HINTERGRUND.soundcloud) {
    const link = $('#song-link');
    link.href = HINTERGRUND.soundcloud;
    link.textContent = `Hintergrund-Song: ${HINTERGRUND.titel} ↗`;
    link.hidden = false;
  }
  initRevealErsatz();
  if (!reducedMotion) {
    const funken = $('.funken');
    for (let i = 0; i < 38; i++) {
      const licht = document.createElement('i');
      licht.style.left = `${Math.random() * 100}%`;
      licht.style.top = `${55 + Math.random() * 45}%`;
      licht.style.animationDuration = `${5 + Math.random() * 8}s`;
      licht.style.animationDelay = `${-Math.random() * 13}s`;
      funken.append(licht);
    }
    new IntersectionObserver(([e]) => funken.hidden = !e.isIntersecting).observe($('#top'));
  }

  // Während des Festivals ist der Laufplan das Wichtigste — direkt hin.
  const ziel = location.hash ? document.getElementById(location.hash.slice(1)) : null;
  if (ziel && !document.activeElement?.matches('input,button,select,textarea')) {
    ziel.scrollIntoView({ behavior:'instant' });
  } else if (phase() === 'live' && !location.hash) {
    document.getElementById('zeitplan')?.scrollIntoView();
  }
}

// ============================================================
// Bausteine
// ============================================================

/** Auch ein kurzes Motto füllt das Band beim Scrollen. */
function baueBand() {
  const spur = $('#band-spur');
  const teile = (FESTIVAL.jahresmotto || FESTIVAL.motto).split('·').map((s) => s.trim());
  for (let runde = 0; runde < Math.max(4, Math.ceil(16 / teile.length)); runde++) {
    for (const teil of teile) {
      const wort = document.createElement('span');
      wort.textContent = teil;
      const stern = document.createElement('span');
      stern.className = 'band__stern';

      spur.append(wort, stern);
    }
  }
}

/** Mobil: die Links liegen in einem Vollbild-Menü. */
function initMenue() {
  const knopf = $('#menue-knopf');
  const nav = $('.nav');
  const setze = (offen) => {
    nav.toggleAttribute('data-offen', offen);
    knopf.setAttribute('aria-expanded', String(offen));
    knopf.querySelector('.nav__menue-text').textContent = offen ? 'Zu' : 'Menü';
    document.documentElement.classList.toggle('menue-offen', offen);
    if (offen) nav.querySelector('.nav__links a').focus({ preventScroll: true });
  };
  matchMedia('(min-width: 1000px)').addEventListener('change', () => setze(false));
  nav.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !nav.contains(e.relatedTarget)) setze(false);
  });
  knopf.addEventListener('click', () => setze(!nav.hasAttribute('data-offen')));
  for (const link of nav.querySelectorAll('.nav__links a, .nav__dabei, .nav__marke')) {
    link.addEventListener('click', () => setze(false));
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.hasAttribute('data-offen')) {
      setze(false);
      knopf.focus();
    }
  });
}

/**
 * Die Navigation erhält beim Scrollen einen Hintergrund und der Link der
 * Sektion im Bild wird markiert.
 */
function initNavZustand() {
  const nav = $('.nav');
  new IntersectionObserver(([e]) => nav.toggleAttribute('data-fest', !e.isIntersecting), {
    rootMargin: '-12px 0px 0px 0px',
  }).observe($('.nav-start'));

  const links = new Map(
    [...document.querySelectorAll('.nav__links a')].map((a) => [a.getAttribute('href').slice(1), a]),
  );
  // Beobachte nur Hauptabschnitte. Prozentuale rootMargin-Werte beziehen
  // sich auch vertikal auf die Breite und versagen im Querformat.
  let beobachter;
  function beobachten() {
    beobachter?.disconnect();
    const linie = Math.round(innerHeight * 0.35);
    beobachter = new IntersectionObserver((eintraege) => {
      for (const e of eintraege) {
        if (!e.isIntersecting) continue;
        for (const a of links.values()) a.removeAttribute('aria-current');
        links.get(e.target.id)?.setAttribute('aria-current', 'location');
      }
    }, { rootMargin: `-${linie}px 0px -${innerHeight - linie - 1}px 0px` });
    for (const bereich of document.querySelectorAll('#top,main > section')) beobachter.observe(bereich);
  }
  beobachten();
  addEventListener('resize', beobachten);
}

/**
 * Browser ohne Scroll-Timelines (Firefox, ältere Safari) bekommen
 * dieselben Einblendungen per IntersectionObserver — einmalig statt
 * scroll-synchron, aber nie unsichtbarer Inhalt.
 */
function initRevealErsatz() {
  if (CSS.supports('animation-timeline: view()') || reducedMotion) return;
  document.documentElement.classList.add('ohne-timeline');
  const beobachter = new IntersectionObserver((eintraege) => {
    for (const e of eintraege) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('ist-da');
      beobachter.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const k of document.querySelectorAll('.auf, .dehnen, .kippen')) beobachter.observe(k);
}
