// ============================================================
// WoodBeat — alle Inhalte der Seite an EINEM Ort.
// Texte/Zeiten hier ändern, speichern, fertig — kein HTML nötig.
//
// Zwei Regeln:
//   1. Keine Emoji in Feldern, die auf der Seite landen. Die Seite
//      ist ein gedrucktes Plakat; Emoji rendern in OS-Vollfarbe und
//      schlagen ein Loch in die Palette. Ausnahme: `ctaText` &
//      `shareText` — die gehen nach WhatsApp, nicht aufs Plakat.
//   2. Umfrage-Optionen haben einen `key`. Der `label` darf jederzeit
//      umformuliert werden, ohne dass Stimmen verrutschen. Vorher hing
//      die Stimme am Text — ein Tippfehler-Fix hat sie gelöscht.
// ============================================================

export const FESTIVAL = {
  // Steuert die Wortmarke im Kopf. Eine Zeile ändern = neues Jahr.
  jahr: 2027,
  saison: 'Sommer 2027',

  // DER TERMIN — steht noch nicht fest, wird bis Silvester verkündet.
  // Solange `datumBekannt: false`:
  //   · der Countdown zählt bis `enthuellungISO` (die Verkündung),
  //   · startISO/endISO/datumKurz werden NIRGENDS angezeigt.
  // Datum steht fest? → die drei Felder darunter ausfüllen und
  // `datumBekannt: true` setzen. Dann zählt der Countdown bis zum
  // Festival, der Kopf zeigt das Datum.
  datumBekannt: false,
  enthuellungISO: '2026-12-31T23:59+01:00',
  startISO: '2027-07-23T15:00',
  endISO: '2027-07-25T15:00',
  datumKurz: '23.–25. Juli 2027',

  abPreis: '10 €',
  locationShort: 'Auf dem Stückle',
  // Jahresmotto ergänzen, sobald es feststeht. Bis dahin läuft der Bannertext.
  jahresmotto: '',
  motto: 'Rave Culture · Love · Freedom · Friendship',
};

// Der Song hinter dem Ton-Knopf. Leer lassen = synthetischer Beat.
// Muss ein SoundCloud-Link sein, dessen Uploader Einbetten erlaubt.
export const HINTERGRUND = {
  soundcloud: 'https://soundcloud.com/sys-systolic/inf3ris-now-that-youre-not-around-4',
  titel: 'Inf3ris – Now That You’re Not Around (Systolic)',
};

export const SPOTIFY = {
  // Playlist muss in Spotify auf "öffentlich" stehen, damit Gäste sie sehen.
  playlistUrl: 'https://open.spotify.com/playlist/3hbyWrakdcD9R2bQnFN1JI',
};

// ============================================================
// DER SOUND — wofür WoodBeat steht. `selten: true` = läuft ab und zu.
// ============================================================

export const SOUND = {
  bpm: '150+',
  satz: 'Nachmittags noch Tech House im Gras, nachts am liebsten schnell und hart. Unsere Sets mischen wir selbst.',
  genres: [
    { name: 'Hardcore' },
    { name: 'Hardtechno' },
    { name: 'Hardstyle' },
    { name: 'Uptempo / Frenchcore' },
    { name: 'Hard Groove' },
    { name: 'Tech House' },
    { name: 'Drum & Bass' },
    { name: 'Psytrance', selten: true },
  ],
};

// ============================================================
// UMFRAGEN
// `multi: true` = Mehrfachauswahl. `key` ist der Speicherschlüssel
// und darf NIE geändert werden — `label` jederzeit.
// ============================================================

// Der Freitag bleibt der Schlüssel der früheren Terminwahl, unabhängig von der Zeitzone.
function wochenenden() {
  const format = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 13 }, (_, i) => {
    const fr = new Date(Date.UTC(2027, 5, 4 + 7 * i));
    const so = new Date(Date.UTC(2027, 5, 6 + 7 * i));
    const start = fr.getUTCMonth() === so.getUTCMonth() ? fr.getUTCDate() + '.' : format.format(fr);
    return { key: fr.toISOString().slice(0, 10), label: start + ' – ' + format.format(so) };
  });
}

