import { SUPABASE } from './config-live.js';

// Orga-Sitzungen bleiben ausschließlich im Arbeitsspeicher der Orga-Seite.
export async function anfrage(pfad, daten, token) {
  const res = await fetch(SUPABASE.url + pfad, {
    method: 'POST',
    headers: {
      apikey: SUPABASE.key,
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(daten),
    signal: AbortSignal.timeout(9000),
    cache: 'no-store',
  });
  if (!res.ok) throw Object.assign(new Error('Anfrage fehlgeschlagen'), { status: res.status });
  if (res.status === 204) return null;
  return res.json();
}
