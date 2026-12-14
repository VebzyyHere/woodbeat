import { TEAMS } from './data.js';
import { cent, euro, inhalt, tage, sortiere } from './plan.js';

const abschnitte = {
  bar: {
    titel: 'Getränkekarte', neu: 'Getränk hinzufügen',
    hinweis: 'Preise in Euro, zum Beispiel 2,50. Gleiche Kategorien erscheinen gemeinsam auf der Karte.',
    felder: [
      ['name','Getränk'], ['kategorie','Kategorie'], ['cent','Preis in €'],
    ],
  },
  festival: {
    titel: 'Festival', hinweis: 'Lasst den Freitag leer, solange das Wochenende offen ist. Mit dem Datum startet der Countdown zum Festival und das Tippspiel endet.',
    felder: [['datum','Freitag im Jahr 2027','date'], ['motto','Jahresmotto'], ['info','Aktuelle Info für Gäste','textarea',320]],
  },
  programm: {
    titel: 'Programm & DJs', neu: 'Programmpunkt hinzufügen',
    hinweis: 'Tragt immer den Kalendertag ein. Zeiten vor 6 Uhr stehen im Zeitplan beim Vorabend. Mit einer Slot-Bezeichnung erscheint der Termin im Line-up. Ein Künstlername bestätigt den Slot.',
    felder: [
      ['tag','Tag',tage], ['zeit','Uhrzeit','time'], ['titel','Programmpunkt'], ['notiz','Hinweis','text',140],
      ['rolle','DJ-Slot, z. B. Opening'], ['name','Künstlername'], ['genre','Musikrichtung'],
      ['track','Lieblingstrack'], ['bio','Steckbrief','textarea',240],
    ],
  },
  chronik: {
    titel: 'Rückblick', neu: 'Jahr hinzufügen',
    hinweis: 'Pro Jahr eine Erinnerung oder ein Motto. Veröffentlicht nur Geschichten, mit denen alle Beteiligten einverstanden sind.',
    felder: [['jahr','Jahr',Array.from({ length:7 },(_,i)=>String(2021+i))], ['titel','Titel'], ['text','Erinnerung','textarea',600]],
  },
  dienste: {
    titel: 'Helferschichten', hinweis: 'Tragt pro Team eine Uhrzeit oder ein Zeitfenster ein. Die Angaben sehen alle Gäste. Die Einteilung bestätigt ihr unter Teams.',
    felder: [['zeit','Wann?']],
  },
  kasse: {
    titel: 'Kasse', neu: 'Buchung hinzufügen',
    hinweis: 'Bestätigte Tickets zählen automatisch als Einnahmen. Trage hier weitere Einnahmen und Ausgaben ein. Die Übersicht dient eurer Planung.',
    felder: [['art','Buchung',['Ausgabe','Einnahme']], ['name','Bezeichnung'], ['cent','Betrag in €']],
  },
};

const el = (typ, text, klasse) => {
  const x = document.createElement(typ);
  if (text) x.textContent = text;
  if (klasse) x.className = klasse;
  return x;
};
function button(text, klick) {
  const b = el('button', text);
  b.type = 'button';
  b.onclick = klick;
  return b;
}