export const UMFRAGEN = [
  {
    id: 'sound',
    frage: 'Was soll nachts laufen?',
    multi: true,
    // Keys = Speicherschlüssel. 'dnb' und 'goa' stammen aus der alten
    // Liste und bleiben, damit frühere Stimmen gültig sind.
    options: [
      { key: 'hardcore', label: 'Hardcore' },
      { key: 'hardgroove', label: 'Hard Groove' },
      { key: 'hardtechno', label: 'Hardtechno' },
      { key: 'hardstyle', label: 'Hardstyle' },
      { key: 'uptempo', label: 'Uptempo / Frenchcore' },
      { key: 'techhouse', label: 'Tech House' },
      { key: 'dnb', label: 'Drum & Bass' },
      { key: 'goa', label: 'Psytrance' },
    ],
  },
  { id: 'motto', frage: 'Welche Mottos gefallen dir für 2027?', multi: true, options: [] },
  { id: 'termin', frage: 'An welchen Wochenenden 2027 kannst du?', multi: true, options: wochenenden() },
];

export const UMFRAGEN_SHARE ='So steht die Abstimmung für WoodBeat 2027 🌲';
export const UMFRAGEN_EINLADUNG = () => FESTIVAL.datumBekannt
  ? 'WoodBeat 2027 🌲 Welche Musik und welches Motto wünscht ihr euch? Stimmt mit ab!'
  : 'WoodBeat 2027 🌲 An welchen Wochenenden könnt ihr? Stimmt auch über Musik und Motto ab. Mehrere Antworten sind möglich!';

// ============================================================
// LINE-UP — Ein leeres Namensfeld gibt den Slot für Anfragen frei.
// Der Tag ist immer der Kalendertag, auch nach Mitternacht.
// ============================================================

export const LINEUP = [
  { name: '', rolle: 'Opening', tag: 'Freitag', zeit: '20:00', genre: '' },
  { name: '', rolle: 'Nacht', tag: 'Freitag', zeit: '23:00', genre: '' },
  { name: '', rolle: 'Day-Rave', tag: 'Samstag', zeit: '16:00', genre: '' },
  { name: '', rolle: 'Main', tag: 'Samstag', zeit: '21:00', genre: '' },
  { name: '', rolle: 'Afterhour', tag: 'Sonntag', zeit: '01:00', genre: '' },
];

export const LINEUP_HINWEIS =
  'Lust aufzulegen? Such dir einen freien Slot aus und schick deinen Sound in die Gruppe. Gerne auch zu zweit als B2B.';

// ============================================================
// LAUFPLAN
// ============================================================

export const TIMETABLE = [
  {
    day: 'Freitag',
    kurz: 'Fr',
    slots: [
      { time: '15:00', title: 'Anreise & Zeltaufbau', note: 'Ankommen, Platz suchen, einrichten' },
      { time: '18:00', title: 'Grill an', note: 'Gemeinsames Abendessen' },
      { time: '20:00', title: 'Opening-Set', note: '' },
      { time: '23:00', title: 'Lagerfeuer & Chill-Beats', note: 'runterkommen, ankommen' },
    ],
  },
  {
    day: 'Samstag',
    kurz: 'Sa',
    slots: [
      { time: '10:00', title: 'Frühstück', note: 'Kaffee läuft ab 9:30' },
      { time: '14:00', title: 'Spiele & Turnier', note: 'Flunkyball, Wikingerschach' },
      { time: '16:00', title: 'Day-Rave auf dem Stückle', note: 'B2B-Sets, wer will legt auf' },
      { time: '19:00', title: 'Abendessen', note: '' },
      { time: '21:00', title: 'Main Acts', note: '' },
      { time: '01:00', title: 'Afterhour', note: 'Sonntagfrüh · leise Runde am Feuer' },
    ],
  },
  {
    day: 'Sonntag',
    kurz: 'So',
    slots: [
      { time: '10:00', title: 'Katerfrühstück', note: 'Alle helfen, alle essen' },
      { time: '12:00', title: 'Abbau & Aufräumen', note: 'Gelände so schön hinterlassen wie vorgefunden' },
      { time: '15:00', title: 'Abreise', note: 'Bis zum nächsten WoodBeat' },
    ],
  },
];

