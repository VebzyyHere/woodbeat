import { anfrage } from './team-api.js';
import { getVoterId } from './live.js';

export async function mottosLaden() {
  const liste = await anfrage('/rest/v1/rpc/wb_mottos', {});
  if (!Array.isArray(liste) || liste.some(m => !/^[a-f0-9-]{36}$/i.test(m?.key) || typeof m.label !== 'string')) {
    throw new Error('Ungültige Motto-Liste');
  }
  return liste;
}

export function mottoFormular(aktualisieren, token) {
  const form = document.createElement('form');
  form.className = token ? 'werkzeug' : 'motto-form';
  form.method = 'post';
  const feld = document.createElement('input');
  feld.placeholder = 'Deine Motto-Idee';
  feld.setAttribute('aria-label', 'Neues Motto');
  feld.maxLength = 70;
  feld.required = true;
  feld.pattern = '.*\\S.*';
  const senden = document.createElement('button');
  senden.textContent = token ? 'Motto hinzufügen' : 'Motto vorschlagen';
  if (!token) senden.className = 'knopf knopf--rand';
  const info = document.createElement('p');
  info.setAttribute('role','status');
  info.textContent = token ? 'Jedes Motto erscheint sofort in der Abstimmung.' :
    'Sofort öffentlich · bis zu drei Vorschläge pro Browser';
  form.append(feld,senden,info);
  form.onsubmit = async e => {
    e.preventDefault();
    if (senden.disabled) return;
    senden.disabled = feld.disabled = true;
    info.textContent = 'Wird veröffentlicht …';
    try {
      await anfrage('/rest/v1/rpc/wb_vorschlag', {
        idee: feld.value.trim(), geraet_id: token ? null : getVoterId(),
      }, token);
      feld.value = '';
      info.textContent = 'Motto veröffentlicht.';
      await aktualisieren();
    } catch (fehler) {
      info.textContent = fehler.status === 409 ? 'Dieses Motto steht schon zur Wahl.' :
        fehler.status === 429 ? 'Du hast schon drei Mottos vorgeschlagen.' :
        'Veröffentlichung nicht bestätigt. Bitte prüfe die Liste und versuche es erneut.';
    } finally {
      senden.disabled = feld.disabled = false;
    }
  };
  return form;
}

export function mottoVerwaltung(liste, token) {
  const titel = document.createElement('h2');
  titel.className = 'disp';
  titel.textContent = 'Motto-Abstimmung';
  const eintraege = document.createElement('div');
  eintraege.textContent = 'Vorschläge werden geladen …';
  let nr = 0;
  async function laden() {
    const id = ++nr;
    try {
      const ideen = await mottosLaden();
      if (id !== nr) return;
      eintraege.textContent = ideen.length ? '' : 'Noch keine Vorschläge.';
      for (const idee of ideen) {
        const zeile = document.createElement('article');
        const text = document.createElement('div');
        text.textContent = idee.label;
        const weg = document.createElement('button');
        weg.textContent = 'Entfernen';
        weg.onclick = async () => {
          if (!confirm('„' + idee.label + '“ mit allen Stimmen entfernen?')) return;
          weg.disabled = true;
          try {
            await anfrage('/rest/v1/rpc/wb_motto_entfernen', { ziel: idee.key }, token);
            await laden();
          } catch {
            weg.disabled = false;
            weg.textContent = 'Erneut entfernen';
          }
        };
        zeile.append(text,weg);
        eintraege.append(zeile);
      }
    } catch {
      if (id === nr) eintraege.textContent = 'Vorschläge konnten nicht geladen werden. Bitte aktualisieren.';
    }
  }
  liste.append(titel,mottoFormular(laden,token),eintraege);
  laden();
}
