// Zapis danych. Na claude.ai: baza strony (wspólna dla telefonu i komputera). Lokalnie (localhost, plik): pamięć przeglądarki.
(function () {
  const { COLS, clean, merge } = Core;
  const maps = () => Object.fromEntries(COLS.map(c => [c, new Map()]));
  const data = maps(), server = maps();
  // Zmiany czekające na zapis: "kolekcja/id" -> {c, id, v (null = usuń), base (stan przed zmianą), ts, late, bad}
  const pending = new Map(), busy = new Set();
  const LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.github.io');
  const KEY = 'planer-posilkow', PKEY = KEY + '-czeka', MYKEY = PKEY + '-' + Math.random().toString(36).slice(2, 10); // każda karta ma własną kolejkę
  const FATAL = ['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error'];
  let db = null, tries = 0, timer = 0, localFail = false;
  const Store = window.Store = { data, ready: false, onchange() {}, onstatus() {}, put, del, start, idle: () => !pending.size && !busy.size && !localFail,
    retry() { for (const op of pending.values()) op.bad = false; clearTimeout(timer); timer = tries = 0; pump(); } };
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch {} }, keys(p) { try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(k => k.startsWith(p)); } catch { return []; } } };
  Store.ls = ls;
  const uOf = v => v?.u || 0;

  const savePending = () => (pending.size ? ls.set(MYKEY, [...pending.values()]) : ls.del(MYKEY));
  function status() {
    Store.onstatus(localFail || [...pending.values()].some(o => o.bad) ? 'fail' : tries > 0 ? 'retry' : pending.size ? 'saving' : 'ok');
  }
  function put(c, id, v) { change(c, id, { ...v, u: Date.now() }); }
  function del(c, id) { if (data[c].has(id)) change(c, id, null); }
  function change(c, id, v) {
    if (v) data[c].set(id, v); else data[c].delete(id);
    if (LOCAL) {
      localFail = !ls.set(KEY, Object.fromEntries(COLS.map(k => [k, Object.fromEntries(data[k])]))); status(); return;
    }
    const path = c + '/' + id, old = pending.get(path);
    pending.set(path, { c, id, v, base: old ? old.base : server[c].get(id) || null, ts: Date.now(), late: old?.late });
    savePending(); status(); queueMicrotask(pump);
  }
  function pump() {
    if (db && !timer) for (const [path, op] of pending) {
      if (busy.size >= 3) break;
      if (!busy.has(path) && !op.bad) write(path, op);
    }
    status();
  }
  async function write(path, op) {
    busy.add(path);
    try {
      const ref = db.doc(path);
      // Zmiana, która czekała na internet: najpierw sprawdź, co w tym czasie zapisało drugie urządzenie.
      let now = server[op.c].get(op.id) || null;
      if (op.late) { const s = await ref.get(); now = (s.exists && clean[op.c](s.data(), op.id)) || null; }
      const clash = uOf(now) !== uOf(op.base) && !(op.v && now && uOf(now) === uOf(op.v));
      const v = clash ? merge(op.c, op.base, op.v, now, op.ts) : op.v;
      if (v !== now) await (v ? ref.set(JSON.parse(JSON.stringify(v))) : ref.delete());
      if (v) server[op.c].set(op.id, v); else server[op.c].delete(op.id);
      const next = pending.get(path);
      if (next === op) pending.delete(path); else if (next) next.base = op.v;
      if (clash) { rebuild(op.c); Store.onchange(); }
      tries = 0; savePending();
    } catch (e) {
      console.warn('zapis', e && e.code);
      const next = pending.get(path) || op;
      next.late = true;
      if (FATAL.includes(e && e.code)) op.bad = true;
      else if (!timer) { tries++; timer = setTimeout(() => { timer = 0; pump(); }, Math.min(30000, 1000 * 2 ** tries) * (0.7 + Math.random() * 0.6)); }
      savePending();
    }
    busy.delete(path); pump();
  }
  function rebuild(c) {
    data[c].clear();
    for (const [id, v] of server[c]) data[c].set(id, v);
    for (const op of pending.values()) if (op.c === c) { if (op.v) data[c].set(op.id, op.v); else data[c].delete(op.id); }
  }
  function loadLocal() {
    const j = ls.get(KEY) || {};
    for (const c of COLS) { data[c].clear(); for (const [id, x] of Object.entries(j[c] || {})) { const v = clean[c](x, id); if (v) data[c].set(id, v); } }
  }
  // Zmiany, które nie zdążyły się zapisać poprzednim razem, także z innych kart.
  function restoreQueue() {
    const keys = ls.keys(PKEY).filter(k => k !== MYKEY), ops = keys.flatMap(k => ls.get(k) || []).filter(o => o && COLS.includes(o.c) && typeof o.id === 'string').sort((a, b) => a.ts - b.ts);
    for (const o of ops) {
      const path = o.c + '/' + o.id, v = o.v ? clean[o.c](o.v, o.id) : null, base = o.base ? clean[o.c](o.base, o.id) : null, was = pending.get(path);
      if (o.v && !v) continue;
      pending.set(path, was ? { ...was, v: merge(o.c, base, v, was.v, o.ts), ts: o.ts } : { c: o.c, id: o.id, v, base, ts: o.ts, late: true });
    }
    if (!pending.size || savePending()) keys.forEach(ls.del);
  }
  async function start(onProblem) {
    if (LOCAL) {
      loadLocal(); Store.ready = true; Store.local = true; Store.onchange(); status();
      addEventListener('storage', e => { if (e.key === KEY) { loadLocal(); Store.onchange(); } });
      return;
    }
    const slow = setTimeout(() => onProblem('Nie mogę jeszcze połączyć się z Twoimi danymi. Sprawdź internet i czy jesteś zalogowana w Claude. Próbuję dalej.'), 10000);
    for (let i = 0; !window.claude?.use && i < 50; i++) await new Promise(r => setTimeout(r, 200));
    db = window.claude?.use ? await window.claude.use('db') : null;
    if (!db) { clearTimeout(slow); onProblem('Nie mogę otworzyć Twoich danych. Zaloguj się w Claude i odśwież stronę.'); return; }
    const fresh = new Set();
    for (const c of COLS) db.collection(c).onSnapshot(s => {
      server[c].clear();
      for (const d of s.docs) { const v = clean[c](d.data(), d.id); if (v) server[c].set(d.id, v); }
      rebuild(c);
      if (!s.metadata.fromCache && !fresh.has(c)) {
        fresh.add(c);
        if (fresh.size === COLS.length) { clearTimeout(slow); onProblem(null); restoreQueue(); COLS.forEach(rebuild); Store.ready = true; pump(); }
      }
      Store.onchange();
    }, e => { clearTimeout(slow); console.warn('odczyt', e && e.code); Store.ready = false; onProblem('Połączenie z danymi zostało przerwane. Odśwież stronę, żeby dalej wprowadzać zmiany.'); });
    addEventListener('online', () => { clearTimeout(timer); timer = 0; pump(); });
  }
})();
