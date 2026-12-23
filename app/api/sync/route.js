import { createHash } from 'node:crypto';

/**
 * Online backup without an account: the phone sends its whole "carnet"
 * under a random sync code. The code is never stored: only its SHA-256.
 * Storage: Netlify Blobs in production, a temp file while developing.
 */

export const dynamic = 'force-dynamic';

const MAX_BYTES = 1_500_000;
const CODE = /^[A-HJ-NP-Z2-9]{16}$/;

async function localStore() {
  const [{ promises: fs }, path, os] = await Promise.all([import('node:fs'), import('node:path'), import('node:os')]);
  const dir = path.join(os.tmpdir(), 'chocolate-sync');
  await fs.mkdir(dir, { recursive: true });
  return {
    get: async (key) => {
      try {
        return JSON.parse(await fs.readFile(path.join(dir, `${key}.json`), 'utf8'));
      } catch {
        return null;
      }
    },
    set: (key, value) => fs.writeFile(path.join(dir, `${key}.json`), JSON.stringify(value)),
  };
}

async function openStore() {
  try {
    const { getStore } = await import('@netlify/blobs');
    // Strong consistency: a device must read what another one wrote a second
    // ago, otherwise its push would overwrite it with a stale copy
    const store = getStore({ name: 'carnets', consistency: 'strong' });
    return { get: (key) => store.get(key, { type: 'json' }), set: (key, value) => store.setJSON(key, value) };
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') return localStore();
    throw error;
  }
}

// The store must never keep the phone waiting until the platform kills
// the request (30 s): give up early and say so
const STORE_TIMEOUT_MS = 8000;
const within = (promise) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('stockage_lent')), STORE_TIMEOUT_MS))]);

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request) {
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return json({ error: 'trop_gros' }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'requete_invalide' }, 400);
  }
  const code = String(body?.code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!CODE.test(code)) return json({ error: 'code_invalide' }, 400);
  const key = createHash('sha256').update(code).digest('hex');

  try {
    const store = await openStore();
    if (body.action === 'pull') {
      return json({ data: (await within(store.get(key))) ?? null });
    }
    if (body.action === 'push') {
      if (!body.data || !Array.isArray(body.data.seances)) return json({ error: 'donnees_invalides' }, 400);
      await within(store.set(key, body.data));
      return json({ ok: true });
    }
    return json({ error: 'action_inconnue' }, 400);
  } catch (error) {
    return json({ error: error?.message === 'stockage_lent' ? 'stockage_lent' : 'stockage_indisponible' }, 503);
  }
}
