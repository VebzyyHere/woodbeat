import { FESTIVAL, LINEUP, SOUND } from './data.js';
import { teilen } from './teilen.js';

// Erst das Teilen öffnet die App-Auswahl. Es wird kein Slot reserviert.
export function initDj(dialog, liste) {
  const slot = dialog.querySelector('#dj-slot');
  const genre = dialog.querySelector('#dj-genre');
  const custom = dialog.querySelector('#dj-custom');
  const sound = dialog.querySelector('#dj-sound');
  const text = dialog.querySelector('#dj-text');
  const status = dialog.querySelector('#dj-status');
  const share = dialog.querySelector('#dj-share');
  const copy = dialog.querySelector('#dj-copy');

  LINEUP.forEach((act, i) => {
    if (!act.name.trim()) slot.add(new Option(`${act.tag}, ${act.zeit} Uhr · ${act.rolle}`, i));
  });
  for (const { name } of SOUND.genres) genre.add(new Option(name, name));
  genre.add(new Option('Andere Richtung …', ''));

  function vorschau() {
    const act = LINEUP[slot.value];
    const stil = genre.value || sound.value.trim();
    custom.hidden = !!genre.value;
    status.textContent = '';
    share.disabled = copy.disabled = !stil;
    text.value = stil
      ? `Hey zusammen! Ich würde beim WoodBeat ${FESTIVAL.jahr} gern ${stil} auflegen. Passt das für den Slot „${act.rolle}“ am ${act.tag} um ${act.zeit} Uhr?`
      : '';
  }

  liste.addEventListener('click', (e) => {
    const button = e.target.closest('[data-slot]');
    if (!button) return;
    slot.value = button.dataset.slot;
    vorschau();
    dialog.showModal();
    dialog.scrollTop = 0;
    genre.focus({ preventScroll: true });
  });
  dialog.addEventListener('input', vorschau);
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dialog.close();
  });
  if (!navigator.share) share.textContent = 'In WhatsApp öffnen';
  share.addEventListener('click', () => teilen(text.value, new URL('#programm', location.href).href));
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      status.textContent = 'Kopiert! Jetzt in der Gruppe einfügen.';
    } catch {
      text.select();
      status.textContent = 'Kopiere den markierten Text von Hand.';
    }
  });
}