// ============================================================
// TICKETS & BAR
// ============================================================

export const TICKETS = [
  {
    // key ist der Speicherschlüssel für die Zusagen — nie ändern.
    key: 'weekend',
    name: 'Wochenendticket',
    preis: '25 €',
    einheit: 'einmalig · Fr–So',
    featured: true,
    badge: 'Empfohlen',
    includes: [
      'Camping direkt auf dem Gelände',
      'Nutzung des Kühlanhängers',
      'Eigene Getränke erlaubt',
      'Alle 3 Tage & 2 Nächte',
      'Grundversorgung Essen (Grill, Frühstück)',
    ],
  },
  {
    key: 'day',
    name: 'Tagesticket',
    preis: '10 €',
    einheit: 'pro Tag',
    featured: false,
    includes: [
      'Ein Festivaltag deiner Wahl',
      'Getränke gibt es an der Bar',
      'Keine eigenen Getränke — dafür Bar-Preise, die keinem wehtun',
    ],
  },
];

export const TICKETS_HINWEIS =
  'Den PayPal-Pool findest du auf deinem Pass, sobald die Orga ihn für dich freigibt. Wir gleichen eure Beiträge von Hand ab. Wenn du knapp bei Kasse bist, melde dich. Wir finden eine Lösung.';

export const BAR = [
  {
    kategorie: 'Cocktails',
    drinks: [
      { name: 'Cuba Libre', preis: '3 €' },
      { name: 'Aperol Spritz', preis: '3 €' },
      { name: 'Skinny Bitch', preis: '3 €' },
      { name: 'Gin Tonic', preis: '3 €' },
    ],
  },
  {
    kategorie: 'Bier',
    drinks: [{ name: 'Bier 0,33 l', preis: '2 €' }],
  },
  {
    kategorie: 'Softdrinks',
    drinks: [
      { name: 'Cola', preis: '2 €' },
      { name: 'Fanta', preis: '2 €' },
      { name: 'Sprite', preis: '2 €' },
      { name: 'Wasser', preis: '1 €' },
    ],
  },
];

// ============================================================
// WER KOMMT — öffentlich ist NUR die Zahl. Namen sieht der
// Organisator im Supabase-Dashboard, nicht die Seite.
// ============================================================

export const RSVP = {
  hinweis:
    'Öffentlich zeigen wir nur die Anzahl. Die Orga sieht deine Angaben und Helferwünsche. Auf diesem Gerät bleibt deine Zusage gespeichert, bis du sie löschst.',
};

// ============================================================
// RÜCKBLICK — Bilder kommen nach public/rueckblick/.
// Ohne Fotos lädt die Seite zum Teilen in der Gruppe ein.
// ============================================================

export const RUECKBLICK = {
  jahr: 2026,
  text: 'Danke an alle, die mit aufgebaut, gekocht, aufgelegt und am Sonntag noch Müll gesammelt haben.',
  bilder: [],
};

// ============================================================
// ANFAHRT
// ============================================================

export const ANFAHRT = {
  name: 'Unser Stückle',
  address: 'Den genauen Standort teilen wir in unserer Gruppe.',
  mapsUrl: '',
  hints: [
    { titel: 'Auto', text: 'Parken direkt am Gelände. Bildet Fahrgemeinschaften.' },
    { titel: 'Bahn', text: 'Sag rechtzeitig Bescheid, wir organisieren einen Shuttle vom Bahnhof.' },
    { titel: 'Zelt', text: 'Zelte werden auf dem Gelände aufgebaut. Anreise am besten ab Freitagnachmittag.' },
  ],
};

// ============================================================
// MITBRINGEN
// ============================================================

