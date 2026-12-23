(function () {
  const C = Core, { CATS, DEPTS, money, num, raw, qty, portions, plural, addDays, monday, monthRange, range, dt, parseNum } = C;
  const D = Store.data, ls = Store.ls;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => C.iso(new Date());
  const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  const cat = id => CATS.find(c => c.id === id);
  const df = (o) => { const f = new Intl.DateTimeFormat('pl-PL', o); return s => f.format(dt(s)); };
  const dLong = df({ weekday: 'long', day: 'numeric', month: 'long' }), dWk = df({ weekday: 'short' }), dShort = df({ day: 'numeric', month: 'short' }), dNum = df({ day: 'numeric', month: 'numeric', year: 'numeric' });
  const mName = s => { const t = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' }).format(dt(s)); return t[0].toUpperCase() + t.slice(1); };
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const span = (a, b) => (a === b ? dShort(a) : a.slice(0, 7) === b.slice(0, 7) ? `${dt(a).getDate()}–${dShort(b)}` : `${dShort(a)} – ${dShort(b)}`);
  const wide = matchMedia('(min-width:900px)');
  const REASON = { price: 'brak ceny', unit: 'nie da się przeliczyć jednostki', gone: 'produkt usunięty' };
  const mealsWord = n => `${n} ${plural(n, 'posiłek', 'posiłki', 'posiłków')}`;

  const saved = ls.get('planer-widok') || {};
  const ui = { tab: 'plan', date: today(), view: saved.view || (wide.matches ? 'month' : 'day'), rq: '', rcat: '', pq: '', psort: saved.psort || 'name',
    sview: saved.sview || 'week', sdate: today(), from: C.isDate(saved.from) ? saved.from : today(), to: C.isDate(saved.to) ? saved.to : addDays(today(), 6) };
  if (ui.to < ui.from) ui.to = ui.from;
  const keepUi = () => ls.set('planer-widok', { view: ui.view, psort: ui.psort, sview: ui.sview, from: ui.from, to: ui.to });

  // ---- dane pomocnicze ----
  const dayMeals = d => D.days.get(d)?.meals.filter(m => D.recipes.has(m.rid)) || [];
  const mealsIn = (a, b) => { const out = []; for (const [d, x] of D.days) if (d >= a && d <= b) for (const m of x.meals) if (D.recipes.has(m.rid)) out.push({ ...m, date: d }); return out; };
  const saveDay = (d, meals) => (meals.length ? Store.put('days', d, { meals }) : Store.del('days', d));
  const emptyList = () => ({ items: {}, manual: [] });
  const getList = k => structuredClone(D.lists.get(k) || emptyList());
  const saveList = (k, l) => {
    for (const [id, s] of Object.entries(l.items)) if (!s.bought && !s.home) delete l.items[id];
    Object.keys(l.items).length || l.manual.length ? Store.put('lists', k, l) : Store.del('lists', k);
  };
  const shopFor = (a, b) => C.computeList(C.buildNeeds(mealsIn(a, b), D.recipes, D.products), D.lists.get(a + '_' + b), D.products);
  const usesProduct = pid => [...D.recipes].filter(([, r]) => r.ingredients.some(i => i.pid === pid));
  const usesRecipe = rid => { const out = []; for (const [d, x] of D.days) for (const m of x.meals) if (m.rid === rid) out.push(d); return out.sort(); };
  const byName = (a, b) => a[1].name.localeCompare(b[1].name, 'pl');
  const norm = s => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const priceText = p => (p.price === null ? 'brak ceny' : `${money(p.price)} / ${C.packLabel(p)}`);
  const missText = list => list.map(m => `${m.name} (${REASON[m.reason]})`).join(', ');
  const warnBox = list => (list.length ? `<div class="warn"><b>Suma jest niepełna.</b> Nie policzono: ${esc(missText(list))}.</div>` : '');

  // ---- okna ----
  let closedAt = -1e9;
  document.addEventListener('click', e => { if (e.isTrusted && e.detail > 0 && performance.now() - closedAt < 350 && !e.target.closest('dialog, #toast')) { e.preventDefault(); e.stopPropagation(); } }, true);
  function sheet(title, body, foot, opt = {}) {
    const d = document.createElement('dialog');
    d.innerHTML = `<header><h2>${esc(title)}</h2><button class="ico" data-close aria-label="Zamknij">×</button></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
    d.setAttribute('aria-label', title); if (opt.cls) d.className = opt.cls;
    if (opt.enter) d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox],[type=date])')) { e.preventDefault(); if (!e.repeat) $('footer .pri', d).click(); } });
    d.tryClose = async () => { if (!opt.dirty || !opt.dirty() || await ask('Porzucić zmiany?', '<p>Wpisane zmiany nie zostały zapisane.</p>', [['Porzuć zmiany', 1, 'del'], ['Wróć do edycji', 0, 'pri']])) d.close(); else last?.isConnected && last.focus(); };
    let last = null; d.addEventListener('focusin', e => { if (e.target.matches('input, select, textarea')) last = e.target; });
    d.addEventListener('cancel', e => { e.preventDefault(); d.tryClose(); });
    let down = null; d.addEventListener('pointerdown', e => { down = e.target; });
    d.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === d && down === d)) d.tryClose(); });
    let gone = false; const end = () => { if (gone) return; gone = true; closedAt = performance.now(); d.remove(); opt.onclose?.(); };
    d.addEventListener('close', end); const shut = d.close.bind(d); d.close = () => { shut(); end(); };
    document.body.append(d); d.showModal();
    if (opt.focus) $(opt.focus, d)?.focus(); else $('.body', d).scrollTop = 0;
    return d;
  }
  function ask(title, html, buttons) {
    return new Promise(res => {
      let val = 0;
      const d = sheet(title, html, buttons.map(([t, v, c], i) => `<button data-i="${i}" class="${c || ''}">${esc(t)}</button>`).join(''), { onclose: () => res(val) });
      $$('footer button', d).forEach((b, i) => b.addEventListener('click', () => { val = buttons[i][1]; d.close(); }));
    });
  }
  let toastT;
  function toast(text, undo) {
    const t = $('#toast'); clearTimeout(toastT);
    if (t.matches(':popover-open')) t.hidePopover();
    t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button>Cofnij</button>' : ''}`;
    if (undo) $('button', t).onclick = () => { t.hidePopover(); undo(); render(); };
    t.showPopover(); toastT = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), undo ? 8000 : 3500);
  }
  const snap = dates => { const old = dates.map(d => [d, D.days.get(d)?.meals || []]); return () => old.forEach(([d, m]) => saveDay(d, m)); };
  const stepper = v => `<div class="step"><button type="button" data-step="-1" aria-label="Mniej">−</button><input id="serv" inputmode="decimal" autocomplete="off" value="${raw(v)}" aria-label="Liczba porcji"><button type="button" data-step="1" aria-label="Więcej">+</button></div>`;
  const wireStep = (d, fn) => { const i = $('#serv', d); $$('[data-step]', d).forEach(b => b.onclick = () => { const v = parseNum(i.value) || 0; i.value = raw(Math.max(v + +b.dataset.step, v > 1 ? 1 : Math.min(v || 1, 1))); fn(); }); i.oninput = fn; };
  const deptOpts = v => DEPTS.map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('');

  // ---- widok: plan ----
  const dots = meals => `<span class="dots">${CATS.filter(c => meals.some(m => m.cat === c.id)).map(c => `<i class="c-${c.id}"></i>`).join('')}</span>`;
  const dayAria = (d, ms) => `${dLong(d)}, ${ms.length ? mealsWord(ms.length) : 'nic nie zaplanowano'}`;
  function costsBox() {
    const d = ui.date, w = monday(d), [m1, m2] = monthRange(d), per = [[d, d], [w, addDays(w, 6)], [m1, m2]];
    const eat = per.map(([a, b]) => C.mealsCost(mealsIn(a, b), D.recipes, D.products)), buy = per.map(([a, b]) => shopFor(a, b).totals);
    const cell = (v, miss) => `<span class="num"><b>${money(v)}</b>${miss.length ? '<span class="part">niepełna</span>' : ''}</span>`;
    const miss = [...new Map([...eat, ...buy].flatMap(x => x.missing).map(x => [x.name + x.reason, x])).values()];
    return `<section class="panel costs" aria-label="Szacowany koszt"><span></span><span class="h">Dzień<br>${dShort(d)}</span><span class="h">Tydzień<br>${span(...per[1])}</span><span class="h">Miesiąc<br>${esc(mName(d).split(' ')[0].toLowerCase())}</span>
      <span class="l">Koszt posiłków</span>${eat.map(e => cell(e.sum, e.missing)).join('')}
      <span class="l buy">Koszt zakupów</span>${buy.map(b => cell(b.total, b.missing).replace('"num"', '"num buy"')).join('')}
      <p class="hint">Posiłki: wartość zużytych składników. Zakupy: cena pełnych opakowań.</p></section>${miss.length ? warnBox(miss) : ''}`;
  }
  const mealBtn = (d, m) => {
    const r = D.recipes.get(m.rid), c = C.recipeCost(r, m.servings, D.products);
    return `<button class="meal" id="m-${m.id}" data-a="meal" data-d="${d}" data-id="${m.id}"><span>${esc(r.name)}<small>${portions(m.servings)} · ${money(c.sum)}${c.missing.length ? ' · niepełna' : ''}</small></span></button>`;
  };
  const slot = (d, c, big) => {
    const ms = dayMeals(d).filter(m => m.cat === c.id);
    return `<div class="slot c-${c.id}"><header><b>${c.name}</b><button id="add-${d}-${c.id}" data-a="add-meal" data-d="${d}" data-c="${c.id}" aria-label="Dodaj: ${c.name}, ${dLong(d)}">${big ? '+ Dodaj' : '+'}</button></header>${ms.map(m => mealBtn(d, m)).join('')}</div>`;
  };
  const dayPanel = d => `<section class="daypanel" id="daypanel"><div class="row sp" style="margin-bottom:10px"><div><h3>${cap(dLong(d))}</h3>${dayMeals(d).length ? `<span class="hint">Koszt posiłków: </span>${dayCost(d)}` : ''}</div>${dayMeals(d).length ? '<button data-a="copy-day" id="copy-day">Kopiuj dzień</button>' : ''}</div>${CATS.map(c => slot(d, c, true)).join('')}</section>`;
  const strip = () => `<div class="strip">${range(monday(ui.date), addDays(monday(ui.date), 6)).map(d => `<button id="s-${d}" class="day${d === today() ? ' today' : ''}" data-a="pick" data-d="${d}" aria-pressed="${d === ui.date}" aria-label="${dayAria(d, dayMeals(d))}"><small>${dWk(d)}</small>${dt(d).getDate()}${dots(dayMeals(d))}</button>`).join('')}</div>`;
  function monthGrid() {
    const [a, b] = monthRange(ui.date), days = range(monday(a), addDays(monday(b), 6));
    return `<div class="month">${days.slice(0, 7).map(d => `<span class="wd">${dWk(d)}</span>`).join('')}${days.map(d => {
      const ms = dayMeals(d), sorted = CATS.flatMap(c => ms.filter(m => m.cat === c.id));
      return `<button id="g-${d}" class="day${d < a || d > b ? ' out' : ''}${d === today() ? ' today' : ''}" data-a="pick" data-scroll="1" data-d="${d}" aria-pressed="${d === ui.date}" aria-label="${dayAria(d, ms)}">${dt(d).getDate()}${dots(ms)}<span class="names">${sorted.slice(0, 3).map(m => `<i class="c-${m.cat}">${esc(D.recipes.get(m.rid).name)}</i>`).join('')}${sorted.length > 3 ? `<em>i ${sorted.length - 3} więcej</em>` : ''}</span></button>`;
    }).join('')}</div>`;
  }
  const dayCost = d => { const c = C.mealsCost(dayMeals(d), D.recipes, D.products); return `<span class="hint"><span class="num">${money(c.sum)}</span>${c.missing.length ? ' <span class="tag w">niepełna</span>' : ''}</span>`; };
  const weekView = () => `<div class="week">${range(monday(ui.date), addDays(monday(ui.date), 6)).map(d => `<section class="${d === today() ? 'isnow' : ''}"><div class="dh"><button id="w-${d}" data-a="open-day" data-d="${d}">${cap(dWk(d))} ${dShort(d)}</button>${dayCost(d)}</div>${CATS.map(c => slot(d, c)).join('')}</section>`).join('')}</div>`;
  const seg = (a, cur, opts) => `<div class="seg">${opts.map(([v, t]) => `<button id="${a}-${v}" data-a="${a}" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const periodNav = (a, title, what, extra = '') => `<div class="period"><button class="ico" id="${a}-p" data-a="${a}" data-n="-1" aria-label="Poprzedni ${what}">‹</button><h2>${esc(title)}</h2><button class="ico" id="${a}-n" data-a="${a}" data-n="1" aria-label="Następny ${what}">›</button>${extra}</div>`;
  function planView() {
    const v = ui.view, w = monday(ui.date);
    const title = v === 'month' ? mName(ui.date) : span(w, addDays(w, 6));
    const head = `<div class="tools">${seg('view', v, [['day', 'Dzień'], ['week', 'Tydzień'], ['month', 'Miesiąc']])}${periodNav('go', title, v === 'month' ? 'miesiąc' : 'tydzień', `<button data-a="now" id="now"${ui.date === today() ? ' disabled' : ''}>Dzisiaj</button>`)}</div>`;
    const copyW = mealsIn(w, addDays(w, 6)).length ? `<div class="row sp"><span class="hint">Plan tygodnia ${span(w, addDays(w, 6))}</span><button data-a="copy-week" id="copy-week">Kopiuj tydzień</button></div>` : '';
    const start = !D.recipes.size ? starter() : '';
    if (v === 'week') return head + start + costsBox() + copyW + weekView();
    if (v === 'month') return head + start + `<div class="split"><div>${monthGrid()}${costsBox()}</div><div>${dayPanel(ui.date)}${copyW}</div></div>`;
    return head + strip() + start + (wide.matches ? `<div class="split">${dayPanel(ui.date)}<div>${costsBox()}${copyW}</div></div>` : dayPanel(ui.date) + costsBox() + copyW);
  }
  const starter = () => `<section class="panel"><h3>Zacznij od przepisów</h3><p class="hint" style="margin:6px 0 12px">Plan układa się z Twoich przepisów. Dodaj pierwszy albo wczytaj przykłady, które później usuniesz jednym przyciskiem.</p><div class="row"><button class="pri" data-a="new-recipe">+ Dodaj przepis</button>${D.products.size ? '' : '<button data-a="load-samples">Wczytaj przykłady</button>'}</div></section>`;

  // ---- widok: przepisy ----
  const rCost = r => { const c = C.recipeCost(r, r.servings, D.products); return { ...c, one: C.recipeCost(r, 1, D.products).sum }; };
  function recipeCard([id, r], attr = 'data-a="recipe"') {
    const c = rCost(r);
    return `<button class="card" ${attr} data-id="${id}"><span class="t">${esc(r.name)}<small>${portions(r.servings)}</small>${r.sample ? '<span class="tag">przykład</span>' : ''}</span><span class="p"><span class="num">${money(c.one)}</span><small>za porcję</small>${c.missing.length ? '<span class="tag w">niepełna</span>' : ''}</span></button>`;
  }
  function recipesView() {
    return `<div class="row sp"><h2>Przepisy</h2><button class="pri" data-a="new-recipe" id="new-recipe">+ Dodaj przepis</button></div>
      <input type="search" id="rq" placeholder="Szukaj przepisu" aria-label="Szukaj przepisu" value="${esc(ui.rq)}">
      <div class="chips"><button id="rc-all" data-a="rcat" data-v="" aria-pressed="${!ui.rcat}">Wszystkie</button>${CATS.map(c => `<button id="rc-${c.id}" class="cat c-${c.id}" data-a="rcat" data-v="${c.id}" aria-pressed="${ui.rcat === c.id}">${c.name}</button>`).join('')}</div>
      <div id="list">${recipesList()}</div>`;
  }
  const hasSamples = () => [...D.products.values(), ...D.recipes.values()].some(x => x.sample);
  const sampleBar = () => (hasSamples() ? `<div class="panel row sp" style="margin-top:20px"><span class="grow hint">Przykładowe produkty mają wymyślone ceny. Wpisz swoje albo usuń przykłady.</span><button class="del" data-a="del-samples">Usuń przykłady</button></div>` : '');
  function recipesList() {
    const q = norm(ui.rq.trim()), all = [...D.recipes].filter(([, r]) => norm(r.name).includes(q)).sort(byName);
    if (!D.recipes.size) return starter();
    const out = CATS.filter(c => !ui.rcat || c.id === ui.rcat).map(c => { const l = all.filter(([, r]) => r.cats.includes(c.id)); return l.length ? `<section class="group"><h3 class="cat c-${c.id}">${c.name}</h3><div class="cards">${l.map(x => recipeCard(x)).join('')}</div></section>` : ''; }).join('');
    const none = ui.rcat ? [] : all.filter(([, r]) => !r.cats.length);
    const rest = none.length ? `<section class="group"><h3>Bez kategorii</h3><div class="cards">${none.map(x => recipeCard(x)).join('')}</div></section>` : '';
    return (out + rest || `<p class="empty">Nie ma tu takiego przepisu.</p>`) + sampleBar();
  }
  const ingText = (i, k = 1) => { const [d, f] = C.UNITS[i.unit], q = i.qty * k; return i.unit === 'kg' || i.unit === 'l' ? num(q) + '\u00a0' + i.unit : qty(q * f, d); };
  function recipeSheet(id, servings) {
    const r = D.recipes.get(id); if (!r) return;
    const n = servings || r.servings, k = n / r.servings, c = C.recipeCost(r, n, D.products), one = C.recipeCost(r, 1, D.products).sum;
    const d = sheet(r.name, `<div class="chips">${r.cats.map(x => `<span class="tag cat c-${x}">${cat(x).name}</span>`).join('')}${r.sample ? '<span class="tag">przykład</span>' : ''}</div>
      <div class="panel two"><div><span class="hint">Cały przepis, ${portions(n)}</span><h2 class="num">${money(c.sum)}</h2></div><div><span class="hint">Jedna porcja</span><h2 class="num">${money(one)}</h2></div></div>${warnBox([...new Map(c.missing.map(m => [m.name, m])).values()])}
      <h3>Składniki</h3><ul class="lines panel">${r.ingredients.map(i => { const x = C.ingCost(i, k, D.products); return `<li><span>${esc(x.name)}</span><span class="num">${ingText(i, k)} · ${x.cost === null ? REASON[x.reason].replace(' jednostki', '') : money(x.cost)}</span></li>`; }).join('')}</ul>
      ${r.steps ? `<h3>Przygotowanie</h3><p class="pre">${esc(r.steps)}</p>` : ''}${r.notes ? `<h3>Notatki</h3><p class="pre">${esc(r.notes)}</p>` : ''}`,
    `<button class="del" data-x="del">Usuń</button><button data-x="dup">Powiel</button><button class="pri" data-x="edit">Edytuj</button>`);
    $('[data-x=del]', d).onclick = async () => { if (await removeRecipe(id)) d.close(); };
    $('[data-x=dup]', d).onclick = () => { d.close(); recipeEditor(null, { ...structuredClone(r), name: r.name + ' (kopia)', sample: false }); };
    $('[data-x=edit]', d).onclick = () => { d.close(); recipeEditor(id, structuredClone(r)); };
  }
  async function removeRecipe(id) {
    const r = D.recipes.get(id), used = usesRecipe(id), next = used.filter(d => d >= today());
    const html = used.length ? `<div class="warn">Ten przepis jest w planie: ${mealsWord(used.length)}${next.length ? `, najbliższy ${esc(dLong(next[0]))}` : ', wszystkie w przeszłości'}. Po usunięciu zniknie też z planu, a koszty i lista zakupów się zmienią.</div>` : '<p>Tego przepisu nie ma w planie.</p>';
    if (!await ask(`Usunąć „${r.name}”?`, html, [['Zostaw', 0], [used.length ? 'Usuń przepis i posiłki' : 'Usuń przepis', 1, 'del']])) return false;
    const undo = snap([...new Set(used)]);
    for (const d of new Set(used)) saveDay(d, D.days.get(d).meals.filter(m => m.rid !== id));
    Store.del('recipes', id); render(); toast('Przepis usunięty', () => { Store.put('recipes', id, r); undo(); }); return true;
  }

  // Edytor przepisu
  let draft = null;
  function recipeEditor(id, r, done, restored) {
    draft = { id, r: r || { name: '', cats: ui.rcat ? [ui.rcat] : [], servings: 2, ingredients: [], steps: '', notes: '' } };
    const me = draft, f = me.r; f.ingredients.forEach(i => { i.q ??= raw(i.qty); });
    let start;
    const units = i => { const p = D.products.get(i.pid); if (!p) return [i.unit]; const x = C.dimOf(p), l = x === 'v' ? ['ml', 'l'] : x === 'm' ? ['g', 'kg', 'szt'] : ['szt', 'g', 'kg']; return l.includes(i.unit) ? l : [...l, i.unit]; };
    const ingRow = (i, n) => `<div class="ing" data-n="${n}"><span class="nm">${esc(D.products.get(i.pid)?.name || i.name + ' (usunięty)')}</span><button type="button" class="ico rm" data-x="rm" aria-label="Usuń składnik">×</button><input id="iq-${n}" inputmode="decimal" autocomplete="off" placeholder="Ilość" aria-label="Ilość" value="${esc(i.q)}"><select id="iu-${n}" aria-label="Jednostka">${units(i).map(u => `<option value="${u}"${u === i.unit ? ' selected' : ''}>${C.unitLabel(u)}</option>`).join('')}</select><span class="c"></span></div>`;
    const d = sheet(id ? 'Edytuj przepis' : 'Nowy przepis', `<label>Nazwa<input id="rn" maxlength="200" autocomplete="off" value="${esc(f.name)}"></label>
      <div><b>Kategorie</b> <span class="hint">możesz wybrać kilka</span><div class="chips" style="margin-top:6px">${CATS.map(c => `<label class="cat c-${c.id}"><input type="checkbox" id="rk-${c.id}" value="${c.id}"${f.cats.includes(c.id) ? ' checked' : ''}>${c.name}</label>`).join('')}</div></div>
      <div><b>Na ile porcji jest ten przepis?</b>${stepper(f.servings)}</div>
      <div><h3 style="margin-bottom:8px">Składniki</h3><div id="ings"></div><button type="button" id="ai" style="margin-top:8px;width:100%">+ Dodaj składnik</button></div>
      <div class="panel" id="rcost"></div>
      <label>Sposób przygotowania<textarea id="rs" rows="6">${esc(f.steps)}</textarea></label><label>Notatki<textarea id="rno">${esc(f.notes)}</textarea></label>`,
    `<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="rsave">Zapisz przepis</button>`, { dirty: () => JSON.stringify(collect()) !== start, onclose: () => { if (draft === me) draft = null; } });
    const collect = () => { f.name = $('#rn', d).value; f.cats = $$('[id^=rk-]:checked', d).map(x => x.value); f.s = $('#serv', d).value; f.steps = $('#rs', d).value; f.notes = $('#rno', d).value; return f; };
    const rows = () => { $('#ings', d).innerHTML = f.ingredients.map(ingRow).join('') || '<p class="hint">Jeszcze nic tu nie ma.</p>'; costs(); };
    function costs() {
      const s = parseNum($('#serv', d).value); let sum = 0, bad = 0;
      f.ingredients.forEach((i, n) => {
        const el = $(`.ing[data-n="${n}"] .c`, d), q = parseNum(i.q);
        if (!(q > 0)) { el.textContent = 'Wpisz ilość.'; bad++; return; }
        const c = C.ingCost({ ...i, qty: q }, 1, D.products);
        if (c.cost !== null) { sum += c.cost; el.textContent = 'Koszt: ' + money(c.cost); return; }
        bad++;
        const p = D.products.get(i.pid);
        el.innerHTML = c.reason === 'unit' && C.dimOf(p) !== 'v' && !['ml', 'l'].includes(i.unit) ? 'Żeby policzyć koszt, podaj ile waży 1 sztuka. <button type="button" class="link" data-x="weight">Podaj wagę sztuki</button>' : c.reason === 'price' ? 'Brak ceny. <button type="button" class="link" data-x="weight">Dodaj cenę</button>' : cap(REASON[c.reason]) + '.';
      });
      $('#rcost', d).innerHTML = `<div class="two"><div><span class="hint">Cały przepis</span><h3 class="num">${money(C.round2(sum))}</h3></div><div><span class="hint">Jedna porcja</span><h3 class="num">${s > 0 ? money(C.round2(sum / s)) : 'podaj porcje'}</h3></div></div>${bad ? '<p class="hint" style="margin-top:6px">Suma jest niepełna, bo nie wszystkie składniki da się policzyć.</p>' : ''}`;
    }
    rows(); start = JSON.stringify(collect()); wireStep(d, costs);
    if (restored) start = '';
    $('#ings', d).addEventListener('input', e => { const i = f.ingredients[+e.target.closest('.ing').dataset.n]; if (e.target.id.startsWith('iq')) i.q = e.target.value; else i.unit = e.target.value; costs(); });
    $('#ings', d).addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const n = +b.closest('.ing').dataset.n;
      if (b.dataset.x === 'rm') { f.ingredients.splice(n, 1); rows(); } else productForm(f.ingredients[n].pid, {}, rows);
    });
    $('#ai', d).onclick = () => productPicker(pid => { const p = D.products.get(pid), x = C.dimOf(p); f.ingredients.push({ pid, q: '', unit: { m: 'g', v: 'ml', s: 'szt' }[x], name: p.name }); rows(); $(`#iq-${f.ingredients.length - 1}`, d).focus(); });
    $('#rsave', d).onclick = () => {
      collect(); const s = parseNum(f.s), err = m => { $('.err', d).textContent = m; };
      if (!f.name.trim()) { $('#rn', d).focus(); return err('Wpisz nazwę przepisu.'); }
      if (!f.cats.length) return err('Zaznacz przynajmniej jedną kategorię.');
      if (!(s > 0)) return err('Podaj liczbę porcji większą od zera.');
      const n = f.ingredients.findIndex(i => !(parseNum(i.q) > 0));
      if (n >= 0) { $(`#iq-${n}`, d).focus(); return err(`Podaj ilość składnika: ${D.products.get(f.ingredients[n].pid)?.name || f.ingredients[n].name}.`); }
      const rid = id || uid();
      Store.put('recipes', rid, { name: f.name.trim(), cats: f.cats, servings: s, steps: f.steps.trim(), notes: f.notes.trim(), sample: false,
        ingredients: f.ingredients.map(i => ({ pid: i.pid, qty: parseNum(i.q), unit: i.unit, name: D.products.get(i.pid)?.name || i.name })) });
      d.close(); toast('Przepis zapisany'); render(); done?.(rid);
    };
  }
  function productPicker(cb) {
    const d = sheet('Wybierz produkt', '<input type="search" id="ppq" placeholder="Szukaj produktu" aria-label="Szukaj produktu" autocomplete="off"><div id="ppl"></div>', '', { focus: '#ppq', cls: 'tall' });
    const draw = () => {
      const raw = $('#ppq', d).value.trim(), q = norm(raw), l = [...D.products].filter(([, p]) => norm(p.name).includes(q)).sort(byName);
      $('#ppl', d).innerHTML = `${l.some(([, p]) => norm(p.name) === q) ? '' : `<button class="pri" id="ppn" style="width:100%;margin-bottom:12px">+ Nowy produkt${raw ? `: ${esc(raw)}` : ''}</button>`}<div class="cards" style="grid-template-columns:1fr">${l.map(([id, p]) => `<button class="card" data-id="${id}"><span class="t">${esc(p.name)}<small>${p.dept}</small></span><span class="num">${priceText(p)}</span></button>`).join('')}</div>`;
    };
    draw(); $('#ppq', d).oninput = () => { draw(); $('.body', d).scrollTop = 0; };
    const pick = id => { d.close(); cb(id); };
    $('#ppl', d).onclick = e => { if (e.target.closest('#ppn')) productForm(null, { name: $('#ppq', d).value.trim() }, pick); else { const b = e.target.closest('.card'); if (b) pick(b.dataset.id); } };
  }

  // ---- widok: produkty ----
  const SORT = [['name', 'Nazwa A–Z'], ['dept', 'Dział sklepu'], ['cheap', 'Cena rosnąco'], ['dear', 'Cena malejąco'], ['date', 'Ostatnio zmieniona cena']];
  const productsView = () => `<div class="row sp"><h2>Produkty</h2><button class="pri" data-a="new-product" id="new-product">+ Dodaj produkt</button></div>
    <div class="two"><input type="search" id="pq" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${esc(ui.pq)}"><select id="psort" aria-label="Sortowanie">${SORT.map(([v, t]) => `<option value="${v}"${v === ui.psort ? ' selected' : ''}>${t}</option>`).join('')}</select></div><div id="list">${productsList()}</div>`;
  function productsList() {
    if (!D.products.size) return `<div class="panel empty"><h3>Nie ma jeszcze produktów</h3><p style="margin:8px 0 14px">Produkty możesz dodawać tutaj albo od razu podczas wpisywania przepisu.</p>${D.recipes.size ? '' : '<button data-a="load-samples">Wczytaj przykłady</button>'}</div>`;
    const q = norm(ui.pq.trim()), l = [...D.products].filter(([, p]) => norm(p.name).includes(q)).sort(byName), s = ui.psort;
    const pr = (a, k) => a[1].price === null ? Infinity : a[1].price * k;
    if (s === 'cheap') l.sort((a, b) => pr(a, 1) - pr(b, 1) || 0); if (s === 'dear') l.sort((a, b) => pr(a, -1) - pr(b, -1) || 0);
    if (s === 'date') l.sort((a, b) => (b[1].priceDate || '').localeCompare(a[1].priceDate || ''));
    const card = ([id, p]) => `<button class="card" data-a="product" data-id="${id}"><span class="t">${esc(p.name)}<small>${p.dept}${p.priceDate ? ` · cena z ${dNum(p.priceDate)}` : ''}</small>${p.sample || p.samplePrice ? `<span class="tag">${p.sample ? 'przykład, ' : ''}cena wymyślona</span>` : ''}</span><span class="p">${p.price === null ? '<span class="tag w">brak ceny</span>' : `<span class="num">${money(p.price)}</span>`}<small>${p.byWeight ? 'za 1\u00a0kg, na wagę' : 'za ' + C.packLabel(p)}</small></span></button>`;
    const cards = x => `<div class="cards">${x.map(card).join('')}</div>`;
    const out = s === 'dept' ? DEPTS.map(x => { const g = l.filter(([, p]) => p.dept === x); return g.length ? `<section class="group"><h3>${x}</h3>${cards(g)}</section>` : ''; }).join('') : cards(l);
    return (l.length ? out : '<p class="empty">Nie ma takiego produktu.</p>') + sampleBar();
  }
  function productForm(id, preset, done) {
    const p = id ? D.products.get(id) : { name: '', dept: 'Inne', byWeight: false, packSize: null, unit: 'g', price: null, pieceWeight: null, ...preset };
    if (!p) return;
    let start;
    const read = () => ({ name: $('#pn', d).value.trim(), dept: $('#pd', d).value, byWeight: $('#pw', d).checked, size: $('#ps', d).value, unit: $('#pu', d).value, price: $('#pp', d).value, piece: $('#pc', d).value });
    const d = sheet(id ? 'Edytuj produkt' : 'Nowy produkt', `<label>Nazwa<input id="pn" maxlength="200" autocomplete="off" value="${esc(p.name)}"></label><label>Dział sklepu<select id="pd">${deptOpts(p.dept)}</select></label>
      <label class="opt"><input type="checkbox" id="pw"${p.byWeight ? ' checked' : ''}>Produkt na wagę (cena za kilogram)</label>
      <div class="two" id="packrow"><label>Wielkość opakowania<input id="ps" inputmode="decimal" autocomplete="off" placeholder="np. 500" value="${p.packSize && !p.byWeight ? raw(p.packSize) : ''}"></label><label>Jednostka<select id="pu">${Object.keys(C.UNITS).map(u => `<option value="${u}"${u === p.unit ? ' selected' : ''}>${C.unitLabel(u)}</option>`).join('')}</select></label></div>
      <label><span id="ppl2"></span><input id="pp" inputmode="decimal" autocomplete="off" placeholder="np. 3,50" value="${p.price === null ? '' : num2(p.price)}"></label><p class="hint">Jeśli nie znasz ceny, zostaw puste pole. Produkt będzie oznaczony, a sumy pokazane jako niepełne.${id && p.priceDate ? ` Ostatnia zmiana ceny: ${dNum(p.priceDate)}.` : ''}</p>
      <div id="piecerow"><label>Ile gramów waży 1 sztuka? <span class="hint">nieobowiązkowe</span><input id="pc" inputmode="decimal" autocomplete="off" placeholder="np. 150" value="${p.pieceWeight ? raw(p.pieceWeight) : ''}"></label><p class="hint">Potrzebne tylko wtedy, gdy przepis podaje sztuki, a sklep gramy, albo odwrotnie.</p></div>`,
    `<p class="err grow" style="flex-basis:100%" role="alert"></p>${id ? '<button class="del" id="pdel">Usuń</button>' : '<button data-close>Anuluj</button>'}<button class="pri" id="psave">Zapisz produkt</button>`, { enter: true, dirty: () => JSON.stringify(read()) !== start, focus: id ? '' : '#pn' });
    const sync = () => { const w = $('#pw', d).checked, u = $('#pu', d).value; $('#packrow', d).hidden = w; $('#packrow', d).style.display = w ? 'none' : ''; $('#piecerow', d).hidden = !w && (u === 'ml' || u === 'l'); $('#ppl2', d).textContent = w ? 'Cena za 1 kg (zł)' : 'Cena za opakowanie (zł)'; };
    sync(); start = JSON.stringify(read()); $('#pw', d).onchange = $('#pu', d).onchange = sync;
    if (id) $('#pdel', d).onclick = async () => { if (await removeProduct(id)) { d.close(); done?.(id); } };
    $('#psave', d).onclick = async () => {
      const v = read(), size = parseNum(v.size), pr = parseNum(v.price), pc = $('#piecerow', d).hidden ? null : parseNum(v.piece), err = (m, f) => { $('.err', d).textContent = m; $(f, d).focus(); };
      if (!v.name) return err('Wpisz nazwę produktu.', '#pn');
      if ([...D.products].some(([k, x]) => k !== id && norm(x.name) === norm(v.name))) return err('Taki produkt już jest na liście.', '#pn');
      if (!v.byWeight && !(size > 0)) return err('Podaj wielkość opakowania, na przykład 500.', '#ps');
      if (Number.isNaN(pr)) return err('Cena jest nieprawidłowa. Wpisz na przykład 3,50.', '#pp');
      if (pc !== null && !(pc > 0)) return err('Waga sztuki musi być liczbą większą od zera.', '#pc');
      const price = pr === null ? null : C.round2(pr), old = id ? D.products.get(id) : null;
      const x = { name: v.name, dept: v.dept, byWeight: v.byWeight, packSize: v.byWeight ? 1 : size, unit: v.byWeight ? 'kg' : v.unit, price, pieceWeight: pc, sample: false, samplePrice: !!old?.samplePrice && old.price === price,
        priceDate: old && old.price === price ? old.priceDate : price === null ? null : today() };
      if (old) {
        const broken = usesProduct(id).filter(([, r]) => r.ingredients.some(i => i.pid === id && C.toBase(x, 1, i.unit) === null && C.toBase(old, 1, i.unit) !== null));
        if (broken.length && !await ask('Zmienić jednostkę?', `<div class="warn">Po tej zmianie nie da się przeliczyć ilości w przepisach: ${esc(broken.map(([, r]) => r.name).join(', '))}. Ich koszt będzie oznaczony jako niepełny, dopóki nie poprawisz składnika.</div>`, [['Wróć', 0], ['Zapisz mimo to', 1, 'pri']])) return;
      }
      const pid = id || uid(); Store.put('products', pid, x); d.close(); toast('Produkt zapisany'); render(); done?.(pid);
    };
  }
  const num2 = x => money(x).replace(/\s*zł/, '').trim();
  async function removeProduct(id) {
    const p = D.products.get(id), rs = usesProduct(id), planned = rs.reduce((n, [rid]) => n + usesRecipe(rid).length, 0);
    const html = rs.length ? `<div class="warn">Ten produkt jest w przepisach: ${esc(rs.map(([, r]) => r.name).join(', '))}.${planned ? ` Są one w planie (${mealsWord(planned)}).` : ''} Po usunięciu składnik zostanie w przepisach z dopiskiem „usunięty”, a ich koszt będzie niepełny.</div>` : '<p>Żaden przepis nie używa tego produktu.</p>';
    if (!await ask(`Usunąć „${p.name}”?`, html, [['Zostaw', 0], ['Usuń produkt', 1, 'del']])) return false;
    Store.del('products', id); render(); toast('Produkt usunięty', () => Store.put('products', id, p)); return true;
  }

  // ---- posiłek w planie ----
  function pickRecipe(date, c, cb) {
    const d = sheet(`${cat(c).name}, ${dWk(date)} ${dShort(date)}`, `<input type="search" id="mq" placeholder="Szukaj przepisu" aria-label="Szukaj przepisu" autocomplete="off"><div id="ml"></div>`, `<button id="mn">+ Nowy przepis</button>`, { cls: 'tall' });
    const draw = () => { const q = norm($('#mq', d).value.trim()), l = [...D.recipes].filter(([, r]) => r.cats.includes(c) && norm(r.name).includes(q)).sort(byName);
      $('#ml', d).innerHTML = l.length ? `<div class="cards" style="grid-template-columns:1fr">${l.map(x => recipeCard(x, '')).join('')}</div>` : `<p class="empty">${q ? 'Nie ma takiego przepisu w tej kategorii.' : 'Nie ma jeszcze przepisów w tej kategorii.'}</p>`; };
    draw(); $('#mq', d).oninput = () => { draw(); $('.body', d).scrollTop = 0; };
    $('#ml', d).onclick = e => { const b = e.target.closest('.card'); if (b) { d.close(); cb(b.dataset.id); } };
    $('#mn', d).onclick = () => recipeEditor(null, { name: '', cats: [c], servings: 2, ingredients: [], steps: '', notes: '' }, rid => { d.close(); if (D.recipes.get(rid).cats.includes(c)) cb(rid); });
  }
  function mealSheet(date, m, isNew) {
    let rid = m.rid;
    const d = sheet(isNew ? 'Dodaj do planu' : 'Posiłek w planie', `<div class="panel"><h3 id="mrn"></h3><div class="row" style="margin-top:8px"><button id="mch">Zmień przepis</button><button id="msee">Zobacz przepis</button></div></div>
      <div><b>Liczba porcji</b>${stepper(m.servings)}</div>
      ${isNew ? '' : `<div class="two"><label>Dzień<input type="date" id="mdt" value="${date}"></label><label>Kategoria<select id="mcat">${CATS.map(c => `<option value="${c.id}"${c.id === m.cat ? ' selected' : ''}>${c.name}</option>`).join('')}</select></label></div><p class="hint">Zmień dzień lub kategorię, żeby przenieść posiłek.</p>`}
      <div class="panel" id="mcost"></div>`, `<p class="err grow" style="flex-basis:100%" role="alert"></p>${isNew ? '<button data-close>Anuluj</button>' : '<button class="del" id="mdel">Usuń z planu</button>'}<button class="pri" id="mok">${isNew ? 'Dodaj do planu' : 'Zapisz'}</button>`, { enter: true, dirty: () => state() !== start });
    const state = () => [rid, $('#serv', d).value, $('#mdt', d)?.value, $('#mcat', d)?.value].join('|'), start = state();
    const draw = () => { const r = D.recipes.get(rid), s = parseNum($('#serv', d).value); $('#mrn', d).textContent = r.name; if (!(s > 0)) { $('#mcost', d).textContent = 'Podaj liczbę porcji.'; return; } const c = C.recipeCost(r, s, D.products); $('#mcost', d).innerHTML = `<span class="hint">Koszt posiłku, ${portions(s)}</span><h3 class="num">${money(c.sum)}${c.missing.length ? ' <span class="tag w">niepełny</span>' : ''}</h3>`; };
    draw(); wireStep(d, draw);
    $('#mch', d).onclick = () => pickRecipe($('#mdt', d)?.value || date, $('#mcat', d)?.value || m.cat, x => { rid = x; draw(); });
    $('#msee', d).onclick = () => { const s = parseNum($('#serv', d).value); recipeSheet(rid, s > 0 ? s : 0); };
    if (!isNew) $('#mdel', d).onclick = () => { const undo = snap([date]); saveDay(date, D.days.get(date).meals.filter(x => x.id !== m.id)); d.close(); render(); toast('Usunięto z planu', undo); };
    $('#mok', d).onclick = () => {
      const s = parseNum($('#serv', d).value), to = isNew ? date : $('#mdt', d).value, c = isNew ? m.cat : $('#mcat', d).value;
      if (!(s > 0)) { $('.err', d).textContent = 'Podaj liczbę porcji większą od zera.'; return; }
      if (!C.isDate(to)) { $('.err', d).textContent = 'Wybierz dzień.'; return; }
      if (!D.recipes.has(rid)) { $('.err', d).textContent = 'Ten przepis został usunięty. Wybierz inny.'; return; }
      const x = { id: m.id, rid, cat: c, servings: s }, undo = snap([date, to]), cur = D.days.get(date)?.meals || [];
      if (to === date) saveDay(date, cur.some(y => y.id === m.id) ? cur.map(y => (y.id === m.id ? x : y)) : [...cur, x]);
      else { saveDay(to, [...(D.days.get(to)?.meals || []), x]); saveDay(date, cur.filter(y => y.id !== m.id)); }
      d.close(); if (to !== date) ui.date = to; render(); toast(to !== date ? `Przeniesiono: ${dLong(to)}` : isNew ? 'Dodano do planu' : 'Zapisano', to !== date ? () => { undo(); ui.date = date; } : null);
    };
  }
  const paste = (pairs, replace) => { // pairs: [z dnia, na dzień]
    const undo = snap(pairs.map(p => p[1])), src = pairs.map(([a, b]) => [dayMeals(a).map(m => ({ ...m, id: uid() })), b]);
    for (const [ms, b] of src) { if (!ms.length && !replace) continue; const cur = replace ? [] : D.days.get(b)?.meals || []; if (ms.length || cur.length || D.days.has(b)) saveDay(b, [...cur, ...ms]); }
    return undo;
  };
  const modeHtml = '<div id="mode" hidden><p class="warn">W tym miejscu planu są już posiłki. Co z nimi zrobić?</p><label class="opt"><input type="radio" name="mode" value="add" checked>Zostaw je i dodaj skopiowane</label><label class="opt"><input type="radio" name="mode" value="rep">Zastąp je skopiowanymi</label></div>';
  function copyDay() {
    const from = ui.date, d = sheet('Kopiuj dzień', `<p>${cap(dLong(from))}: ${mealsWord(dayMeals(from).length)}.</p><label>Skopiuj na dzień<input type="date" id="cd" value="${addDays(from, 1)}"></label><p id="cdn" class="hint"></p>${modeHtml}`, '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="cok">Kopiuj</button>');
    const draw = () => { const t = $('#cd', d).value, ok = C.isDate(t); $('#cdn', d).textContent = ok ? cap(dLong(t)) : ''; $('#mode', d).hidden = !ok || t === from || !dayMeals(t).length; };
    draw(); $('#cd', d).oninput = draw;
    $('#cok', d).onclick = () => { const t = $('#cd', d).value; if (!C.isDate(t) || t === from) { $('.err', d).textContent = 'Wybierz inny dzień.'; return; }
      const undo = paste([[from, t]], !$('#mode', d).hidden && $('[name=mode]:checked', d).value === 'rep'); d.close(); ui.date = t; render(); toast(`Skopiowano: ${dLong(t)}`, undo); };
  }
  function copyWeek() {
    const a = monday(ui.date), n = w => mealsIn(w, addDays(w, 6)).length, weeks = []; for (let i = -4; i <= 12; i++) if (i) weeks.push(addDays(a, i * 7));
    const d = sheet('Kopiuj tydzień', `<p>${span(a, addDays(a, 6))}: ${mealsWord(n(a))}.</p><label>Skopiuj na tydzień<select id="cw">${weeks.map(w => `<option value="${w}"${w === addDays(a, 7) ? ' selected' : ''}>${span(w, addDays(w, 6))}${n(w) ? ` (${mealsWord(n(w))})` : ''}</option>`).join('')}</select></label>${modeHtml}`, '<button data-close>Anuluj</button><button class="pri" id="cok">Kopiuj</button>');
    const draw = () => { $('#mode', d).hidden = !n($('#cw', d).value); }; draw(); $('#cw', d).onchange = draw;
    $('#cok', d).onclick = () => { const t = $('#cw', d).value, undo = paste(range(a, addDays(a, 6)).map((x, i) => [x, addDays(t, i)]), !$('#mode', d).hidden && $('[name=mode]:checked', d).value === 'rep'); d.close(); ui.date = t; render(); toast(`Skopiowano na ${span(t, addDays(t, 6))}`, undo); };
  }

  // ---- widok: zakupy ----
  const period = () => { const s = ui.sdate; return ui.sview === 'week' ? [monday(s), addDays(monday(s), 6)] : ui.sview === 'month' ? monthRange(s) : [ui.from, ui.to]; };
  const PEN = '<svg class="pen" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/></svg>';
  const listKey = () => period().join('_');
  function shopView() {
    const [a, b] = period(), { items, totals: t } = shopFor(a, b), eat = C.mealsCost(mealsIn(a, b), D.recipes, D.products);
    const head = `<div class="tools">${seg('sview', ui.sview, [['week', 'Tydzień'], ['month', 'Miesiąc'], ['range', 'Zakres dat']])}${ui.sview === 'range' ? `<div class="period"><h2>${span(a, b)}</h2><button data-a="range" id="range">Zmień daty</button></div>` : periodNav('sgo', ui.sview === 'week' ? span(a, b) : mName(a), ui.sview === 'week' ? 'tydzień' : 'miesiąc')}</div>`;
    const part = t.missing.length ? ' <span class="tag w">niepełna</span>' : '';
    const sum = `<section class="total" aria-label="Podsumowanie"><div class="tt"><span>Koszt zakupów${part}<br><span class="hint">pełne opakowania</span></span><b class="big num">${money(t.total)}</b></div>
      <div class="bar"><i style="width:${t.count ? (t.done / t.count) * 100 : 0}%"></i></div>
      <div class="two"><div><span class="hint">Już kupione</span><b class="num">${money(t.bought)}</b></div><div><span class="hint">Zostało do kupienia</span><b class="num">${money(t.left)}</b></div></div></section>`;
    const eatBox = `<section class="panel eat"><span>Koszt posiłków${eat.missing.length ? ' <span class="tag w">niepełny</span>' : ''}<br><span class="hint">wartość składników, które zużyjesz</span></span><b class="num">${money(eat.sum)}</b></section>`;
    const groups = DEPTS.map(x => { const g = items.filter(i => i.dept === x); return g.length ? `<section class="group"><h3>${x}</h3>${g.map(itemRow).join('')}</section>` : ''; }).join('');
    const none = items.length ? '' : `<div class="panel empty"><h3>Lista jest pusta</h3><p style="margin:8px 0 14px">W tym okresie nie ma nic w planie. Zaplanuj posiłki, a produkty pojawią się tu same.</p><a class="btn" href="#plan" style="display:inline-block;color:inherit;text-decoration:none">Przejdź do planu</a></div>`;
    return `${head}<div class="shop"><aside>${sum}${warnBox(t.missing)}${eatBox}</aside><div>${items.length ? `<div class="row sp"><span class="hint">Kupione: ${t.done} z ${t.count}</span><button data-a="add-manual" id="add-manual">+ Dopisz rzecz</button></div>` : ''}${items.length ? '<p class="hint">Odhaczenia dotyczą tylko listy na ten okres.</p>' : ''}${groups}${none}${items.length ? '' : '<button data-a="add-manual" id="add-manual" style="width:100%;margin-top:12px">+ Dopisz rzecz spoza planu</button>'}</div></div>`;
  }
  function itemRow(i) {
    const p = i.p, k = i.kind, id = `data-k="${k}" data-id="${i.id}"`, info = [], packs = b => (p.byWeight ? qty(b, 'm') : `${C.packsFor(p, b)}\u00a0opak. × ${C.packLabel(p)}`);
    const closed = i.bought || i.home, note = [];
    if (k === 'manual') info.push(`Dopisane, ilość: <b>${num(i.m.qty)}</b>`);
    else {
      const odd = Object.entries(i.odd).map(([d, q]) => qty(q, d));
      if (i.inPlan) info.push(`Potrzeba <b>${[i.need > 0 ? qty(i.need, i.dim) : '', ...odd].filter(Boolean).join(' + ')}</b>`);
      if (!p) note.push('Produkt usunięty. Popraw składnik w przepisie.');
      else {
        if (i.partial) info.push(`Masz ${packs(i.have)}`, `<b>Dokup ${packs(i.leftBase)}</b>`); else if (p.byWeight) { if (i.need > 0) info.push('na wagę'); } else if (i.buyBase > 0) info.push(`Kup <b>${packs(i.buyBase)}</b>`);
        if (odd.length) note.push(C.dimOf(p) !== 'v' && !('v' in i.odd) ? 'Podaj wagę 1 sztuki, żeby policzyć opakowania.' : 'Popraw jednostkę w przepisie.');
      }
    }
    const sum = i.home ? '' : i.cost === null ? `<span class="tag w">${i.reason === 'price' ? 'brak ceny' : 'nie policzono'}</span>` : money(i.cost) + (i.reason ? ' <span class="tag w">niepełna</span>' : '');
    const box = `<label class="chk"><input type="checkbox" id="b-${i.id}" data-a="buy" ${id}${i.bought ? ' checked' : ''}${i.home ? ' disabled' : ''} aria-label="Kupione: ${esc(i.name)}"></label>`;
    const home = `<button data-a="home" ${id} id="h-${i.id}" class="hm" aria-pressed="${i.home}" aria-label="Mam w domu: ${esc(i.name)}">Mam w${closed ? '\u00a0' : ' '}domu</button>`;
    // Kupione i „mam w domu” zajmują jeden wiersz, żeby było widać, co jeszcze zostało.
    if (closed) return `<div class="item shut">${box}<div class="n"><span>${esc(i.name)}</span>${k === 'manual' ? `<small>ilość: ${num(i.m.qty)}</small>` : !i.inPlan ? '<small>nie ma już w planie</small>' : i.bought && p && i.have > 0 ? `<small>${packs(i.have)}</small>` : ''}</div>${i.home ? home : p ? `<button class="link num" data-a="price" ${id} id="p-${i.id}" aria-label="Zmień cenę: ${esc(i.name)}">${sum}</button>` : k === 'manual' ? `<button class="link num" data-a="edit-manual" ${id} id="e-${i.id}" aria-label="Zmień: ${esc(i.name)}">${sum}</button>` : `<div class="sum">${sum}</div>`}</div>`;
    const priceB = k === 'manual' ? `<button data-a="edit-manual" ${id} id="e-${i.id}">${PEN}Zmień</button>` : p ? `<button data-a="price" ${id} id="p-${i.id}" aria-label="Zmień cenę: ${esc(i.name)}, ${priceText(p)}">${p.price === null ? 'Dodaj<br>cenę' : `<span class="num">${PEN}${money(p.price)}</span><small>za ${C.packLabel(p)}</small>`}</button>` : '';
    return `<div class="item">${box}<div class="n top"><div><span>${esc(i.name)}</span>${p?.samplePrice ? ' <span class="tag">cena przykładowa</span>' : ''}</div><div class="sum num">${sum}</div></div><small class="info">${info.join('<br>')}</small><div class="acts">${priceB}${home}</div>${note.length ? `<div class="note"><span class="tag w">${note.join(' ')}</span>${p ? ` <button class="link" data-a="product" data-id="${i.id}">Popraw produkt</button>` : ''}</div>` : ''}</div>`;
  }
  function editItem(k, id, fn) {
    const key = listKey(), l = getList(key);
    if (k === 'manual') { const m = l.manual.find(x => x.id === id); if (m) fn(m); } else { const s = l.items[id] || { bought: false, home: false, have: null, dim: null, name: '', dept: 'Inne' }; const it = shopFor(...period()).items.find(x => x.kind === 'plan' && x.id === id); fn(s, it); l.items[id] = s; }
    saveList(key, l); render();
  }
  function priceSheet(id) {
    const p = D.products.get(id), d = sheet(p.name, `<label>Cena za ${C.packLabel(p)} (zł)<input id="np" inputmode="decimal" autocomplete="off" value="${p.price === null ? '' : num2(p.price)}"></label><p class="hint">Nowa cena zapisze się też w produktach i przeliczy wszystkie koszty.</p>`, '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="nok">Zapisz cenę</button>', { focus: '#np', enter: true, dirty: () => inp.value !== start });
    const inp = $('#np', d), start = inp.value; inp.select();
    const save = () => { const v = parseNum(inp.value); if (v === null || Number.isNaN(v)) { $('.err', d).textContent = 'Wpisz cenę, na przykład 3,50.'; return; }
      const cur = D.products.get(id), price = C.round2(v); if (cur && (cur.price !== price || cur.samplePrice)) Store.put('products', id, { ...cur, price, priceDate: cur.price === price ? cur.priceDate : today(), sample: false, samplePrice: false }); d.close(); render(); toast('Cena zapisana'); };
    $('#nok', d).onclick = save;
  }
  function manualSheet(id) {
    const key = listKey(), m = (id && getList(key).manual.find(x => x.id === id)) || { name: '', qty: 1, price: null, dept: 'Inne' };
    const d = sheet(id ? 'Zmień pozycję' : 'Dopisz rzecz spoza planu', `<label>Co kupić?<input id="an" maxlength="200" autocomplete="off" value="${esc(m.name)}"></label><div class="two"><label>Ilość<input id="aq" inputmode="decimal" autocomplete="off" value="${raw(m.qty)}"></label><label>Cena za 1 (zł)<input id="ap" inputmode="decimal" autocomplete="off" value="${m.price === null ? '' : num2(m.price)}"></label></div><p class="hint">Bez ceny pozycja będzie oznaczona, a suma pokazana jako niepełna.</p><label>Dział sklepu<select id="ad">${deptOpts(m.dept)}</select></label>`,
      `<p class="err grow" style="flex-basis:100%" role="alert"></p>${id ? '<button class="del" id="adel">Usuń</button>' : '<button data-close>Anuluj</button>'}<button class="pri" id="aok">Zapisz</button>`, { focus: '#an', enter: true, dirty: () => state() !== start });
    const state = () => ['#an', '#aq', '#ap', '#ad'].map(x => $(x, d).value).join('|'), start = state();
    if (id) $('#adel', d).onclick = () => { const l = getList(key), old = structuredClone(l); l.manual = l.manual.filter(x => x.id !== id); saveList(key, l); d.close(); render(); toast('Pozycja usunięta', () => saveList(key, old)); };
    $('#aok', d).onclick = () => {
      const name = $('#an', d).value.trim(), q = parseNum($('#aq', d).value), pr = parseNum($('#ap', d).value), err = x => { $('.err', d).textContent = x; };
      if (!name) return err('Wpisz nazwę.'); if (!(q > 0)) return err('Podaj ilość większą od zera.'); if (Number.isNaN(pr)) return err('Cena jest nieprawidłowa. Wpisz na przykład 3,50.');
      const l = getList(key), x = { name, qty: q, price: pr === null ? null : C.round2(pr), dept: $('#ad', d).value }, cur = l.manual.find(y => y.id === id);
      if (cur) Object.assign(cur, x); else l.manual.push({ id: uid(), bought: false, home: false, ...x });
      saveList(key, l); d.close(); render();
    };
  }
  function rangeSheet() {
    const d = sheet('Zakres dat', `<div class="two"><label>Od<input type="date" id="rfrom" value="${ui.from}"></label><label>Do<input type="date" id="rto" value="${ui.to}"></label></div>`, '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="rok">Pokaż listę</button>');
    $('#rok', d).onclick = () => {
      const a = $('#rfrom', d).value, b = $('#rto', d).value, err = m => { $('.err', d).textContent = m; };
      if (!C.isDate(a) || !C.isDate(b)) return err('Wybierz obie daty.');
      if (b < a) return err('Data „do” nie może być wcześniejsza niż „od”.');
      if (range(a, b).length > 366) return err('Wybierz najwyżej rok.');
      d.close(); setRange(a, b);
    };
  }
  async function setRange(from, to) {
    const old = listKey(), key = from + '_' + to, l = D.lists.get(old);
    if (key !== old && l && !D.lists.has(key)) {
      if (await ask('Przenieść odhaczenia?', '<p>Na dotychczasowej liście są odhaczone lub dopisane rzeczy. Przenieść je na listę z nowymi datami?</p>', [['Zacznij od nowa', 0], ['Przenieś', 1, 'pri']])) Store.put('lists', key, structuredClone(l));
    }
    ui.from = from; ui.to = to; keepUi(); render();
  }

  // ---- kopia danych i przykłady ----
  function dataSheet() {
    const d = sheet('Kopia danych', `<div class="panel"><h3>Zapisz kopię</h3><p class="hint" style="margin:6px 0 12px">Plik zawiera wszystkie produkty, przepisy, plan i listy zakupów. Trzymaj go w bezpiecznym miejscu.</p><button class="pri" id="ex" style="width:100%">Zapisz kopię do pliku</button></div>
      <div class="panel"><h3>Przywróć z kopii</h3><p class="hint" style="margin:6px 0 12px">Dane z pliku zastąpią wszystko, co jest teraz w aplikacji.</p><button id="im" style="width:100%">Wybierz plik z kopią</button><input type="file" id="imf" accept=".json,application/json,text/plain" hidden></div>
      ${hasSamples() ? '<div class="panel"><h3>Przykłady</h3><p class="hint" style="margin:6px 0 12px">Przykładowe produkty mają wymyślone ceny.</p><button class="del" data-a="del-samples" style="width:100%">Usuń przykłady</button></div>' : ''}<p class="err" role="alert"></p>`);
    const err = m => { $('.err', d).textContent = m; };
    $('#ex', d).onclick = async () => {
      err('');
      const text = JSON.stringify({ app: 'planer-posilkow', version: 1, date: new Date().toISOString(), data: Object.fromEntries(C.COLS.map(c => [c, Object.fromEntries(D[c])])) }, null, 1), filename = `planer-posilkow-${today()}.json`;
      try {
        if (Store.local) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
        else { const dl = await window.claude.use('downloads'); if (!dl) throw 0; await dl.save({ filename, data: text }); }
        toast('Kopia gotowa: ' + filename);
      } catch (e) { console.warn('kopia', e && e.code); err('Plik nie został zapisany. Spróbuj jeszcze raz, a jeśli to się powtarza, otwórz planer w przeglądarce na komputerze.'); }
    };
    $('#im', d).onclick = () => $('#imf', d).click();
    $('#imf', d).onchange = async e => {
      const file = e.target.files[0]; e.target.value = ''; err(''); if (!file) return;
      let b; try { b = C.readBackup(await file.text()); } catch (x) { return err(x.message); }
      const n = x => `${x.products.size} ${plural(x.products.size, 'produkt', 'produkty', 'produktów')}, ${x.recipes.size} ${plural(x.recipes.size, 'przepis', 'przepisy', 'przepisów')}, ${x.days.size} ${plural(x.days.size, 'zaplanowany dzień', 'zaplanowane dni', 'zaplanowanych dni')}`;
      if (!await ask('Przywrócić dane z pliku?', `<p>W pliku: <b>${n(b.data)}</b>${C.isDate(b.date.slice(0, 10)) ? `, kopia z ${dNum(b.date.slice(0, 10))}` : ''}.</p><p>Teraz w aplikacji: <b>${n(D)}</b>.</p>${b.skipped ? `<p class="warn">Uszkodzone pozycje, które zostaną pominięte: ${b.skipped}.</p>` : ''}<div class="warn">Obecne dane zostaną zastąpione. Tego nie da się cofnąć.</div>`, [['Anuluj', 0], ['Zastąp dane', 1, 'pri']])) return;
      for (const c of C.COLS) { for (const [id, x] of b.data[c]) Store.put(c, id, x); for (const id of [...D[c].keys()]) if (!b.data[c].has(id)) Store.del(c, id); }
      d.close(); render(); toast('Dane przywrócone z kopii');
    };
  }
  function loadSamples() { const s = Samples(today()); for (const c of ['products', 'recipes']) for (const [id, x] of s[c]) Store.put(c, id, x); render(); toast('Przykłady wczytane'); }
  async function delSamples() {
    const rs = [...D.recipes].filter(([, r]) => r.sample).map(([id]) => id), own = [...D.recipes].filter(([, r]) => !r.sample).flatMap(([, r]) => r.ingredients.map(i => i.pid));
    const all = [...D.products].filter(([, p]) => p.sample).map(([id]) => id), ps = all.filter(id => !own.includes(id)), planned = rs.reduce((n, id) => n + usesRecipe(id).length, 0);
    if (!ps.length && !rs.length) { toast('Pozostałe przykładowe produkty są w Twoich przepisach, więc zostają.'); return; }
    if (!await ask('Usunąć przykłady?', `<p>Znikną: ${rs.length} ${plural(rs.length, 'przepis', 'przepisy', 'przepisów')} i ${ps.length} ${plural(ps.length, 'produkt', 'produkty', 'produktów')}. Przykłady, które zmieniłaś, zostają.</p>${all.length > ps.length ? `<p>Produkty użyte w Twoich przepisach też zostają (${all.length - ps.length}).</p>` : ''}${planned ? `<div class="warn">Przykładowe przepisy są w planie. Zniknie też stamtąd ${mealsWord(planned)}.</div>` : ''}`, [['Zostaw', 0], ['Usuń przykłady', 1, 'del']])) return;
    for (const [d, x] of [...D.days]) { const m = x.meals.filter(y => !rs.includes(y.rid)); if (m.length !== x.meals.length) saveDay(d, m); }
    rs.forEach(id => Store.del('recipes', id)); ps.forEach(id => Store.del('products', id));
    $$('dialog').forEach(x => x.close()); render(); toast('Przykłady usunięte');
  }

  // ---- rysowanie i zdarzenia ----
  const VIEWS = { plan: planView, przepisy: recipesView, produkty: productsView, zakupy: shopView };
  let loaded = false;
  function render() {
    if (!loaded) return;
    const a = document.activeElement, main = $('#main'), fid = main.contains(a) ? a.id : '', sel = fid && a.type === 'search' ? a.selectionStart : null;
    main.innerHTML = VIEWS[ui.tab]();
    if (fid) { const n = document.getElementById(fid); if (n) { n.focus({ preventScroll: true }); if (sel !== null) n.setSelectionRange(sel, sel); } }
    $$('#nav a').forEach(x => (x.hash === '#' + ui.tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
  }
  const route = () => { const t = location.hash.slice(1), old = ui.tab; ui.tab = VIEWS[t] ? t : 'plan'; render(); if (old !== ui.tab) scrollTo(0, 0); };
  const shift = (v, s, n) => (v === 'week' ? addDays(s, 7 * n) : C.addMonths(s, n));
  const act = {
    view(b) { ui.view = b.dataset.v; keepUi(); }, now() { ui.date = today(); }, go(b) { ui.date = shift(ui.view === 'month' ? 'month' : 'week', ui.date, +b.dataset.n); },
    pick(b) { ui.date = b.dataset.d; if (b.dataset.scroll && !wide.matches) queueMicrotask(() => $('#daypanel').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })); },
    'open-day'(b) { ui.date = b.dataset.d; ui.view = 'day'; scrollTo(0, 0); },
    rcat(b) { ui.rcat = b.dataset.v; }, sview(b) { ui.sview = b.dataset.v; keepUi(); }, sgo(b) { ui.sdate = shift(ui.sview, ui.sdate, +b.dataset.n); }
  };
  const edit = {
    'add-meal'(b) { const { d, c } = b.dataset; ui.date = d; pickRecipe(d, c, rid => mealSheet(d, { id: uid(), rid, cat: c, servings: D.recipes.get(rid).servings }, true)); },
    meal(b) { const m = D.days.get(b.dataset.d)?.meals.find(x => x.id === b.dataset.id); if (m) mealSheet(b.dataset.d, m); },
    'copy-day': copyDay, 'copy-week': copyWeek, recipe: b => recipeSheet(b.dataset.id), 'new-recipe': () => recipeEditor(), product: b => productForm(b.dataset.id), 'new-product': () => productForm(null, {}),
    'load-samples': loadSamples, 'del-samples': delSamples, data: dataSheet, range: rangeSheet, price: b => priceSheet(b.dataset.id), 'add-manual': () => manualSheet(), 'edit-manual': b => manualSheet(b.dataset.id),
    home: b => editItem(b.dataset.k, b.dataset.id, s => { s.home = !s.home; if (s.home) { s.bought = false; if ('have' in s) s.have = null; } }),
    buy: b => editItem(b.dataset.k, b.dataset.id, (s, it) => { s.bought = b.checked; s.home = false; if (it) { s.have = b.checked ? it.target : null; s.dim = b.checked ? it.dim || null : null; s.name = it.name; s.dept = it.dept; } })
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (act[b.dataset.a]) { act[b.dataset.a](b); render(); return; }
    if (!Store.ready) { e.preventDefault(); toast('Poczekaj chwilę, dane jeszcze się wczytują.'); return; }
    edit[b.dataset.a]?.(b);
  });
  $('#main').addEventListener('input', e => { if (e.target.id === 'rq') { ui.rq = e.target.value; $('#list').innerHTML = recipesList(); } if (e.target.id === 'pq') { ui.pq = e.target.value; $('#list').innerHTML = productsList(); } });
  $('#main').addEventListener('change', e => { const i = e.target.id; if (i === 'psort') { ui.psort = e.target.value; keepUi(); $('#list').innerHTML = productsList(); } });
  addEventListener('hashchange', route); wide.addEventListener('change', render);
  // po północy „dzisiaj” ma być aktualne
  let day = today(); document.addEventListener('visibilitychange', () => { if (!document.hidden && day !== today()) { if (ui.date === day) ui.date = today(); day = today(); render(); } });

  const banner = m => { const b = $('#banner'); b.hidden = !m; b.textContent = m || ''; };
  Store.onstatus = s => {
    $('#status').textContent = { ok: 'Zapisano', saving: 'Zapisuję…', retry: 'Czekam na internet', fail: 'Nie zapisano' }[s];
    if (s === 'fail') { banner('Ostatnie zmiany nie zapisały się. Nie zamykaj strony i zrób kopię danych. '); const b = document.createElement('button'); b.textContent = 'Spróbuj ponownie'; b.onclick = () => { banner(null); Store.retry(); }; $('#banner').append(b); }
  };
  Store.onchange = () => { if (Store.ready || C.COLS.some(c => D[c].size)) { loaded = true; render(); } };
  ui.tab = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'plan';
  // Po wgraniu nowej wersji strony przywróć widok i niedokończony przepis.
  const hot = window.claude?.hot;
  hot?.snapshot(() => { const d = draft && $('#rn') ? structuredClone(draft) : null; if (d) { d.r.name = $('#rn').value; d.r.cats = $$('[id^=rk-]:checked').map(x => x.value); d.r.servings = parseNum($('#serv').value) || d.r.servings; d.r.steps = $('#rs').value; d.r.notes = $('#rno').value; } return { ui: { ...ui }, draft: d }; });
  const boot = s => { if (s?.ui) Object.assign(ui, s.ui); Store.start(banner).then(() => {
    if (!s?.draft) return; const w = setInterval(() => { if (!Store.ready) return; clearInterval(w); recipeEditor(s.draft.id, s.draft.r, null, true); }, 100); }); };
  hot?.ready ? hot.ready(boot) : boot(hot?.data);
})();