export function editor(liste, teil, stand, lade, bezahlt) {
  const def = abschnitte[teil];
  const privat = teil === 'kasse';
  const form = el('form', '', 'editor editor--' + teil);
  form.method = 'post';
  const rand = el('div', '', 'editor__rand');
  const status = el('p');
  status.setAttribute('role','status');
  const speichern = el('button', privat ? 'Kasse speichern' : 'Veröffentlichen');
  speichern.type = 'submit';
  speichern.disabled = true;
  const bilanz = el('p', '', 'saldo');
  const zeilen = el('div', '', 'editor__zeilen');
  const kopf = el('div', '', 'editor__kopf');
  kopf.append(el('h2', def.titel, 'disp'), el('p', def.hinweis));
  if (privat) kopf.append(bilanz);
  form.append(kopf,zeilen);
  const aenderung = () => {
    form.dataset.offen = 'ja';
    speichern.disabled = false;
    status.textContent = 'Noch nicht gespeichert';
    if (privat) berechne();
  };
  function berechne() {
    let plus = bezahlt, minus = 0;
    for (const z of zeilen.children) {
      const betrag = cent(z.querySelector('[name=cent]').value) || 0;
      if (z.querySelector('[name=art]').value === 'Ausgabe') minus += betrag;
      else plus += betrag;
    }
    bilanz.textContent = 'Einnahmen ' + euro(plus) + ' · Ausgaben ' + euro(minus) + ' · Saldo ' + euro(plus - minus);
  }
  function zeile(daten) {
    const plan = teil === 'programm';
    const z = el(plan ? 'details' : 'div', '', 'editor__zeile');
    const inhalt = el('div', '', 'editor__felder');
    const titel = el('summary');
    if (plan) {
      z.append(titel);
      z.open = !daten.titel;
    }
    if (daten.team) {
      z.dataset.team = daten.team;
      inhalt.append(el('strong',TEAMS[daten.team][0]));
    }
    const felder = {};
    for (const [key,label,typ,max=70] of def.felder) {
      const l = el('label',label);
      const feld = el(Array.isArray(typ) ? 'select' : typ === 'textarea' ? 'textarea' : 'input');
      feld.name = key;
      if (Array.isArray(typ)) {
        for (const option of typ) feld.add(new Option(option,option));
      } else {
        if (feld.tagName === 'INPUT') feld.type = typ || 'text';
        feld.maxLength = max;
      }
      if (key === 'cent') {
        feld.inputMode = 'decimal';
        feld.placeholder = '0,00';
        feld.value = daten.cent == null ? '' : (daten.cent / 100).toFixed(2).replace('.',',');
      } else if (daten[key] != null) feld.value = daten[key];
      if (key === 'datum') {
        feld.min = '2027-01-01';
        feld.max = '2027-12-31';
        feld.step = 7;
      }
      feld.required = !['festival','dienste'].includes(teil) && (!plan || ['zeit','titel','tag'].includes(key));
      feld.addEventListener('input', () => feld.setCustomValidity(''));
      feld.oninvalid = () => { if (plan) z.open = true; };
      l.append(feld);
      inhalt.append(l);
      felder[key] = feld;
    }
    if (plan) {
      const aktualisiere = () => {
        titel.textContent = [felder.tag.value,felder.zeit.value,felder.titel.value || 'Neuer Punkt',felder.name.value].filter(Boolean).join(' · ');
      };
      aktualisiere();
      z.addEventListener('input',aktualisiere);
    }
    if (def.neu) {
      const entfernen = button('Entfernen', () => {
        if (!confirm('Diesen Eintrag aus dem Entwurf entfernen?')) return;
        z.remove();
        aenderung();
      });
      entfernen.className = 'entfernen';
      inhalt.append(entfernen);
    }
    z.append(inhalt);
    zeilen.append(z);
    return z;
  }
  for (const daten of inhalt(stand.redaktion,teil)) zeile(daten);
  if (def.neu) form.append(button('+ ' + def.neu, () => {
    const z = zeile({});
    aenderung();
    z.querySelector('input,select').focus();
  }));
  if (privat) berechne();
  const publikum = privat ? 'Nur für die Orga' : 'Öffentlich sichtbar. Keine privaten Daten eintragen.';
  rand.append(el('p',publikum),status,speichern);
  form.append(rand);
  form.oninput = aenderung;
  form.onsubmit = async e => {
    e.preventDefault();
    const daten = [];
    for (const z of zeilen.children) {
      const eintrag = z.dataset.team ? { team:z.dataset.team } : {};
      for (const f of z.querySelectorAll('[name]')) {
        const betrag = f.name === 'cent';
        const wert = betrag ? cent(f.value) : f.value.trim();
        if (betrag && (wert === null || (!privat && wert > 99999))) {
          f.setCustomValidity(privat ? 'Bitte einen Betrag mit höchstens zwei Nachkommastellen eintragen.' : 'Bitte einen Preis von 0 bis 999,99 € eintragen.');
        } else if (f.required && wert === '') f.setCustomValidity('Bitte ausfüllen.');
        if (!f.reportValidity()) return;
        eintrag[f.name] = wert;
      }
      daten.push(eintrag);
    }
    if (teil === 'bar' && !daten.length) { status.textContent = 'Mindestens ein Getränk eintragen.'; return; }
    if (teil === 'programm') {
      daten.sort(sortiere);
      const termine = new Set(daten.map(d => d.tag+d.zeit));
      if (termine.size < daten.length || new Set(daten.map(d => d.tag)).size < 3) {
        status.textContent = 'Jeder Tag braucht einen Eintrag. Keine doppelte Uhrzeit pro Tag.'; return;
      }
      if (daten.some(d => d.name && !d.rolle)) { status.textContent = 'Zum Künstlernamen fehlt die DJ-Slot-Bezeichnung.'; return; }
      if (daten.some(d => d.tag === 'Freitag' && d.zeit < '06:00')) { status.textContent = 'Am Freitag geht es frühestens um 6 Uhr los.'; return; }
    }
    if (teil === 'chronik' && (!daten.length || new Set(daten.map(d=>d.jahr)).size < daten.length)) {
      status.textContent = 'Bitte mindestens ein Jahr eintragen und jedes Jahr nur einmal verwenden.'; return;
    }
    if (!privat && !confirm(def.titel + ' jetzt für alle Gäste veröffentlichen?')) return;
    const ok = await lade('speichern',null,JSON.stringify({bereich:teil,daten}),String(stand.redaktion[teil].version));
    if (!ok) status.textContent = document.getElementById('meldung').textContent;
  };
  liste.append(form);
}

export function rechte(liste,stand,lade) {
  const form = el('form','','werkzeug');
  form.method = 'post';
  const mail = el('input');
  mail.type = 'email';
  mail.placeholder = 'E-Mail der Orga-Person';
  mail.required = true;
  mail.maxLength = 254;
  mail.setAttribute('aria-label',mail.placeholder);
  const erlauben = el('button','Zugang erlauben');
  form.append(mail,erlauben);
  form.onsubmit = e => {
    e.preventDefault();
    if (confirm(mail.value + ' darf alle Gästedaten und die Kasse sehen und Änderungen veröffentlichen. Freischalten?')) lade('zugang',null,mail.value);
  };
  liste.append(el('p','Nur vertrauenswürdige Orga-Mitglieder freischalten. Schicke ihnen anschließend den Orga-Link persönlich. Sie wählen beim ersten Besuch „Erster Zugang“.'),form);
  for (const person of stand.zugang) {
    const z = el('article');
    const kopf = el('div');
    kopf.append(el('strong',person.email),el('p',(person.verwaltung ? 'Verwaltung · ' : '') + (person.aktiv ? 'Konto bestätigt' : 'Registrierung offen')));
    z.append(kopf);
    if (!person.verwaltung) z.append(button('Zugang entziehen', () => {
      if (confirm(person.email + ' den Zugang entziehen?')) lade('sperren',null,person.email);
    }));
    liste.append(z);
  }
}