export const WUENSCHE = [
  { item: 'Zelt, Isomatte & Schlafsack', note: 'bringt jede:r selbst mit' },
  { item: 'Campingstuhl', note: 'Sitzplätze sind Gold wert' },
  { item: 'Kühlbox & Lieblingsgetränke', note: 'Grundversorgung ist da, Spezialwünsche selbst' },
  { item: 'Sonnencreme & Mückenspray', note: '' },
  { item: 'Taschenlampe / Stirnlampe', note: 'der Wald ist nachts dunkel' },
  { item: 'Spiele', note: 'Karten, Wikingerschach, was ihr habt' },
  { item: 'Müllbeutel', note: 'Leave no trace' },
  { item: 'Musikwünsche', note: 'ab in die Playlist' },
];

// ============================================================
// WALD-KODEX & CREW
// ============================================================

export const KODEX = [
  { regel: 'Leave no trace', text: 'Das Gelände sieht am Sonntag besser aus als am Freitag. Ohne Ausnahme.' },
  { regel: 'Respekt', text: 'Niemand wird angefasst, angemacht oder ausgelacht. Wer das nicht kann, fährt heim.' },
  { regel: 'Nachbarn', text: 'Ab 1 Uhr fährt der Bass runter. Wir wollen nächstes Jahr wiederkommen.' },
  { regel: 'Feuer', text: 'Nur in der Feuerschale, nie unbeaufsichtigt, Wasser steht daneben.' },
  { regel: 'Passt aufeinander auf', text: 'Wer zu viel hat, wird begleitet — nicht ausgelacht.' },
];

export const TEAMS = {
  aufbau: ['Aufbau', 'Zelte, Kabel und die eine Lichterkette, die gestern noch ging.'],
  bar: ['Bar & Getränke', 'Kühlanhänger einräumen, Becher füllen, Wasser nachlegen.'],
  essen: ['Küche & Grill', 'Schnippeln, grillen und am nächsten Morgen Kaffee retten.'],
  abbau: ['Abbau', 'Pfand einsammeln, Bühne abbauen, die Wiese wiederfinden.'],
};

// ============================================================
// KLEINGEDRUCKTES
// ============================================================

export const FAQ = [
  {
    q: 'Wann ist Nachtruhe?',
    a: 'Sobald der letzte DJ seinen USB-Stick wiedergefunden hat. Ab 1 Uhr drehen wir den Bass den Nachbarn zuliebe runter.',
  },
  {
    q: 'Gibt es einen Dresscode?',
    a: 'Kleidung wird grundsätzlich begrüßt. Und feste Schuhe. Die Wiese kennt keine Gnade.',
  },
  {
    q: 'Kann ich jemanden mitbringen?',
    a: 'Frag zuerst die Orga. Wir wollen neue Leute persönlich kennenlernen. Lass den Link und den Standort bitte im Freundeskreis.',
  },
  {
    q: 'Gibt es Strom und Duschen?',
    a: 'Strom fürs Nötigste ja. Ob wir eine Dusche aufstellen können, klären wir noch.',
  },
  {
    q: 'Was passiert bei Regen?',
    a: 'Wir werden nass. Zum Glück bauen wir überdachte Bereiche auf. Das Festival findet statt. Gummistiefel einpacken.',
  },
  {
    q: 'Sind Hunde erlaubt?',
    a: 'Bitte vorher fragen. Laute Musik und viele Menschen sind nicht für jeden Hund entspannt.',
  },
  {
    q: 'Ab wann kann ich anreisen?',
    a: 'Freitag ab 15:00. Früher nur nach Absprache — die Aufbau-Crew darf immer.',
  },
  {
    q: 'Wie werden die Umfragen ausgezählt?',
    a: 'Jeder Browser zählt pro Antwort einmal. Nutze zum Ändern denselben Browser auf demselben Gerät. Ein anderer Browser oder gelöschte Websitedaten können zu Doppelstimmen führen. Die Prozentzahl bezieht sich auf alle, die bei dieser Frage mindestens ein Häkchen gesetzt haben. Zusammen können es mehr als 100 % sein. Die Abstimmung ist keine Zusage.',
  },
];
