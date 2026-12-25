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
  const dayMeals = d => C.eatenOn(d, D.days).filter(m => D.recipes.has(m.rid)); // także to, co ugotowano wcześniej na ten dzień
  const mealsIn = (a, b) => { const out = []; for (const [d, x] of D.days) if (d >= addDays(a, -C.MORE) && d <= b) for (const m of x.meals) if (D.recipes.has(m.rid)) for (const e of C.eatDates(m, d)) if (e >= a && e <= b) out.push({ ...m, date: e }); return out; };
  const saveDay = (d, meals) => (meals.length ? Store.put('days', d, { meals }) : Store.del('days', d));
  const emptyList = () => ({ items: {}, manual: [] });
  const getList = k => structuredClone(D.lists.get(k) || emptyList());
  const saveList = (k, l) => {
    for (const [id, s] of Object.entries(l.items)) if (!s.home && !s.parts.length && s.hq === undefined) delete l.items[id];
    Object.keys(l.items).length || l.manual.length ? Store.put('lists', k, l) : Store.del('lists', k);
  };
  const shopFor = (a, b) => C.shopList(a, b, { ...D, today: today() });
  const UNIT5 = ['g', 'kg', 'ml', 'l', 'szt'], piece = d => d === 'm' || d === 's'; // piece: da się przeliczyć wagą 1 sztuki
  const usesProduct = pid => [...D.recipes].filter(([, r]) => r.ingredients.some(i => i.pid === pid));
  const stockOf = pid => [...D.stock].filter(([, s]) => s.pid === pid);
  const per = p => C.packLabel(p).replace('porcja', 'porcję');
  const usesRecipe = rid => { const out = []; for (const [d, x] of D.days) for (const m of x.meals) if (m.rid === rid) out.push(...C.eatDates(m, d)); return out.sort(); };
  const byName = (a, b) => a[1].name.localeCompare(b[1].name, 'pl');
  const norm = s => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const priceText = p => (p.price === null ? 'brak ceny' : `${money(p.price)} / ${C.packLabel(p)}`);
  const missText = list => list.map(m => `${m.name} (${REASON[m.reason]})`).join(', ');
  const warnBox = list => (list.length ? `<div class="warn"><b>Suma jest niepełna.</b> Nie policzono: ${esc(missText(list))}.</div>` : '');

  // ---- okna ----
  // Klawiatura telefonu zasłania dół ekranu. Okno z polami od razu otwiera się u góry (żeby nie przeskakiwało pod palcem), mieści się nad klawiaturą, a pole przewija się na widoczne miejsce.
  // Gdy przeglądarka nie podaje wysokości klawiatury (np. planer otwarty wewnątrz Claude), pod treścią pojawia się zapas miejsca do przewinięcia.
  const vv = window.visualViewport, touch = matchMedia('(pointer:coarse)'), TYPED = 'input:not([type=checkbox],[type=radio],[type=date],[type=file]), textarea';
  function fitKeyboard() {
    const r = document.documentElement, free = vv && vv.scale < 1.05 ? vv.height : innerHeight;
    r.style.setProperty('--free', free + 'px'); r.style.setProperty('--top', (vv && vv.scale < 1.05 ? vv.offsetTop : 0) + 'px'); r.classList.toggle('kb', innerHeight - free > 120);
  }
  function showField(el) {
    const d = el.closest('dialog.typing'), body = d && $('.body', d); if (!body || !body.contains(el) || document.activeElement !== el) return;
    const b = body.getBoundingClientRect(), f = el.getBoundingClientRect(), known = document.documentElement.classList.contains('kb') || innerHeight < 560;
    const low = known ? b.bottom - 12 : Math.min(b.bottom, innerHeight * 0.42); // połowa ekranu może być pod klawiaturą
    if (!known && f.bottom > low) d.classList.add('pad');
    if (f.bottom > low || f.top < b.top + 8) body.scrollTop += f.top - b.top - Math.max(8, Math.min(56, low - b.top - f.height));
  }
  vv?.addEventListener('resize', () => { fitKeyboard(); if (document.activeElement?.matches?.(TYPED)) showField(document.activeElement); }); vv?.addEventListener('scroll', fitKeyboard); fitKeyboard();
  document.addEventListener('focusin', e => {
    const d = e.target.closest?.('dialog'); if (!d || !touch.matches || !e.target.matches(TYPED)) return;
    requestAnimationFrame(() => showField(e.target)); setTimeout(() => showField(e.target), 350);
  });
  let closedAt = -1e9;
  document.addEventListener('click', e => { if (e.isTrusted && e.detail > 0 && performance.now() - closedAt < 350 && !e.target.closest('dialog, #toast')) { e.preventDefault(); e.stopPropagation(); } }, true);
  function sheet(title, body, foot, opt = {}) {
    const d = document.createElement('dialog');
    d.innerHTML = `<header><h2>${esc(title)}</h2><button class="ico" data-close aria-label="Zamknij">×</button></header><div class="body">${noDbl(body)}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
    d.setAttribute('aria-label', title); if (opt.cls) d.className = opt.cls;
    if (opt.enter) d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox],[type=date])')) { e.preventDefault(); if (!e.repeat) $('footer .pri', d).click(); } });
    d.tryClose = async () => { if (!opt.dirty || !opt.dirty() || await ask('Porzucić zmiany?', '<p>Wpisane zmiany nie zostały zapisane.</p>', [['Porzuć zmiany', 1, 'del'], ['Wróć do edycji', 0, 'pri']])) d.close(); else last?.isConnected && last.focus(); };
    let last = null; d.addEventListener('focusin', e => { if (e.target.matches('input, select, textarea')) last = e.target; });
    d.addEventListener('cancel', e => { e.preventDefault(); d.tryClose(); });
    let down = null; d.addEventListener('pointerdown', e => { down = e.target; });
    d.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === d && down === d)) d.tryClose(); });
    let gone = false; const end = () => { if (gone) return; gone = true; closedAt = performance.now(); d.remove(); opt.onclose?.(); };
    d.addEventListener('close', end); const shut = d.close.bind(d); d.close = () => { shut(); end(); };
    if (touch.matches && (opt.typing || $(TYPED, d))) d.classList.add('typing');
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
  const noDbl = s => s.replace(/szt\.(<\/b>)?\./g, 'szt.$1'); // bez podwójnej kropki po „szt.”
  const hush = () => { const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); }; // nowa czynność unieważnia „Cofnij” poprzedniej
  function toast(text, undo, label = 'Cofnij') {
    text = noDbl(text); const t = $('#toast'); clearTimeout(toastT);
    if (t.matches(':popover-open')) t.hidePopover();
    t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button>${label}</button>` : ''}`;
    if (undo) $('button', t).onclick = () => { t.hidePopover(); undo(); render(); };
    t.showPopover(); toastT = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), undo ? 8000 : 3500);
  }
  const snapDays = () => { const old = new Map(D.days); return () => { for (const d of new Set([...old.keys(), ...D.days.keys()])) if (old.get(d) !== D.days.get(d)) saveDay(d, old.get(d)?.meals || []); }; };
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
      <p class="hint">Posiłki: wartość zużytych składników. Zakupy: cena pełnych opakowań. Kwota za miesiąc może wzrosnąć, jeśli kupujesz co tydzień.</p></section>${miss.length ? warnBox(miss) : ''}`;
  }
  const mealBtn = (d, m) => {
    const r = D.recipes.get(m.rid), c = C.recipeCost(r, m.servings, D.products);
    return `<button class="meal" id="m-${m.id}-${d}" data-a="meal" data-d="${m.cook}" data-on="${d}" data-id="${m.id}"><span>${esc(r.name)}<small>${portions(C.round2(m.servings))} · ${money(c.sum)}${c.missing.length ? ' · niepełna' : ''}</small>${m.cook !== d ? `<small>z gotowania: ${dWk(m.cook)} ${dShort(m.cook)}</small>` : m.more ? `<small>${d < today() ? 'ugotowane' : 'gotujesz'} na ${C.times(m)} dni</small>` : ''}</span></button>`;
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
  // ---- doradca ----
  const stockNow = () => C.stockState(today(), D).filter(s => s.now > 0);
  const tooLate = e => C.daysTo(today(), e) < 0;
  const isVeg = v => v === 'Warzywa i owoce';
  const boughtOn = e => { const n = C.daysTo(e, today()); return `kupione ${dShort(e)}${n === 0 ? ' (dzisiaj)' : n === 1 ? ' (wczoraj)' : n > 1 ? ` (${n} dni temu)` : ''}`; };
  const expText = e => { const n = C.daysTo(today(), e); return n < 0 ? `po terminie od ${dShort(e)}` : n === 0 ? 'zużyj dzisiaj' : n === 1 ? 'zużyj do jutra' : `zużyj do ${dShort(e)}`; };
  const isSoon = e => !!e && C.daysTo(today(), e) <= 3;
  const few = (l, n) => l.slice(0, l.length === n + 1 ? n + 1 : n).join(', ') + (l.length > n + 1 ? ` i jeszcze ${l.length - n}` : '');
  // Propozycje, które zużywają coś z zapasów, od najlepszej. Posiłek, który jest już w tym tygodniu, schodzi niżej.
  function advise(date, ok = () => true) {
    if (date < today() || !D.stock.size) return [];
    const adv = C.advisor(date, today(), D), w = monday(date), week = new Set(mealsIn(w, addDays(w, 6)).map(m => m.rid));
    return [...D.recipes].filter(([, r]) => ok(r)).map(([id, r]) => ({ id, r, ...adv(r, r.servings) })).filter(x => x.used.length || x.unsure.length)
      .map(x => ({ ...x, score: x.score - (week.has(x.id) ? 1.5 : 0) })).sort((a, b) => b.score - a.score || a.r.name.localeCompare(b.r.name, 'pl'));
  }
  const buyText = (x, n) => [x.all && '<span class="tag ok">Masz wszystko</span>', x.missing.length && `Dokupisz${x.cost ? ` za <span class="num">${x.partial ? 'co najmniej ' : ''}${money(x.cost)}</span>` : ''}: ${esc(few(x.missing, n))}${!x.cost && x.partial ? ' (brak ceny)' : ''}`,
    x.listed.length && `Do kupienia, już na liście: ${esc(few(x.listed, n))}`];
  const useText = (x, k) => { const m = new Map(); for (const u of x.used) if (!m.has(u.pid)) m.set(u.pid, u); return few([...m.values()].map(u => u.name + (isSoon(u.exp) ? ` (${expText(u.exp)})` : '')), k); };
  const pieces = u => u.dim !== 'v' && C.dimOf(D.products.get(u.pid)) !== 'v';
  const advLines = (x, n = 3) => { const l = [x.used.length && 'Masz: ' + esc(useText(x, n)), ...x.unsure.map(u => `Masz: ${esc(u.name)}, ${qty(u.q, u.dim)}${isSoon(u.exp) ? ` (${expText(u.exp)})` : ''}, ale posiłek liczy to w innej jednostce`), ...buyText(x, n),
    x.later.length && `Potem zabraknie: ${esc(few([...new Map(x.later.map(u => [u.name, `${u.name} (${dWk(u.d)} ${dShort(u.d)})`])).values()], n))}`]; return l.filter(Boolean).map(t => `<small class="adv">${t}</small>`).join(''); };
  const advCard = (x, c, attr) => `<button class="card" ${attr} data-id="${x.id}" data-c="${c}"><span class="t">${esc(x.r.name)} <span class="tag cat c-${c}">${cat(c).name}</span>${advLines(x)}</span><span class="plus" aria-hidden="true">+</span></button>`;
  function adviceBox() {
    const w = monday(ui.date), [a, b] = ui.view === 'day' ? [ui.date, ui.date] : ui.view === 'week' ? [w, addDays(w, 6)] : monthRange(ui.date);
    if (!D.recipes.size || b < today()) return '';
    const have = stockNow(); if (!have.length) return '<section class="panel row"><span class="grow hint" style="flex-basis:200px">Wpisz, co masz w lodówce i zamrażarce. Doradca podpowie, co z tego zrobić.</span><button data-a="go-stock">Wpisz produkty</button></section>';
    const date = ui.date < today() ? today() : ui.date, meals = dayMeals(date), empty = r => r.cats.find(c => !meals.some(m => m.cat === c));
    const list = advise(date, empty).filter(x => !meals.some(m => m.rid === x.id)).slice(0, wide.matches ? 3 : 2), soon = have.filter(s => isSoon(s.exp) && !s.late && s.free > 0);
    // Na telefonie plan dnia jest ważniejszy: gdy są już posiłki (i w widoku tygodnia), doradca zajmuje jeden wiersz.
    if (!wide.matches && (ui.view === 'week' || meals.length)) return `<section class="panel advice mini" aria-label="Doradca"><p class="soon">${soon.length ? `<b>Zużyj wkrótce:</b> ${esc(few([...new Set(soon.map(s => s.p.name))], 2))}` : list.length ? `Z tego, co masz: ${esc(list[0].r.name)}` : 'Co zrobić z tego, co masz?'}</p><button data-a="advice" data-d="${date}" id="advice">Pomysły</button></section>`;
    return `<section class="panel advice" aria-label="Doradca"><div class="row sp"><h3>Z tego, co masz</h3><button class="link" data-a="advice" data-d="${date}" id="advice">Więcej</button></div>
      <p class="hint">Doradca na dzień: ${dWk(date)} ${dShort(date)}</p>${soon.length ? `<p class="soon"><b>Zużyj wkrótce:</b> ${esc(few(soon.map(s => `${s.p.name} (${expText(s.exp).replace('zużyj ', '')})`), 4))}</p>` : ''}
      ${list.length ? `<div class="cards">${list.map(x => advCard(x, empty(x.r), `data-a="adv-add" data-d="${date}"`)).join('')}</div>` : `<p class="hint nope">${CATS.every(c => meals.some(m => m.cat === c.id)) ? 'Ten dzień jest już zaplanowany.' : 'Na wolne miejsca w tym dniu nie mam propozycji z tego, co masz.'}</p>`}</section>`;
  }
  const freeCat = (r, d) => r.cats.find(c => !dayMeals(d).some(m => m.cat === c)) || r.cats[0] || 'obiad';
  function adviceSheet(date) {
    const d = sheet('Doradca', `<label>Na jaki dzień planujesz?<input type="date" id="ad-d" value="${date}" min="${today()}"></label><div id="ad-l"></div>`, '', { cls: 'tall' });
    const draw = () => {
      const t = $('#ad-d', d).value; if (!C.isDate(t) || t < today()) { $('#ad-l', d).innerHTML = '<p class="hint">Wybierz dzisiejszy albo późniejszy dzień.</p>'; return; }
      const here = dayMeals(t), have = stockNow(), list = advise(t).filter(x => !here.some(m => m.rid === x.id)), soon = have.filter(s => isSoon(s.exp) && !s.late && s.free > 0), late = have.filter(s => s.late);
      const lone = [...new Map(have.filter(s => s.p && s.free > 0 && !s.late && !usesProduct(s.pid).length).map(s => [s.pid, s])).values()];
      $('#ad-l', d).innerHTML = `${late.length ? `<div class="warn">Po terminie: ${esc(late.map(s => s.p.name).join(', '))}. Doradca tego nie proponuje.</div>` : ''}${soon.length ? `<p class="soon"><b>Zużyj wkrótce:</b> ${esc(soon.map(s => `${s.p.name}, ${qty(s.free, s.dim)} (${expText(s.exp).replace('zużyj ', '')})`).join('; '))}</p>` : ''}
        ${list.length ? `<p class="hint">Na górze są posiłki, które zużyją to, co najszybciej się zepsuje, i wymagają najmniej zakupów. „Dokupisz za” to dopłata do listy zakupów na ten tydzień. Produkty zajęte przez inne posiłki z planu są już odjęte.</p><div class="cards one">${list.map(x => advCard(x, freeCat(x.r, t), '')).join('')}</div>` : `<p class="empty">${have.length ? 'Żadna z Twoich propozycji nie zużyje w tym dniu tego, co masz.' : 'Lodówka i zamrażarka są puste.'}</p>`}
        ${lone.length ? `<div class="panel"><h3>Bez propozycji</h3><p class="hint" style="margin:4px 0 10px">Te produkty masz, ale nie używa ich żadna propozycja. Naciśnij produkt, żeby dodać z nim posiłek.</p><div class="chips">${lone.map(s => `<button data-lone="${s.pid}">+ ${esc(s.p.name)}</button>`).join('')}</div></div>` : ''}`;
    };
    draw(); $('#ad-d', d).oninput = draw;
    $('#ad-l', d).onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const t = $('#ad-d', d).value;
      if (b.dataset.lone) { const p = D.products.get(b.dataset.lone); recipeEditor(null, { name: '', cats: [], servings: 2, ingredients: [{ pid: b.dataset.lone, q: '', unit: baseUnit(p), name: p.name }] }, () => { draw(); toast('Propozycja zapisana'); }); return; }
      const r = D.recipes.get(b.dataset.id); d.close(); mealSheet(t, { id: uid(), rid: b.dataset.id, cat: b.dataset.c, servings: r.servings }, true, true);
    };
  }

  function planView() {
    const v = ui.view, w = monday(ui.date);
    const title = v === 'month' ? mName(ui.date) : span(w, addDays(w, 6));
    const head = `<div class="tools">${seg('view', v, [['day', 'Dzień'], ['week', 'Tydzień'], ['month', 'Miesiąc']])}${periodNav('go', title, v === 'month' ? 'miesiąc' : 'tydzień', `<button data-a="now" id="now"${ui.date === today() ? ' disabled' : ''}>Dzisiaj</button>`)}</div>`;
    const copyW = mealsIn(w, addDays(w, 6)).length ? `<div class="row sp"><span class="hint">Plan tygodnia ${span(w, addDays(w, 6))}</span><button data-a="copy-week" id="copy-week">Kopiuj tydzień</button></div>` : '';
    const start = !D.recipes.size ? starter() : '';
    const adv = adviceBox();
    if (v === 'week') return head + start + adv + costsBox() + copyW + weekView();
    if (v === 'month') return head + start + `<div class="split"><div>${monthGrid()}${costsBox()}</div><div>${adv}${dayPanel(ui.date)}${copyW}</div></div>`;
    return head + strip() + start + (wide.matches ? `<div class="split">${dayPanel(ui.date)}<div>${adv}${costsBox()}${copyW}</div></div>` : adv + dayPanel(ui.date) + costsBox() + copyW);
  }
  const starter = () => `<section class="panel"><h3>Zacznij od propozycji posiłków</h3><p class="hint" style="margin:6px 0 12px">Propozycja to nazwa posiłku i jego składniki. Gdy dodasz ją do planu, składniki same trafią na listę zakupów. Przykłady usuniesz później jednym przyciskiem.</p><div class="row"><button class="pri" data-a="new-recipe">+ Dodaj propozycję</button>${D.products.size ? '' : '<button data-a="load-samples">Wczytaj przykłady</button>'}</div></section>`;

  // ---- widok: propozycje posiłków (w danych: recipes) ----
  const rCost = r => { const c = C.recipeCost(r, r.servings, D.products); return { ...c, one: C.recipeCost(r, 1, D.products).sum }; };
  function recipeCard([id, r], attr = 'data-a="recipe"', extra = '') {
    const c = rCost(r);
    return `<button class="card" ${attr} data-id="${id}"><span class="t">${esc(r.name)}<small>${r.ready ? esc(cap(haveText(freeStock(r.ingredients[0]?.pid, today())) || (hasAny(r.ingredients[0]?.pid) ? 'wszystko jest już w planie' : 'nie masz teraz w zapasach'))) : `${r.ingredients.length} ${plural(r.ingredients.length, 'składnik', 'składniki', 'składników')} na ${portions(r.servings).replace('porcja', 'porcję')}`}</small>${extra}${r.sample ? '<span class="tag">przykład</span>' : ''}</span><span class="p">${r.ingredients.length && !c.sum && c.missing.length ? '<span class="tag w">brak cen</span>' : r.ingredients.length ? `<span class="num">${money(c.one)}</span><small>za porcję</small>` : '<span class="tag w">bez składników</span>'}${c.sum && c.missing.length ? '<span class="tag w">niepełna</span>' : ''}</span></button>`;
  }
  function recipesView() {
    return `<div class="row sp"><h2>Propozycje posiłków</h2><button class="pri" data-a="new-recipe" id="new-recipe">+ Dodaj propozycję</button></div>
      <input type="search" id="rq" placeholder="Szukaj posiłku" aria-label="Szukaj posiłku" value="${esc(ui.rq)}">
      <div class="chips"><button id="rc-all" data-a="rcat" data-v="" aria-pressed="${!ui.rcat}">Wszystkie</button>${CATS.map(c => `<button id="rc-${c.id}" class="cat c-${c.id}" data-a="rcat" data-v="${c.id}" aria-pressed="${ui.rcat === c.id}">${c.name}</button>`).join('')}</div>
      <div id="list">${recipesList()}</div>`;
  }
  const hasSamples = () => [...D.products.values(), ...D.recipes.values()].some(x => x.sample);
  const sampleBar = () => (hasSamples() ? `<div class="panel row sp" style="margin-top:20px"><span class="grow hint">Przykładowe produkty mają wymyślone ceny. Wpisz swoje albo usuń przykłady.</span><button class="del" data-a="del-samples">Usuń przykłady</button></div>` : '') + (ui.tab === 'propozycje' && noSamples().length ? '<button data-a="load-samples" style="width:100%;margin-top:14px">+ Dodaj przykładowe propozycje</button>' : '');
  // Przykładowe propozycje, których nie ma w aplikacji.
  const noSamples = () => { const names = new Set([...D.recipes.values()].map(r => norm(r.name))); return Samples(today()).recipes.filter(([id, r]) => !D.recipes.has(id) && !names.has(norm(r.name))); };
  function recipesList() {
    const q = norm(ui.rq.trim()), hit = [...D.recipes].filter(([, r]) => norm(r.name).includes(q)).sort(byName), all = hit.filter(([, r]) => !r.ready), done = ui.rcat ? [] : hit.filter(([, r]) => r.ready);
    if (!D.recipes.size) return starter();
    const out = CATS.filter(c => !ui.rcat || c.id === ui.rcat).map(c => { const l = all.filter(([, r]) => r.cats.includes(c.id)); return l.length ? `<section class="group"><h3 class="cat c-${c.id}">${c.name}</h3><div class="cards">${l.map(x => recipeCard(x)).join('')}</div></section>` : ''; }).join('');
    const none = ui.rcat ? [] : all.filter(([, r]) => !r.cats.length);
    const rest = none.length ? `<section class="group"><h3>Bez kategorii</h3><div class="cards">${none.map(x => recipeCard(x)).join('')}</div></section>` : '';
    const fin = done.length ? `<section class="group"><h3>Gotowe dania</h3><div class="cards">${done.map(x => recipeCard(x)).join('')}</div></section>` : '';
    return (out + rest + fin || `<p class="empty">Nie ma tu takiej propozycji.</p>`) + sampleBar();
  }
  const ingText = (i, k = 1) => { const [d, f] = C.UNITS[i.unit], q = i.qty * k; return i.unit === 'kg' || i.unit === 'l' ? num(q) + '\u00a0' + i.unit : qty(q * f, d); };
  function recipeSheet(id, servings, inMeal) {
    const r = D.recipes.get(id); if (!r) return;
    const n = servings || r.servings, k = n / r.servings, c = C.recipeCost(r, n, D.products), one = C.recipeCost(r, 1, D.products).sum;
    const d = sheet(r.name, `<div class="chips">${r.cats.map(x => `<span class="tag cat c-${x}">${cat(x).name}</span>`).join('')}${r.sample ? '<span class="tag">przykład</span>' : ''}</div>
      <div class="panel two"><div><span class="hint">Całość, ${portions(n)}</span><h2 class="num">${money(c.sum)}</h2></div><div><span class="hint">Jedna porcja</span><h2 class="num">${money(one)}</h2></div></div>${warnBox([...new Map(c.missing.map(m => [m.name, m])).values()])}
      <h3>Składniki</h3><ul class="lines panel">${r.ingredients.map(i => { const x = C.ingCost(i, k, D.products); return `<li><span>${esc(x.name)}</span><span class="num">${ingText(i, k)} · ${x.cost === null ? REASON[x.reason].replace(' jednostki', '') : money(x.cost)}</span></li>`; }).join('') || '<li class="hint">Nie ma jeszcze składników. Naciśnij „Edytuj”, żeby je dodać.</li>'}</ul>`,
    `<button class="del" data-x="del">Usuń</button><button data-x="dup">Powiel</button><button data-x="edit">Edytuj</button>${inMeal ? '' : '<button class="pri" data-x="plan" style="flex-basis:100%">Dodaj do planu</button>'}`);
    if (!inMeal) $('[data-x=plan]', d).onclick = () => { d.close(); planNew(id); };
    $('[data-x=del]', d).onclick = async () => { if (await removeRecipe(id)) d.close(); };
    $('[data-x=dup]', d).onclick = () => { d.close(); recipeEditor(null, { ...structuredClone(r), name: r.name + ' (kopia)', sample: false, ready: false }); };
    $('[data-x=edit]', d).onclick = () => { d.close(); recipeEditor(id, structuredClone(r)); };
  }
  const planNew = id => { const r = D.recipes.get(id); if (r) mealSheet(ui.date < today() ? today() : ui.date, { id: uid(), rid: id, cat: ui.rcat && r.cats.includes(ui.rcat) ? ui.rcat : r.cats[0] || 'obiad', servings: r.servings }, true, true); };
  async function removeRecipe(id) {
    const r = D.recipes.get(id), used = usesRecipe(id), next = used.filter(d => d >= today());
    const html = used.length ? `<div class="warn">Ta propozycja jest w planie: ${mealsWord(used.length)}${next.length ? `, najbliższy ${esc(dLong(next[0]))}` : ', wszystkie w przeszłości'}. Po usunięciu zniknie też z planu, a koszty i lista zakupów się zmienią.</div>` : '<p>Tej propozycji nie ma w planie.</p>';
    if (!await ask(`Usunąć „${r.name}”?`, html, [['Zostaw', 0], [used.length ? 'Usuń też z planu' : 'Usuń propozycję', 1, 'del']])) return false;
    const plan = snapDays(), stock = snapStock(), undo = () => { plan(); stock(); }; settle(r.ingredients.map(i => i.pid));
    for (const [d, x] of [...D.days]) if (x.meals.some(m => m.rid === id)) saveDay(d, x.meals.filter(m => m.rid !== id));
    Store.del('recipes', id); render(); toast('Propozycja usunięta', () => { Store.put('recipes', id, r); undo(); }); return true;
  }

  // Edytor propozycji
  let draft = null;
  function recipeEditor(id, r, done, restored) {
    draft = { id, r: r || { name: '', cats: ui.rcat ? [ui.rcat] : [], servings: 2, ingredients: [] } };
    const me = draft, f = me.r; f.ingredients.forEach(i => { i.q ??= raw(i.qty); });
    let start;
    const units = i => { const p = D.products.get(i.pid); if (i.nw || (p && C.bare(p))) return UNIT5; if (!p) return [i.unit]; const x = C.dimOf(p), l = x === 'p' ? ['porcja'] : x === 'v' ? ['ml', 'l'] : x === 'm' ? ['g', 'kg', 'szt'] : ['szt', 'g', 'kg']; return l.includes(i.unit) ? l : [...l, i.unit]; };
    const ingRow = (i, n) => `<div class="ing" data-n="${n}"><span class="nm">${esc(D.products.get(i.pid)?.name || i.name + (i.nw ? '' : ' (usunięty)'))}</span><button type="button" class="ico rm" data-x="rm" aria-label="Usuń składnik">×</button><input id="iq-${n}" inputmode="decimal" autocomplete="off" placeholder="Ilość" aria-label="Ilość" value="${esc(i.q)}"><select id="iu-${n}" aria-label="Jednostka">${units(i).map(u => `<option value="${u}"${u === i.unit ? ' selected' : ''}>${C.unitLabel(u)}</option>`).join('')}</select>${i.nw ? `<select class="dp" id="id-${n}" aria-label="Dział sklepu: ${esc(i.name)}">${deptOpts(i.dept)}</select>` : ''}<span class="c"></span></div>`;
    const d = sheet(id ? 'Edytuj propozycję' : 'Nowa propozycja posiłku', `<label>Nazwa posiłku<input id="rn" maxlength="200" autocomplete="off" value="${esc(f.name)}"></label>
      <div><b>Kategorie</b> <span class="hint">możesz wybrać kilka</span><div class="chips" style="margin-top:6px">${CATS.map(c => `<label class="cat c-${c.id}"><input type="checkbox" id="rk-${c.id}" value="${c.id}"${f.cats.includes(c.id) ? ' checked' : ''}>${c.name}</label>`).join('')}</div></div>
      <div><b>Na ile porcji są te składniki?</b>${stepper(f.servings)}</div>
      <div><h3 style="margin-bottom:8px">Składniki</h3><div id="ings"></div><button type="button" id="ai" style="margin-top:8px;width:100%">+ Dodaj składniki</button></div>
      <div class="panel" id="rcost"></div>`,
    `<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="rsave">Zapisz propozycję</button>`, { dirty: () => JSON.stringify(collect()) !== start, onclose: () => { if (draft === me) draft = null; } });
    const collect = () => { f.name = $('#rn', d).value; f.cats = $$('[id^=rk-]:checked', d).map(x => x.value); f.s = $('#serv', d).value; return f; };
    const rows = () => { $('#ings', d).innerHTML = f.ingredients.map(ingRow).join('') || '<p class="hint">Dodaj wszystko, co jest potrzebne do tego posiłku. Możesz wybrać kilka składników naraz.</p>'; costs(); };
    function costs() {
      const s = parseNum($('#serv', d).value); let sum = 0, bad = 0;
      f.ingredients.forEach((i, n) => {
        const el = $(`.ing[data-n="${n}"] .c`, d), q = parseNum(i.q);
        if (!(q > 0)) { el.textContent = 'Wpisz ilość.'; bad++; return; }
        if (i.nw) { bad++; el.innerHTML = 'Nowy produkt, wybierz dział sklepu. Brak ceny. <button type="button" class="link" data-x="weight">Dodaj cenę</button>'; return; }
        const c = C.ingCost({ ...i, qty: q }, 1, D.products);
        if (c.cost !== null) { sum += c.cost; el.textContent = 'Koszt: ' + money(c.cost); return; }
        bad++;
        const p = D.products.get(i.pid);
        el.innerHTML = c.reason === 'unit' && C.dimOf(p) !== 'v' && !['ml', 'l'].includes(i.unit) ? 'Żeby policzyć koszt, podaj ile waży 1 sztuka. <button type="button" class="link" data-x="weight">Podaj wagę sztuki</button>' : c.reason === 'price' ? 'Brak ceny. <button type="button" class="link" data-x="weight">Dodaj cenę</button>' : cap(REASON[c.reason]) + '.';
      });
      $('#rcost', d).innerHTML = `<div class="two"><div><span class="hint">Wszystkie składniki</span><h3 class="num">${money(C.round2(sum))}</h3></div><div><span class="hint">Jedna porcja</span><h3 class="num">${s > 0 ? money(C.round2(sum / s)) : 'podaj porcje'}</h3></div></div>${bad ? '<p class="hint" style="margin-top:6px">Suma jest niepełna, bo nie wszystkie składniki da się policzyć.</p>' : ''}`;
    }
    rows(); start = JSON.stringify(collect()); wireStep(d, costs);
    if (restored) start = '';
    $('#ings', d).addEventListener('input', e => { const i = f.ingredients[+e.target.closest('.ing').dataset.n]; if (e.target.id.startsWith('iq')) i.q = e.target.value; else if (e.target.id.startsWith('id')) i.dept = e.target.value; else i.unit = e.target.value; costs(); });
    $('#ings', d).addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const n = +b.closest('.ing').dataset.n;
      if (b.dataset.x === 'rm') { f.ingredients.splice(n, 1); rows(); return; }
      const i = f.ingredients[n]; if (i.nw) productForm(null, { name: i.name, unit: i.unit, dept: i.dept }, pid => { i.pid = pid; delete i.nw; rows(); }); else productForm(i.pid, {}, rows);
    });
    $('#ings', d).addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.id.startsWith('iq')) return; e.preventDefault(); const x = $(`#iq-${+e.target.id.slice(3) + 1}`, d); x ? x.focus() : e.target.blur(); });
    $('#ai', d).onclick = () => productPicker(f.ingredients, list => {
      const from = f.ingredients.length;
      for (const x of list) { const p = D.products.get(x.pid); f.ingredients.push(p ? { pid: x.pid, q: '', unit: baseUnit(p), name: p.name } : { pid: x.pid, nw: true, q: '', unit: 'g', dept: 'Inne', name: x.name }); }
      rows(); $(`#iq-${from}`, d)?.focus();
    });
    $('#rsave', d).onclick = () => {
      collect(); const s = parseNum(f.s), err = m => { $('.err', d).textContent = m; };
      if (!f.name.trim()) { $('#rn', d).focus(); return err('Wpisz nazwę posiłku.'); }
      if (!f.cats.length) return err('Zaznacz przynajmniej jedną kategorię.');
      if (!(s > 0)) return err('Podaj liczbę porcji większą od zera.');
      const n = f.ingredients.findIndex(i => !(parseNum(i.q) > 0));
      if (n >= 0) { $(`#iq-${n}`, d).focus(); return err(`Podaj ilość składnika: ${D.products.get(f.ingredients[n].pid)?.name || f.ingredients[n].name}.`); }
      for (const i of f.ingredients) {
        const p = D.products.get(i.pid);
        if (i.nw) {
          i.pid = makeProduct(i); delete i.nw;
        } else if (p && C.bare(p) && p.unit !== i.unit && !usesProduct(i.pid).some(([x]) => x !== id) && !stockOf(i.pid).length) Store.put('products', i.pid, { ...p, unit: i.unit });
      }
      const rid = id || uid(); if (id) settle();
      Store.put('recipes', rid, { name: f.name.trim(), cats: f.cats, servings: s, ...(f.steps && { steps: f.steps }), ...(f.notes && { notes: f.notes }), ...(f.ready && { ready: true }), sample: false,
        ingredients: f.ingredients.map(i => ({ pid: i.pid, qty: parseNum(i.q), unit: i.unit, name: D.products.get(i.pid)?.name || i.name })) });
      d.close(); render(); if (done) done(rid); else toast('Propozycja zapisana', () => planNew(rid), 'Dodaj do planu');
    };
  }
  const baseUnit = p => (C.bare(p) ? p.unit : { m: 'g', v: 'ml', s: 'szt', p: 'porcja' }[C.dimOf(p)]);
  function makeProduct(i) {
    const same = [...D.products].find(([, x]) => norm(x.name) === norm(i.name)); if (same) return same[0];
    Store.put('products', i.pid, { name: i.name, dept: i.dept, byWeight: false, packSize: null, unit: i.unit, price: null, pieceWeight: null, priceDate: null, sample: false, samplePrice: false }); return i.pid;
  }
  // Wybór wielu składników naraz. have: składniki, które już są w propozycji.
  function productPicker(have, cb, title = 'Dodaj składniki', hint = 'Zaznacz wszystko, co jest potrzebne.', prices = true) {
    const picked = [], fresh = [];
    const d = sheet(title, '<input type="search" id="ppq" placeholder="Wpisz nazwę, np. ser" aria-label="Szukaj składnika lub wpisz nowy" autocomplete="off" enterkeyhint="done" maxlength="200"><div id="ppl"></div>', '<button class="pri" id="ppok" disabled></button>', { focus: '#ppq', cls: 'tall', dirty: () => picked.length > 0 });
    const inp = $('#ppq', d);
    const draw = () => {
      const text = inp.value.trim(), q = norm(text), l = [...fresh, ...[...D.products].sort(byName)].filter(([, p]) => norm(p.name).includes(q));
      const known = l.some(([, p]) => norm(p.name) === q) || have.some(i => norm(i.name) === q);
      $('#ppl', d).innerHTML = `${text ? (known ? '' : `<button id="ppn" class="new">+ Dodaj nowy: ${esc(text)}</button>`) : '<p class="hint" style="margin-bottom:10px">' + hint + ' Jeśli czegoś nie ma na liście, wpisz nazwę u góry.</p>'}<div class="cards" style="grid-template-columns:1fr">${l.map(([id, p]) => {
        const old = have.some(i => i.pid === id), on = picked.some(x => x.pid === id);
        return `<button class="card pk" data-id="${id}" aria-pressed="${on || old}"${old ? ' disabled' : ''}><span class="mk" aria-hidden="true">${on || old ? '✓' : ''}</span><span class="t">${esc(p.name)}<small>${old ? 'już dodany' : p.dept || 'nowy produkt'}</small></span>${prices && p.dept && p.price !== null ? `<span class="num">${priceText(p)}</span>` : ''}</button>`;
      }).join('')}</div>`;
      const b = $('#ppok', d); b.disabled = !picked.length; b.textContent = picked.length ? `Dodaj wybrane (${picked.length})` : 'Dodaj wybrane';
    };
    const clear = () => { if (inp.value) { inp.value = ''; $('.body', d).scrollTop = 0; inp.focus(); } draw(); };
    const toggle = id => { const n = picked.findIndex(x => x.pid === id); if (n >= 0) picked.splice(n, 1); else picked.push({ pid: id, name: (D.products.get(id) || fresh.find(x => x[0] === id)[1]).name }); clear(); };
    const add = () => { const id = uid(), name = inp.value.trim(); fresh.push([id, { name }]); toggle(id); };
    draw(); inp.oninput = () => { draw(); $('.body', d).scrollTop = 0; };
    inp.onkeydown = e => { if (e.key !== 'Enter' || e.repeat || !inp.value.trim()) return; e.preventDefault(); const q = norm(inp.value.trim()), same = $$('.pk:not(:disabled)', d).find(b => norm((D.products.get(b.dataset.id) || fresh.find(x => x[0] === b.dataset.id)[1]).name) === q); if (same) { if (same.getAttribute('aria-pressed') === 'false') toggle(same.dataset.id); else clear(); } else if ($('#ppn', d) && !$('.pk', d)) add(); else inp.blur(); };
    $('#ppl', d).onclick = e => { if (e.target.closest('#ppn')) return add(); const b = e.target.closest('.pk'); if (!b || b.disabled) return; const id = b.dataset.id, typed = !!inp.value; toggle(id); if (!typed) $(`.pk[data-id="${id}"]`, d)?.focus({ preventScroll: true }); };
    $('#ppok', d).onclick = async () => {
      const text = inp.value.trim();
      if (text && !have.some(i => norm(i.name) === norm(text))) {
        const same = [...D.products, ...fresh].find(([, p]) => norm(p.name) === norm(text));
        if (!(same && picked.some(x => x.pid === same[0]))) { const v = await ask(`Dodać też „${text}”?`, '<p>Ta nazwa jest wpisana u góry, ale nie została jeszcze dodana.</p>', [['Bez tego', 2], ['Dodaj', 1, 'pri']]); if (!v) return; if (v === 1) { if (same) toggle(same[0]); else add(); } }
      }
      d.close(); cb(picked);
    };
  }

  // ---- widok: lodówka i zamrażarka (w danych: stock) ----
  const nameOf = s => s.p?.name || 'Usunięty produkt';
  function stockCard(s) {
    const plan = [...new Map(s.next.flatMap(u => u.names.map(n => [n + u.d, `${n} (${dWk(u.d)} ${dShort(u.d)})`]))).values()];
    return `<button class="card" data-a="stock" data-id="${s.id}" id="st-${s.id}"><span class="t">${esc(nameOf(s))}${s.exp ? `<br><span class="tag${isSoon(s.exp) ? ' w' : ''}">${expText(s.exp)}</span>` : ''}${s.buy && isVeg(s.p?.dept) ? `<small>${boughtOn(s.buy)}</small>` : ''}${plan.length ? `<small>W planie: ${esc(few(plan, 2))}</small>` : ''}</span><span class="p">${s.now === null ? '<span class="tag w">popraw ilość</span>' : `<span class="num">${qty(s.shown, s.dim)}</span>${s.aside ? `<small>odłożone ${qty(s.aside, s.dim)}</small>` : ''}${s.shown - s.free > 1e-6 ? `<small>${s.free > 0 ? `wolne ${qty(s.free, s.dim)}` : 'całość w planie'}</small>` : ''}`}</span></button>`;
  }
  function stockView() {
    const all = C.stockState(today(), D), live = all.filter(s => s.now !== 0), gone = all.filter(s => s.now === 0);
    return `<h2>Lodówka i zamrażarka</h2><p class="hint">Wpisz, co masz. Posiłki z planu same odejmą składniki, a lista zakupów pokaże tylko to, czego brakuje. Gdy ilość się nie zgadza, naciśnij produkt i ją popraw.</p>
      ${live.length && D.recipes.size ? '<button class="pri" data-a="advice" id="advice" style="width:100%">Co mogę z tego zrobić?</button>' : ''}<div class="places">${C.PLACES.map(p => { const l = live.filter(s => s.place === p.id);
        return `<section class="group"><div class="row sp" style="margin-bottom:8px"><h3 class="grow">${p.name}</h3><button data-a="add-ready" data-v="${p.id}" id="ready-${p.id}" aria-label="Dodaj gotowe danie: ${p.name}">+ Gotowe danie</button><button data-a="add-stock" data-v="${p.id}" id="add-${p.id}" aria-label="Dodaj: ${p.name}">+ Dodaj</button></div>${l.length ? `<div class="cards one">${l.map(stockCard).join('')}</div>` : `<p class="panel hint">Nic tu jeszcze nie ma.</p>`}</section>`; }).join('')}</div>
      ${gone.length ? `<section class="group"><div class="row sp" style="margin-bottom:8px"><h3>Zużyte według planu</h3><button data-a="clear-stock" id="clear-stock">Usuń zużyte</button></div><p class="hint" style="margin-bottom:8px">Jeśli coś jeszcze zostało, naciśnij produkt i wpisz ilość.</p><div class="cards">${gone.map(s => `<button class="card" data-a="stock" data-id="${s.id}"><span class="t">${esc(nameOf(s))}</span><small>${C.PLACES.find(p => p.id === s.place).where}</small></button>`).join('')}</div></section>` : ''}`;
  }
  const snapStock = () => { const old = new Map(D.stock); return () => { for (const id of new Set([...old.keys(), ...D.stock.keys()])) if (old.get(id) !== D.stock.get(id)) old.has(id) ? Store.put('stock', id, old.get(id)) : Store.del('stock', id); }; };
  // Zamyka wpis: to, co już zużyto, zostaje zapisane dla minionych dni, reszta znika.
  function closeStock(s, asId = s.id, cooked = false) {
    const x = D.stock.get(s.id), now = cooked ? s.next.filter(u => u.d === today()).reduce((n, u) => n + u.q, 0) : 0, eaten = s.past + now;
    Store.put('stock', asId, { ...x, qty: eaten ? eaten / C.toBase(s.p, 1, s.unit) : 0, end: cooked ? addDays(today(), 1) : today(), ...(now && { ate: C.splitEaten(now, C.mealsLeft(s.pid, today(), D)) }) });
    for (const [id, o] of [...D.stock]) if (o.end && o.end < addDays(today(), -100)) Store.del('stock', id);
  }
  // Zanim zmieni się propozycja, produkt albo wpis: to, co zjedzono do wczoraj, zostaje odjęte na stałe.
  function settle(pids) {
    const all = C.stockState(today(), D), eaten = new Set(all.filter(s => s.past).map(s => s.pid));
    for (const s of all) if (eaten.has(s.pid) && s.now !== null && (!pids || pids.includes(s.pid))) { // wszystkie wpisy produktu, żeby minione dni nie sięgnęły do innego
      const x = D.stock.get(s.id); if (s.past) closeStock(s, uid()); Store.put('stock', s.id, { ...x, qty: s.now / C.toBase(s.p, 1, s.unit), day: today() });
    }
  }
  // Zmiana zapasu (fn), po której „mam w domu” nie może obiecywać więcej, niż zostało. Zwraca, czy coś wróciło na listę zakupów.
  function withHome(pid, fn) {
    const was = C.homeUse(pid, today(), D); fn(); const less = C.homeLoss(was, C.homeUse(pid, today(), D));
    for (const [d, q, dim] of less) { const k = C.dayKey(d), l = getList(k), s = l.items[pid]; if (!s || !(s.home || s.hq !== undefined)) continue; s.home = false; if (q) { s.hq = q; s.hd = dim; s.ht ||= Date.now(); } else { delete s.hq; delete s.hd; delete s.ht; } saveList(k, l); }
    return less.length > 0;
  }
  const findStock = id => C.stockState(today(), D).find(s => s.id === id);
  async function removeStock(id) {
    const s = findStock(id); if (!s) return true;
    let v = 1;
    const now = s.next.filter(u => u.d === today()).flatMap(u => u.names);
    if (s.p && s.now && (s.past || s.cut || now.length)) v = await ask(`Usunąć „${s.p.name}”?`, `<p>${now.length ? `Ten produkt jest w dzisiejszym planie: ${esc([...new Set(now)].join(', '))}. ` : ''}Co się z nim stało? Od tego zależy, co pokaże lista zakupów.</p>`, [['Zostaw', 0], ['Wpis był pomyłką', 2], ...(now.length ? [['Skończył się, trzeba kupić', 1], ['Zużyty na dzisiejszy posiłek', 3, 'pri']] : [['Skończył się', 1, 'pri']])]);
    if (!v) return false;
    const lack = () => { const last = [...D.days.keys()].sort().pop() || today(); return (C.allocate(today(), last > today() ? last : today(), D).get(s.pid)?.cells || []).reduce((n, c) => n + (c.d >= today() ? c.lack + (c.oddLeft ? 1 : 0) : 0), 0); }, lack0 = lack();
    const back = snapStock(), lists = snapLists()(s.pid), undo = () => { back(); lists(); }; withHome(s.pid, () => { if (v === 2 || !s.p) Store.del('stock', id); else closeStock(s, s.id, v === 3); });
    render(); toast(lack() > lack0 + 1e-6 ? 'Usunięto. Składnik wrócił na listę zakupów.' : 'Usunięto', undo); return true;
  }
  // ---- gotowe dania ----
  // Gotowe danie to propozycja z jednym składnikiem, którym jest samo danie (ready: true), więc plan, zapasy i zakupy liczą je tak samo jak resztę.
  const readyOf = pid => [...D.recipes].find(([, r]) => r.ready && r.ingredients[0]?.pid === pid)?.[0];
  const freeStock = (pid, date) => C.stockState(today(), D).filter(s => s.pid === pid && s.free > 0 && s.day <= date && (!s.exp || s.exp >= date)), hasAny = pid => C.stockState(today(), D).some(s => s.pid === pid && s.now > 0 && !s.late);
  const haveText = l => l.map(s => `${s.place === 'lodowka' ? 'lodówka' : 'zamrażarka'}: ${qty(s.free, s.dim)}${s.exp ? `, ${expText(s.exp)}` : ''}`).join('; ');
  function readySheet(place, done) {
    const d = sheet('Gotowe danie', `<p class="hint">Na przykład ugotowane wcześniej i zamrożone. Potem wybierzesz je przy planowaniu, a porcje same zejdą ze stanu.</p><label>Nazwa dania<input id="gn" maxlength="200" autocomplete="off" placeholder="np. Gołąbki"></label>
      <div class="two"><label>Ile porcji masz?<input id="gq" inputmode="decimal" autocomplete="off" placeholder="np. 4"></label><label>Gdzie?<select id="gp">${C.PLACES.map(p => `<option value="${p.id}"${p.id === place ? ' selected' : ''}>${p.name}</option>`).join('')}</select></label></div>
      <label>Zużyj do <span class="hint">nieobowiązkowe</span><input type="date" id="ge"></label><label>Koszt 1 porcji (zł) <span class="hint">nieobowiązkowe</span><input id="gc" inputmode="decimal" autocomplete="off" placeholder="np. 6,50"></label><p class="hint">Jeśli koszt był już policzony przy gotowaniu, wpisz 0. Puste pole oznacza brak ceny.</p>`,
      '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="gok">Zapisz</button>', { focus: '#gn', enter: true, dirty: () => ['gn', 'gq', 'ge', 'gc'].some(x => $('#' + x, d).value) });
    $('#gok', d).onclick = () => {
      const name = $('#gn', d).value.trim(), q = parseNum($('#gq', d).value), pr = parseNum($('#gc', d).value), e = $('#ge', d), err = (m, x) => { $('.err', d).textContent = m; $(x, d).focus(); };
      if (!name) return err('Wpisz nazwę dania.', '#gn'); if (!(q > 0)) return err('Wpisz, ile porcji masz, na przykład 4.', '#gq');
      if (e.validity.badInput || (e.value && !C.isDate(e.value))) return err('Data jest niepełna. Popraw ją albo wyczyść.', '#ge'); if (Number.isNaN(pr)) return err('Koszt jest nieprawidłowy. Wpisz na przykład 6,50.', '#gc');
      const same = [...D.products].find(([, p]) => norm(p.name) === norm(name)); if (same && C.dimOf(same[1]) !== 'p') return err(`„${same[1].name}” jest już w produktach i nie liczy się w porcjach. Zmień nazwę, na przykład „${same[1].name} gotowe”.`, '#gn');
      const pid = same ? same[0] : uid(), where = $('#gp', d).value, t = Date.now(), sid = uid(), was = D.products.get(pid), price = pr === null ? was?.price ?? null : C.round2(pr);
      Store.put('products', pid, { ...(was || { name, dept: where === 'zamrazarka' ? 'Mrożonki' : 'Inne', byWeight: false, packSize: 1, unit: 'porcja', pieceWeight: null, sample: false }), price, samplePrice: false, priceDate: pr === null ? was?.priceDate || null : today() });
      let rid = readyOf(pid); const made = !rid; if (made) { rid = uid(); Store.put('recipes', rid, { name, cats: ['obiad', 'kolacja'], servings: 1, ingredients: [{ pid, qty: 1, unit: 'porcja', name }], ready: true, sample: false }); }
      Store.put('stock', sid, { pid, place: where, qty: q, unit: 'porcja', exp: e.value || null, day: today(), at: t, cut: 0, end: null });
      d.close(); render(); if (done) done(rid); else toast(`Dodano: ${name}, ${portions(q)}`, () => { Store.del('stock', sid); if (made && !usesRecipe(rid).length) Store.del('recipes', rid); if (was) Store.put('products', pid, was); else if (!usesProduct(pid).length) Store.del('products', pid); });
    };
  }
  // Coś, co już jest w spisie, użyte jako gotowe danie: trzeba tylko wiedzieć, ile to jedna porcja.
  let fresh1 = null; // zapisana przed chwilą porcja: znika, jeśli danie jednak nie trafi do planu
  function portionSheet(pid, c, done) {
    const p = D.products.get(pid), us = Object.keys(C.UNITS).filter(u => C.toBase(p, 1, u) !== null), one = baseUnit(p);
    if (C.dimOf(p) === 'p') { const rid = uid(); Store.put('recipes', rid, { name: p.name, cats: [c], servings: 1, ingredients: [{ pid, qty: 1, unit: 'porcja', name: p.name }], ready: true, sample: false }); return done(rid); }
    const d = sheet(p.name, `<p>Masz: ${esc(haveText(freeStock(pid, today())))}.</p><b>Ile to jedna porcja?</b><div class="two" style="margin-top:6px"><label>Ilość<input id="oq" inputmode="decimal" autocomplete="off" placeholder="np. ${one === 'szt' ? 1 : 300}"></label><label>Jednostka<select id="ou">${us.map(u => `<option value="${u}"${u === one ? ' selected' : ''}>${C.unitLabel(u)}</option>`).join('')}</select></label></div><p class="hint">Zapamiętam to na następny raz. Zmienisz to w Propozycjach.</p>`,
      '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="ook">Dalej</button>', { focus: '#oq', enter: true });
    $('#ook', d).onclick = () => { const q = parseNum($('#oq', d).value); if (!(q > 0)) { $('.err', d).textContent = 'Wpisz ilość większą od zera.'; $('#oq', d).focus(); return; }
      const rid = uid(); Store.put('recipes', rid, { name: p.name, cats: [c], servings: 1, ingredients: [{ pid, qty: q, unit: $('#ou', d).value, name: p.name }], ready: true, sample: false }); fresh1 = rid; d.close(); done(rid); };
  }
  function readyPicker(date, c, done) {
    const l = [...new Set([...D.stock.values()].map(s => s.pid))].filter(pid => D.products.has(pid) && !readyOf(pid)).map(pid => [pid, D.products.get(pid), freeStock(pid, date)]).filter(x => x[2].length)
      .sort((x, y) => (y[1].dept === 'Mrożonki') - (x[1].dept === 'Mrożonki') || x[2].every(s => s.place === 'lodowka') - y[2].every(s => s.place === 'lodowka') || x[1].name.localeCompare(y[1].name, 'pl'));
    const d = sheet('Gotowe danie', `<button class="pri" id="gnew" style="width:100%">+ Dopisz danie, którego nie ma w spisie</button>${l.length ? `<h3 class="gh">Ze spisu lodówki i zamrażarki</h3><p class="hint" style="margin-bottom:8px">Wybierz tylko to, co jest gotowe, bez dodawania innych składników.</p><div class="cards one">${l.map(([pid, p, s]) => `<button class="card" data-pid="${pid}"><span class="t">${esc(p.name)}<small>${esc(haveText(s))}</small></span><span class="plus" aria-hidden="true">+</span></button>`).join('')}</div>` : ''}`, '', { cls: 'tall' });
    $('#gnew', d).onclick = () => { d.close(); readySheet('zamrazarka', done); };
    $('.body', d).addEventListener('click', e => { const b = e.target.closest('[data-pid]'); if (b) { d.close(); portionSheet(b.dataset.pid, c, done); } });
  }
  const addStock = place => { const p = C.PLACES.find(x => x.id === place); productPicker([], l => stockSheet(place, l), `Co masz ${p.where}?`, 'Zaznacz wszystko, co masz. Ilości wpiszesz w następnym kroku.', false); };
  // Ilości i daty. id: poprawianie jednego wpisu, bez id: nowe wpisy z listy produktów.
  function stockSheet(place, list, id) {
    const s = id && findStock(id); if (id && !s) return;
    const now = s && s.now !== null ? raw(+(s.now / C.toBase(s.p, 1, s.unit)).toFixed(3)) : '';
    const rows = s ? [{ pid: s.pid, name: s.p.name, q: s.now === null ? raw(s.qty) : now, unit: s.unit, exp: s.exp || '', buy: s.buy || '' }]
      : list.map(x => { const p = D.products.get(x.pid); return p ? { pid: x.pid, name: p.name, q: '', unit: baseUnit(p), exp: '', buy: today() } : { pid: x.pid, nw: true, name: x.name, q: '', unit: '', dept: 'Inne', exp: '', buy: today() }; });
    const veg = i => isVeg(i.nw ? i.dept : D.products.get(i.pid)?.dept);
    for (const i of rows) { i.same = true; i.open = i.nw ? 0 : C.openPurchase(i.pid, today(), D); i.eaten = [];
      const p = D.products.get(i.pid), u = p && C.todayUse(i.pid, today(), D); i.first = i.q;
      i.gap = () => (u ? u.lack + (s ? u.uses(s.id) : 0) + (i.open && i.same && !(s && !changed()) ? u.bought : 0) : 0); // ile dzisiejsze posiłki wezmą z tego wpisu
      i.meals = p ? C.mealsLeft(i.pid, today(), D) : [];
      i.ate = () => Math.min(i.gap(), i.meals.filter(m => i.eaten.includes(m.id)).reduce((n, m) => n + m.q, 0)); }
    const changed = () => !s || s.now === null || rows[0].q.trim() !== rows[0].first || rows[0].unit !== s.unit;
    const loose = i => C.bare(D.products.get(i.pid)) && !usesProduct(i.pid).length && !stockOf(i.pid).some(([k, x]) => !x.end && k !== id);
    const units = i => (i.nw || loose(i) ? UNIT5 : Object.keys(C.UNITS).filter(u => C.toBase(D.products.get(i.pid), 1, u) !== null));
    const row = (i, n) => { const p = D.products.get(i.pid); return `<div class="ing st" data-n="${n}"><span class="nm">${esc(i.name)}</span>${s || rows.length < 2 ? '' : '<button type="button" class="ico rm" data-x="rm" aria-label="Usuń z listy">×</button>'}
      <input id="sq-${n}" data-f="q" inputmode="decimal" autocomplete="off" placeholder="Ilość" aria-label="Ilość: ${esc(i.name)}" value="${esc(i.q)}"><select data-f="unit" aria-label="Jednostka: ${esc(i.name)}">${i.unit ? '' : '<option value="" selected disabled>jednostka</option>'}${units(i).map(u => `<option value="${u}"${u === i.unit ? ' selected' : ''}>${C.unitLabel(u)}</option>`).join('')}</select>
      ${i.nw ? `<select class="dp" data-f="dept" aria-label="Dział sklepu: ${esc(i.name)}">${deptOpts(i.dept)}</select>` : ''}<label class="c" data-buy${veg(i) ? '' : ' hidden'}>Data zakupu <span class="hint">${s ? 'nieobowiązkowe' : 'zmień, jeśli kupione wcześniej'}</span><input type="date" data-f="buy" max="${today()}" value="${i.buy}"></label><label class="c">Zużyj do <span class="hint">nieobowiązkowe</span><input type="date" data-f="exp" value="${i.exp}"></label>
      ${i.gap() > 0 && i.meals.length ? `<div class="c same"><b>Dziś w planie. Zaznacz, co jest już zużyte:</b>${i.meals.map(m => `<label class="opt"><input type="checkbox" data-f="eaten" value="${m.id}"${i.eaten.includes(m.id) ? ' checked' : ''}>${esc(m.name)}, ${i.gap() < m.q - 1e-6 ? `stąd ${qty(i.gap(), C.dimOf(p))} z ${qty(m.q, C.dimOf(p))}` : qty(m.q, C.dimOf(p))}</label>`).join('')}<span class="hint">Wpisz tyle, ile widzisz teraz. Reszta odejmie się sama.</span></div>` : ''}
      ${i.open ? `<div class="c same bought"${s && !changed() ? ' hidden' : ''}><b>Ten produkt jest odhaczony na liście zakupów. Czy to ta sama rzecz?</b><label class="opt"><input type="radio" name="same-${n}" data-f="same" value="1"${i.same ? ' checked' : ''}>Tak, wpisuję to, co kupiłam</label><label class="opt"><input type="radio" name="same-${n}" data-f="same" value=""${i.same ? '' : ' checked'}>Nie, mam to oprócz zakupów</label></div>` : ''}</div>`; };
    const d = sheet(s ? 'Popraw zapas' : `${C.PLACES.find(p => p.id === place).name}: ile masz?`, `${s?.aside ? `<p class="hint">Wpisz wszystko, co jeszcze jest na półce. W tym ${qty(s.aside, s.dim)} jest odłożone na posiłki, bo zaznaczyłaś „Mam w domu”. Planer odejmie to sam.</p>` : ''}<div id="srows"></div>${s ? `<label>Miejsce<select id="spl">${C.PLACES.map(p => `<option value="${p.id}"${p.id === s.place ? ' selected' : ''}>${p.name}</option>`).join('')}</select></label><p class="hint">Gdy przekładasz do zamrażarki, zmień też datę.</p>` : ''}`,
      `<p class="err grow" style="flex-basis:100%" role="alert"></p>${s ? '<button class="del" id="sdel">Usuń</button>' : '<button data-close>Anuluj</button>'}<button class="pri" id="sok">Zapisz</button>`, { typing: true, dirty: () => state() !== start });
    const state = () => JSON.stringify([rows, $('#spl', d)?.value]), draw = () => { $('#srows', d).innerHTML = rows.map(row).join(''); };
    draw(); const start = state(); if (!s) $('#sq-0', d).focus();
    $('#srows', d).addEventListener('input', e => { const f = e.target.dataset.f; if (!f) return; const i = rows[+e.target.closest('.ing').dataset.n]; 
      if (f === 'eaten') {
        const own = changed(), v = e.target.value; i.eaten = e.target.checked ? [...i.eaten, v] : i.eaten.filter(x => x !== v);
        if (s && !own) { i.first = i.q = raw(+(Math.max(0, s.now - i.ate()) / C.toBase(s.p, 1, s.unit)).toFixed(3)); $('[data-f=q]', d).value = i.q; } // nieruszana ilość zmniejsza się o to, co zjedzone
      } else i[f] = f === 'same' ? !!e.target.value : e.target.value;
      if (f === 'dept') $('[data-buy]', e.target.closest('.ing')).hidden = !veg(i);
      if (f === 'same') { draw(); $$(`[name="${e.target.name}"]`, d).find(x => x.checked)?.focus(); } else if (s && $('.bought', d)) $('.bought', d).hidden = !changed(); });
    $('#srows', d).addEventListener('click', e => { if (e.target.closest('[data-x=rm]')) { rows.splice(+e.target.closest('.ing').dataset.n, 1); draw(); } });
    $('#srows', d).addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.dataset.f !== 'q') return; e.preventDefault(); const x = $(`#sq-${+e.target.id.slice(3) + 1}`, d); x ? x.focus() : e.target.blur(); });
    if (s) $('#sdel', d).onclick = async () => { if (await removeStock(id)) d.close(); };
    $('#sok', d).onclick = () => {
      const n = rows.findIndex(i => !(parseNum(i.q) > 0 || (parseNum(i.q) === 0 && i.eaten.length))), err = m => { $('.err', d).textContent = m; }, go = el => { el.focus(); el.scrollIntoView({ block: 'center' }); };
      if (n >= 0) { go($(`#sq-${n}`, d)); return err(s ? 'Wpisz ilość większą od zera. Jeśli nic nie zostało, naciśnij „Usuń”.' : `Podaj ilość: ${rows[n].name}.`); }
      const nu = rows.findIndex(i => !i.unit); if (nu >= 0) { go($(`[data-n="${nu}"] [data-f=unit]`, d)); return err(`Wybierz jednostkę: ${rows[nu].name}.`); }
      if ($$('input[type=date]', d).some(x => x.validity.badInput || (x.value && !C.isDate(x.value)))) return err('Data jest niepełna. Popraw ją albo wyczyść.');
      const nb = rows.findIndex(i => veg(i) && i.buy > today()); if (nb >= 0) { go($(`[data-n="${nb}"] [data-f=buy]`, d)); return err(`Data zakupu nie może być późniejsza niż dzisiaj: ${rows[nb].name}.`); }
      let less = false; const back = snapStock(), lists = s && snapLists()(s.pid), t = Date.now(), made = [], undo = () => { back(); lists?.(); for (const k of made) if (!usesProduct(k).length && !stockOf(k).length) Store.del('products', k); };
      // Zjedzone dzisiaj: osobny wpis zamknięty na koniec dnia, więc w lodówce od razu widać to, co naprawdę zostało.
      const ate = (i, cut, born) => { const q = i.ate(); if (q > 0) Store.put('stock', uid(), { pid: i.pid, place, qty: q / C.toBase(D.products.get(i.pid), 1, i.unit), unit: i.unit, exp: null, day: today(), at: t, ...(born && { born }), cut, end: addDays(today(), 1), ate: C.splitEaten(q, i.meals.filter(m => i.eaten.includes(m.id))) }); };
      if (s) less = withHome(s.pid, () => {
        const eat = rows[0].eaten.length > 0, mod = changed() || eat, q0 = rows[0]; if (mod) q0.ate = (v => () => v)(q0.ate());
        settle([s.pid]); const cur = D.stock.get(id), i = rows[0]; if (!cur) return;
        const x = { ...cur, place: $('#spl', d).value, exp: i.exp || null }; if (veg(i)) { if (i.buy) x.buy = i.buy; else delete x.buy; }
        if (mod) { const own = changed(), p = D.products.get(i.pid); if (loose(i) && p.unit !== i.unit) Store.put('products', i.pid, { ...p, unit: i.unit }); Object.assign(x, { qty: parseNum(i.q), unit: i.unit, day: today(), at: t, born: cur.born || cur.at, cut: own && i.open && i.same ? t : cur.cut }); ate(i, x.cut, x.born); }
        Store.put('stock', id, x);
      }); else for (const i of rows) {
        const a = i.ate(), buy = veg(i) && i.buy; i.ate = () => a;
        const p = D.products.get(i.pid); if (i.nw) { const k = i.pid; i.pid = makeProduct(i); if (i.pid === k) made.push(k); } else if (p && loose(i) && p.unit !== i.unit) Store.put('products', i.pid, { ...p, unit: i.unit });
        Store.put('stock', uid(), { pid: i.pid, place, qty: parseNum(i.q), unit: i.unit, exp: i.exp || null, ...(buy && { buy }), day: today(), at: t, cut: i.open && i.same ? t : 0, end: null }); if (!i.nw && a) ate(i, i.open && i.same ? t : 0);
      }
      d.close(); render(); toast(s ? (less ? 'Zapisano. Czego teraz brakuje, wróciło na listę zakupów.' : 'Zapisano') : `Dodano: ${rows.length} ${plural(rows.length, 'produkt', 'produkty', 'produktów')}`, undo);
    };
  }

  // ---- widok: produkty ----
  const SORT = [['name', 'Nazwa A–Z'], ['dept', 'Dział sklepu'], ['cheap', 'Cena rosnąco'], ['dear', 'Cena malejąco'], ['date', 'Ostatnio zmieniona cena']];
  const productsView = () => `<div class="row sp"><h2>Produkty</h2><button class="pri" data-a="new-product" id="new-product">+ Dodaj produkt</button></div>
    <div class="two"><input type="search" id="pq" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${esc(ui.pq)}"><select id="psort" aria-label="Sortowanie">${SORT.map(([v, t]) => `<option value="${v}"${v === ui.psort ? ' selected' : ''}>${t}</option>`).join('')}</select></div><div id="list">${productsList()}</div>`;
  function productsList() {
    if (!D.products.size) return `<div class="panel empty"><h3>Nie ma jeszcze produktów</h3><p style="margin:8px 0 14px">Produkty możesz dodawać tutaj albo od razu przy wpisywaniu składników posiłku.</p>${D.recipes.size ? '' : '<button data-a="load-samples">Wczytaj przykłady</button>'}</div>`;
    const q = norm(ui.pq.trim()), l = [...D.products].filter(([, p]) => norm(p.name).includes(q)).sort(byName), s = ui.psort;
    const pr = (a, k) => a[1].price === null ? Infinity : a[1].price * k;
    if (s === 'cheap') l.sort((a, b) => pr(a, 1) - pr(b, 1) || 0); if (s === 'dear') l.sort((a, b) => pr(a, -1) - pr(b, -1) || 0);
    if (s === 'date') l.sort((a, b) => (b[1].priceDate || '').localeCompare(a[1].priceDate || ''));
    const card = ([id, p]) => `<button class="card" data-a="product" data-id="${id}"><span class="t">${esc(p.name)}<small>${p.dept}${p.priceDate ? ` · cena z ${dNum(p.priceDate)}` : ''}</small>${p.sample || p.samplePrice ? `<span class="tag">${p.sample ? 'przykład, ' : ''}cena wymyślona</span>` : ''}</span><span class="p">${p.price === null ? '<span class="tag w">brak ceny</span>' : `<span class="num">${money(p.price)}</span>`}<small>${p.byWeight ? 'za 1\u00a0kg, na wagę' : C.bare(p) ? 'dodaj opakowanie i cenę' : 'za ' + per(p)}</small></span></button>`;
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
      <div class="two" id="packrow"><label>Wielkość opakowania w sklepie<input id="ps" inputmode="decimal" autocomplete="off" placeholder="np. 500" value="${p.packSize && !p.byWeight ? raw(p.packSize) : ''}"></label><label>Jednostka<select id="pu">${(p.unit === 'porcja' ? ['porcja'] : UNIT5).map(u => `<option value="${u}"${u === p.unit ? ' selected' : ''}>${C.unitLabel(u)}</option>`).join('')}</select></label></div>
      <label><span id="ppl2"></span><input id="pp" inputmode="decimal" autocomplete="off" placeholder="np. 3,50" value="${p.price === null ? '' : num2(p.price)}"></label><p class="hint">Jeśli nie znasz opakowania lub ceny, zostaw puste pola. Produkt będzie oznaczony, a sumy pokazane jako niepełne.${id && p.priceDate ? ` Ostatnia zmiana ceny: ${dNum(p.priceDate)}.` : ''}</p>
      <div id="piecerow"><label>Ile gramów waży 1 sztuka? <span class="hint">nieobowiązkowe</span><input id="pc" inputmode="decimal" autocomplete="off" placeholder="np. 150" value="${p.pieceWeight ? raw(p.pieceWeight) : ''}"></label><p class="hint">Potrzebne tylko wtedy, gdy składnik posiłku podajesz w sztukach, a sklep w gramach, albo odwrotnie.</p></div>`,
    `<p class="err grow" style="flex-basis:100%" role="alert"></p>${id ? '<button class="del" id="pdel">Usuń</button>' : '<button data-close>Anuluj</button>'}<button class="pri" id="psave">Zapisz produkt</button>`, { enter: true, dirty: () => JSON.stringify(read()) !== start, focus: id ? '' : '#pn' });
    const sync = () => { const w = $('#pw', d).checked, u = $('#pu', d).value; $('#packrow', d).hidden = w; $('#packrow', d).style.display = w ? 'none' : ''; $('#piecerow', d).hidden = !w && ['ml', 'l', 'porcja'].includes(u); $('#ppl2', d).textContent = w ? 'Cena za 1 kg (zł)' : 'Cena za opakowanie (zł)'; };
    sync(); start = JSON.stringify(read()); $('#pw', d).onchange = $('#pu', d).onchange = sync;
    if (id) $('#pdel', d).onclick = async () => { if (await removeProduct(id)) { d.close(); done?.(id); } };
    $('#psave', d).onclick = async () => {
      const v = read(), size = parseNum(v.size), pr = parseNum(v.price), pc = $('#piecerow', d).hidden ? null : parseNum(v.piece), err = (m, f) => { $('.err', d).textContent = m; $(f, d).focus(); };
      if (!v.name) return err('Wpisz nazwę produktu.', '#pn');
      if ([...D.products].some(([k, x]) => k !== id && norm(x.name) === norm(v.name))) return err('Taki produkt już jest na liście.', '#pn');
      if (!v.byWeight && size !== null && !(size > 0)) return err('Wielkość opakowania musi być liczbą większą od zera, na przykład 500.', '#ps');
      if (Number.isNaN(pr)) return err('Cena jest nieprawidłowa. Wpisz na przykład 3,50.', '#pp');
      if (!v.byWeight && size === null && pr !== null) return err('Podaj wielkość opakowania, żeby cena się policzyła, na przykład 500.', '#ps');
      if (pc !== null && !(pc > 0)) return err('Waga sztuki musi być liczbą większą od zera.', '#pc');
      const price = pr === null ? null : C.round2(pr), old = id ? D.products.get(id) : null;
      const x = { name: v.name, dept: v.dept, byWeight: v.byWeight, packSize: v.byWeight ? 1 : size, unit: v.byWeight ? 'kg' : v.unit, price, pieceWeight: pc, sample: false, samplePrice: !!old?.samplePrice && old.price === price,
        priceDate: old && old.price === price ? old.priceDate : price === null ? null : today() };
      if (old) {
        const broken = usesProduct(id).filter(([, r]) => r.ingredients.some(i => i.pid === id && C.toBase(x, 1, i.unit) === null && C.toBase(old, 1, i.unit) !== null));
        if (broken.length && !await ask('Zmienić jednostkę?', `<div class="warn">Po tej zmianie nie da się przeliczyć ilości w propozycjach: ${esc(broken.map(([, r]) => r.name).join(', '))}. Ich koszt będzie oznaczony jako niepełny, dopóki nie poprawisz składnika.</div>`, [['Wróć', 0], ['Zapisz mimo to', 1, 'pri']])) return;
      }
      const pid = id || uid(); if (id) settle([id]); Store.put('products', pid, x); d.close(); toast('Produkt zapisany'); render(); done?.(pid);
    };
  }
  const num2 = x => money(x).replace(/\s*zł/, '').trim();
  async function removeProduct(id) {
    const p = D.products.get(id), rs = usesProduct(id), planned = rs.reduce((n, [rid]) => n + usesRecipe(rid).length, 0);
    const html = rs.length ? `<div class="warn">Ten produkt jest składnikiem posiłków: ${esc(rs.map(([, r]) => r.name).join(', '))}.${planned ? ` Są one w planie (${mealsWord(planned)}).` : ''} Po usunięciu składnik zostanie w propozycjach z dopiskiem „usunięty”, a ich koszt będzie niepełny.</div>` : '<p>Żaden posiłek nie używa tego produktu.</p>', own = stockOf(id), at = own.filter(([, s]) => !s.end).length ? '<p>Zniknie też z lodówki i zamrażarki.</p>' : '';
    if (!await ask(`Usunąć „${p.name}”?`, html + at, [['Zostaw', 0], ['Usuń produkt', 1, 'del']])) return false;
    const undo = snapStock(); own.forEach(([k]) => Store.del('stock', k)); Store.del('products', id); render(); toast('Produkt usunięty', () => { Store.put('products', id, p); undo(); }); return true;
  }

  // ---- posiłek w planie ----
  function pickRecipe(date, c, cb) {
    const d = sheet(`${cat(c).name}, ${dWk(date)} ${dShort(date)}`, `<input type="search" id="mq" placeholder="Szukaj posiłku" aria-label="Szukaj posiłku" autocomplete="off"><div id="ml"></div>`, `<button id="mn">+ Nowa propozycja</button>`, { cls: 'tall' });
    const best = advise(date, r => !r.ready && r.cats.includes(c)), ready = [...D.recipes].filter(([, r]) => r.ready).sort(byName), isFree = ([, r]) => freeStock(r.ingredients[0]?.pid, date).length > 0, fin = () => ready.filter(x => D.recipes.has(x[0]) && isFree(x)), full = ready.filter(x => !isFree(x) && hasAny(x[1].ingredients[0]?.pid)).map(([, r]) => r.name);
    const draw = () => { const q = norm($('#mq', d).value.trim()), l = [...D.recipes].filter(([, r]) => !r.ready && r.cats.includes(c) && norm(r.name).includes(q)).sort(byName), g = fin().filter(([, r]) => norm(r.name).includes(q));
      const top = best.filter(x => D.recipes.has(x.id) && norm(x.r.name).includes(q)), rest = l.filter(([id]) => !top.some(x => x.id === id));
      $('#ml', d).innerHTML = (`${g.length ? `<h3 class="gh">Gotowe dania, które masz</h3><div class="cards one">${g.map(x => recipeCard(x, '')).join('')}</div>` : ''}${full.length && !q ? `<p class="hint" style="margin-top:8px">W całości w planie: ${esc(full.join(', '))}</p>` : ''}${date < today() ? '' : '<button id="mg" style="width:100%;margin:10px 0 4px">+ Gotowe danie z lodówki lub zamrażarki</button>'}`) + (l.length ? `${top.length ? `<h3 class="gh">Z tego, co masz</h3><div class="cards one">${top.map(x => recipeCard([x.id, x.r], '', advLines(x))).join('')}</div>${rest.length ? '<h3 class="gh">Pozostałe</h3>' : ''}` : ''}<div class="cards one">${rest.map(x => recipeCard(x, '')).join('')}</div>` : `<p class="empty">${q ? 'Nie ma takiej propozycji w tej kategorii.' : 'Nie ma jeszcze propozycji w tej kategorii. Dodaj pierwszą przyciskiem na dole.'}</p>`); };
    draw(); $('#mq', d).oninput = () => { draw(); $('.body', d).scrollTop = 0; };
    $('#ml', d).onclick = e => { if (e.target.closest('#mg')) return readyPicker(date, c, rid => { d.close(); cb(rid); }); const b = e.target.closest('.card'); if (b) { d.close(); cb(b.dataset.id); } };
    $('#mn', d).onclick = () => recipeEditor(null, { name: '', cats: [c], servings: 2, ingredients: [] }, rid => { d.close(); if (D.recipes.get(rid).cats.includes(c)) cb(rid); });
  }
  function mealSheet(date, m, isNew, free = !isNew, on = date) { // free: można wybrać dzień i kategorię, on: dzień, z którego otwarto posiłek
    let rid = m.rid, more = [...(m.more || [])];
    const d = sheet(isNew ? 'Dodaj do planu' : 'Posiłek w planie', `<div class="panel"><h3 id="mrn"></h3><div class="row" style="margin-top:8px"><button id="mch">Zmień posiłek</button><button id="msee">Zobacz składniki</button></div></div>
      ${on !== date ? `<p class="hint">Z gotowania: ${dLong(date)}. Zmiany dotyczą wszystkich dni.</p>` : ''}<div id="mserv"><b>Liczba porcji na dzień</b><div style="margin-top:6px">${stepper(C.round2(m.servings))}</div></div>
      ${!free ? '' : `<div class="two"><label><span id="mdl">Dzień</span><input type="date" id="mdt" value="${date}"></label><label>Kategoria<select id="mcat">${CATS.map(c => `<option value="${c.id}"${c.id === m.cat ? ' selected' : ''}>${c.name}</option>`).join('')}</select></label></div>${isNew ? '' : '<p class="hint">Zmień dzień lub kategorię, żeby przenieść posiłek.</p>'}`}
      <div><b>Zjesz to też w inne dni?</b><p class="hint" id="mhint"></p><div class="chips days" id="mmore" style="margin-top:6px"></div><p class="hint" id="mbusy"></p><div class="panel" id="mleft" style="margin-top:8px" hidden><b>Skąd jedzenie na dopisane dni?</b><label class="opt"><input type="radio" name="mleft" value="1">Zostało z tego, co ugotowane</label><label class="opt"><input type="radio" name="mleft" value="0">Gotowanie jest większe, policz więcej składników</label><p class="hint" id="mleftn"></p></div></div>
      <div class="panel" id="mcost"></div>`, `<p class="err grow" style="flex-basis:100%" role="alert"></p>${isNew ? '<button data-close>Anuluj</button>' : '<button class="del" id="mdel">Usuń z planu</button>'}<button class="pri" id="mok">${isNew ? 'Dodaj do planu' : 'Zapisz'}</button>`, { enter: true, dirty: () => state() !== start, onclose: () => { if (fresh1 && !usesRecipe(fresh1).length) Store.del('recipes', fresh1); fresh1 = null; } });
    const state = () => [rid, $('#serv', d).value, $('#mdt', d)?.value, $('#mcat', d)?.value, more].join('|'), start = state();
    // Dopisane dni do tego, co już ugotowane: ilość jedzenia, zakupy i lodówka zostają bez zmian, a porcje dzielą się na więcej dni.
    const shown = $('#serv', d).value; let left = date < today(), typed = null; // typed: wpisane porcje, gdy pole pokazuje wyliczone
    const canLeft = () => !isNew && date <= today() && rid === m.rid && more.length > (m.more?.length || 0) && ($('#mdt', d)?.value || date) === date;
    const perDay = () => (canLeft() && left ? (m.servings * C.times(m)) / (more.length + 1) : $('#serv', d).value === shown ? m.servings : parseNum($('#serv', d).value));
    const draw = () => { const r = D.recipes.get(rid), can = canLeft(), lock = can && left, inp = $('#serv', d); if (typed !== null) { inp.value = typed; typed = null; } const s = perDay(); $('#mleft', d).hidden = !can;
      if (lock) { typed = inp.value; inp.value = raw(C.round2(s)); } $$('input, button', $('#mserv', d)).forEach(x => { x.disabled = lock; });
      if (can) { $$('[name=mleft]', d).forEach(x => { x.checked = (x.value === '1') === left; }); $('#mleftn', d).textContent = left ? `Na dzień wypada ${portions(C.round2(s))}. Lista zakupów i lodówka się nie zmienią.` : 'Brakujące składniki trafią na listę zakupów.' + (date < today() && D.stock.size ? ' Sprawdź potem ilości w lodówce.' : ''); }
      $('#mrn', d).textContent = r.name; $('#mhint', d).textContent = r.ready ? 'Zaznacz dni, na które ma wystarczyć. Wszystkie porcje zejdą ze stanu pierwszego dnia.' : 'Gotujesz raz. Zaznacz dni, na które ma wystarczyć.'; if (!(s > 0)) { $('#mcost', d).textContent = 'Podaj liczbę porcji.'; return; } const n = more.length + 1, c = C.recipeCost(r, s * n, D.products); $('#mcost', d).innerHTML = `<span class="hint">${n > 1 ? `<b style="color:var(--ink)">${r.ready ? 'Razem' : 'Całe gotowanie'}: ${portions(C.round2(s * n))}</b> (${n} dni po ${num(C.round2(s))})` : `Koszt posiłku, ${portions(s)}`}</span><h3 class="num">${!c.sum && c.missing.length ? '<span class="tag w">brak ceny</span>' : money(c.sum) + (c.missing.length ? ' <span class="tag w">niepełny</span>' : '')}</h3>${n > 1 && (c.sum || !c.missing.length) ? `<p class="hint">Jeden dzień: <span class="num">${money(C.recipeCost(r, s, D.products).sum)}</span>.${($('#mdt', d)?.value || date) >= today() && !lock && !r.ready ? ' Składniki będą na liście zakupów w dniu gotowania.' : ''}</p>` : ''}${advFor(r, s * n)}`; };
    const drawDays = () => {
      if ($('#mdl', d)) $('#mdl', d).textContent = more.length ? (D.recipes.get(rid)?.ready ? 'Pierwszy dzień' : 'Dzień gotowania') : 'Dzień';
      const t = $('#mdt', d)?.value || date, k = $('#mcat', d)?.value || m.cat, ok = C.isDate(t); $('#mmore', d).hidden = !ok; if (!ok) { $('#mbusy', d).textContent = ''; return; }
      $('#mmore', d).innerHTML = Array.from({ length: C.MORE }, (_, i) => i + 1).map(n => { const e = addDays(t, n), y = more.includes(n); return `<button type="button" data-n="${n}" id="mm-${n}" aria-pressed="${y}" aria-label="${dLong(e)}">${y ? '✓ ' : ''}${dWk(e)} ${dt(e).getDate()}</button>`; }).join('');
      const busy = more.map(n => addDays(t, n)).map(e => [e, dayMeals(e).filter(x => x.id !== m.id && x.cat === k)]).filter(([, l]) => l.length);
      $('#mbusy', d).textContent = busy.length ? `Jest już ${cat(k).name.toLowerCase()}: ${busy.map(([e, l]) => `${dWk(e)} ${dShort(e)} (${l.map(x => D.recipes.get(x.rid).name).join(', ')})`).join(', ')}. Ten posiłek dojdzie obok.` : '';
    };
    $('#mmore', d).onclick = e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n; more = more.includes(n) ? more.filter(x => x !== n) : [...more, n].sort((x, y) => x - y); drawDays(); $('#mm-' + n, d).focus(); draw(); };
    const advs = {}, advFor = (r, s) => { // co z zapasów pójdzie na ten posiłek
      const t = $('#mdt', d)?.value || date; if (!isNew || !D.stock.size || !C.isDate(t) || t < today()) return '';
      const x = (advs[t] ??= C.advisor(t, today(), D))(r, s); if (r.ready) { const n = x.used.reduce((m, u) => m + u.q, 0), i = r.ingredients[0], p = D.products.get(i?.pid), need = p && C.toBase(p, (i.qty * s) / r.servings, i.unit); if (need) return noDbl(`<p class="ready"><b>${n >= need - 1e-6 ? `Masz w zapasach. Zejdzie ze stanu ${qty(need, C.dimOf(p))}.` : `${n > 0 ? `W zapasach masz wolne tylko ${qty(n, C.dimOf(p))}` : 'Nie masz tego w zapasach na ten dzień'}. Na listę zakupów trafi jeszcze: ${qty(need - n, C.dimOf(p))}.`}</b></p>`); } return x.used.length || x.unsure.length ? `<div style="margin-top:6px">${advLines(x, 99)}${x.unsure.map(u => `<button type="button" class="link sm" data-w="${u.pid}">Popraw produkt: ${esc(u.name)}</button>`).join('')}</div>` : ''; };
    $('#mcost', d).onclick = e => { const b = e.target.closest('[data-w]'); if (b) productForm(b.dataset.w, {}, () => { for (const k in advs) delete advs[k]; draw(); }); };
    draw(); drawDays(); wireStep(d, draw); $('#mleft', d).onchange = e => { left = e.target.value === '1'; draw(); }; if ($('#mdt', d)) { $('#mdt', d).oninput = () => { drawDays(); draw(); }; $('#mcat', d).onchange = drawDays; }
    $('#mch', d).onclick = () => pickRecipe($('#mdt', d)?.value || date, $('#mcat', d)?.value || m.cat, x => { rid = x; draw(); drawDays(); });
    $('#msee', d).onclick = () => { const s = perDay(); recipeSheet(rid, s > 0 ? C.round2(s * (more.length + 1)) : 0, true); };
    const undoAll = () => { const a = snapDays(), b = snapStock(); return () => { a(); b(); }; };
    // Gotowanie z minionego dnia: składniki są już zużyte, więc usunięcie dni nie oddaje ich do lodówki. Dopisane dni liczą się normalnie.
    const keepUsed = () => { const r = D.recipes.get(m.rid); if (date < today() && m.more && r) settle(r.ingredients.map(i => i.pid)); };
    if (!isNew) $('#mdel', d).onclick = async () => {
      // „Tylko ten dzień” z dnia gotowania: gotowanie przechodzi na następny zaznaczony dzień. Minionego gotowania nie da się przesunąć.
      const can = on !== date || date >= today(), txt = `${dWk(on)} ${dShort(on)}`;
      const one = m.more ? await ask('Usunąć z planu?', `<p>Ten posiłek jest na kilka dni: ${C.eatDates(m, date).map(e => `${dWk(e)} ${dShort(e)}`).join(', ')}.</p>${on === date && can ? `<p>Jeśli usuniesz tylko ${txt}, gotowanie przejdzie na: ${dLong(addDays(date, m.more[0]))}.</p>` : ''}${can ? '' : '<p>Dzień gotowania już minął. Pozostałe dni możesz odznaczyć w oknie posiłku.</p>'}`, [['Zostaw', 0], ['Wszystkie dni', 1, 'del'], ...(can ? [[`Tylko ${txt}`, 2, 'pri']] : [])]) : 1;
      if (!one) return;
      const undo = undoAll(), used = date < today() && m.more && D.recipes.get(m.rid)?.ingredients.some(i => stockOf(i.pid).length); keepUsed(); const x = one === 2 ? C.onlyDates(m, date, e => e !== on) : null;
      saveDay(date, D.days.get(date).meals.flatMap(y => (y.id !== m.id ? [y] : x?.d === date ? [x.m] : []))); if (x && x.d !== date) addMeal(x.d, x.m);
      d.close(); render(); toast((m.more && !x ? 'Usunięto z planu ze wszystkich dni.' : 'Usunięto z planu.') + (used ? ' Zużyte składniki nie wracają do lodówki.' : ''), undo); };
    $('#mok', d).onclick = () => {
      const s = perDay(), to = free ? $('#mdt', d).value : date, c = free ? $('#mcat', d).value : m.cat;
      if (!(s > 0)) { $('.err', d).textContent = 'Podaj liczbę porcji większą od zera.'; return; }
      if (!C.isDate(to)) { $('.err', d).textContent = 'Wybierz dzień.'; return; }
      if (!D.recipes.has(rid)) { $('.err', d).textContent = 'Ta propozycja została usunięta. Wybierz inną.'; return; }
      if (isNew) date = to;
      const x = { id: m.id, rid, cat: c, servings: s, ...(more.length && { more }) }, undo = undoAll(); if (!isNew && to === date && rid === m.rid && s === m.servings && more.length < (m.more?.length || 0)) keepUsed();
      const cur = D.days.get(date)?.meals || [];
      if (to === date) saveDay(date, cur.some(y => y.id === m.id) ? cur.map(y => (y.id === m.id ? x : y)) : [...cur, x]);
      else { saveDay(to, [...(D.days.get(to)?.meals || []), x]); saveDay(date, cur.filter(y => y.id !== m.id)); }
      d.close(); if (to !== date || isNew) ui.date = ui.sdate = to; render(); toast(to !== date ? `Przeniesiono: ${dLong(to)}` : isNew ? (D.recipes.get(rid).ingredients.length ? `Dodano: ${more.length ? `${C.times(x)} dni od ${dShort(to)}` : dShort(to)}. ${D.recipes.get(rid).ready ? 'Porcje zejdą ze stanu same. Czego nie masz, jest' : D.stock.size ? 'Czego nie masz, jest' : 'Składniki są'} na liście zakupów.` : 'Dodano do planu, ale ten posiłek nie ma jeszcze składników.') : 'Zapisano', to !== date ? () => { undo(); ui.date = date; } : undo);
    };
  }
  const addMeal = (d, m) => saveDay(d, [...(D.days.get(d)?.meals || []), m]);
  // Kopiuje dokładnie to, co jest jedzone w dniach od a do b, na tyle samo dni od t. Gotowanie, które wystaje poza te dni, skraca się do nich.
  const paste = (a, b, t, replace) => {
    const d0 = snapDays(), s0 = snapStock(), near = [...D.days].filter(([d]) => d >= addDays(a, -C.MORE) && d <= b), src = [], end = addDays(t, C.daysTo(a, b));
    for (const [d, x] of near) for (const m of x.meals) { const y = D.recipes.has(m.rid) && C.onlyDates(m, d, e => e >= a && e <= b); if (y) src.push([addDays(t, C.daysTo(a, y.d)), { ...y.m, id: uid() }]); }
    if (replace) { // zwalnia dni docelowe, a dni obok zostawia bez zmian
      const hit = [...D.days].filter(([d]) => d >= addDays(t, -C.MORE) && d <= end), away = [];
      const past = hit.flatMap(([d, x]) => (d < today() ? x.meals.filter(m => m.more).flatMap(m => D.recipes.get(m.rid)?.ingredients.map(i => i.pid) || []) : [])); if (past.length) settle(past);
      for (const [d, x] of hit) { const keep = []; for (const m of x.meals) { const y = C.onlyDates(m, d, e => e < t || e > end); if (y) (y.d === d ? keep : away).push(y.d === d ? y.m : [y.d, y.m]); } if (JSON.stringify(keep) !== JSON.stringify(x.meals)) saveDay(d, keep); }
      for (const [d, m] of away) addMeal(d, m);
    }
    for (const [d, m] of src) addMeal(d, m);
    return () => { d0(); s0(); };
  };
  const modeHtml = '<div id="mode" hidden><p class="warn">W tym miejscu planu są już posiłki. Co z nimi zrobić?</p><label class="opt"><input type="radio" name="mode" value="add" checked>Zostaw je i dodaj skopiowane</label><label class="opt"><input type="radio" name="mode" value="rep">Zastąp je skopiowanymi</label></div>';
  function copyDay() {
    const from = ui.date, d = sheet('Kopiuj dzień', `<p>${cap(dLong(from))}: ${mealsWord(dayMeals(from).length)}.</p><label>Skopiuj na dzień<input type="date" id="cd" value="${addDays(from, 1)}"></label><p id="cdn" class="hint"></p>${dayMeals(from).some(m => m.more) ? '<p class="hint">Posiłek gotowany na kilka dni skopiuje się tylko na ten jeden dzień.</p>' : ''}${modeHtml}`, '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="cok">Kopiuj</button>');
    const draw = () => { const t = $('#cd', d).value, ok = C.isDate(t); $('#cdn', d).textContent = ok ? cap(dLong(t)) : ''; $('#mode', d).hidden = !ok || t === from || !dayMeals(t).length; };
    draw(); $('#cd', d).oninput = draw;
    $('#cok', d).onclick = () => { const t = $('#cd', d).value; if (!C.isDate(t) || t === from) { $('.err', d).textContent = 'Wybierz inny dzień.'; return; }
      const undo = paste(from, from, t, !$('#mode', d).hidden && $('[name=mode]:checked', d).value === 'rep'); d.close(); ui.date = t; render(); toast(`Skopiowano: ${dLong(t)}`, undo); };
  }
  function copyWeek() {
    const a = monday(ui.date), n = w => mealsIn(w, addDays(w, 6)).length, weeks = []; for (let i = -4; i <= 12; i++) if (i) weeks.push(addDays(a, i * 7));
    const d = sheet('Kopiuj tydzień', `<p>${span(a, addDays(a, 6))}: ${mealsWord(n(a))}.</p><label>Skopiuj na tydzień<select id="cw">${weeks.map(w => `<option value="${w}"${w === addDays(a, 7) ? ' selected' : ''}>${span(w, addDays(w, 6))}${n(w) ? ` (${mealsWord(n(w))})` : ''}</option>`).join('')}</select></label>${modeHtml}`, '<button data-close>Anuluj</button><button class="pri" id="cok">Kopiuj</button>');
    const draw = () => { $('#mode', d).hidden = !n($('#cw', d).value); }; draw(); $('#cw', d).onchange = draw;
    $('#cok', d).onclick = () => { const t = $('#cw', d).value, undo = paste(a, addDays(a, 6), t, !$('#mode', d).hidden && $('[name=mode]:checked', d).value === 'rep'); d.close(); ui.date = t; render(); toast(`Skopiowano na ${span(t, addDays(t, 6))}`, undo); };
  }

  // ---- widok: zakupy ----
  const period = () => { const s = ui.sdate; return ui.sview === 'day' ? [s, s] : ui.sview === 'week' ? [monday(s), addDays(monday(s), 6)] : ui.sview === 'month' ? monthRange(s) : [ui.from, ui.to]; };
  const PEN = '<svg class="pen" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/></svg>';
  const listKey = () => period().join('_');
  let order = {};
  function shopView() {
    const [a, b] = period(), { items, totals: t } = shopFor(a, b), eat = C.mealsCost(mealsIn(a, b), D.recipes, D.products);
    const head = `<div class="tools">${seg('sview', ui.sview, [['day', 'Dzień'], ['week', 'Tydzień'], ['month', 'Miesiąc'], ['range', 'Zakres']])}${ui.sview === 'range' ? `<div class="period"><h2>${span(a, b)}</h2><button data-a="range" id="range">Zmień daty</button></div>` : periodNav('sgo', ui.sview === 'day' ? `${cap(dWk(a))} ${dShort(a)}` : ui.sview === 'week' ? span(a, b) : mName(a), { day: 'dzień', week: 'tydzień', month: 'miesiąc' }[ui.sview], `<button data-a="snow" id="snow"${a <= today() && today() <= b ? ' disabled' : ''}>Dzisiaj</button>`)}</div>`;
    const part = t.missing.length ? ' <span class="tag w">niepełna</span>' : '';
    const sum = `<section class="total" aria-label="Podsumowanie"><div class="tt"><span>Koszt zakupów${part}<br><span class="hint">pełne opakowania</span></span><b class="big num">${money(t.total)}</b></div>
      <div class="bar"><i style="width:${t.count ? (t.done / t.count) * 100 : 0}%"></i></div>
      <div class="two"><div><span class="hint">Już kupione</span><b class="num">${money(t.bought)}</b></div><div><span class="hint">Zostało do kupienia</span><b class="num">${money(t.left)}</b></div></div></section>`;
    const eatBox = `<section class="panel eat"><span>Koszt posiłków${eat.missing.length ? ' <span class="tag w">niepełny</span>' : ''}<br><span class="hint">wartość składników, które zużyjesz</span></span><b class="num">${money(eat.sum)}</b></section>`;
    // Kupione są na końcu działu. W trakcie odhaczania nic nie zmienia miejsca, porządek ustala się po otwarciu listy.
    if (order.key !== a + b) order = { key: a + b, shut: new Set(items.filter(i => i.bought || i.home || i.inStock).map(i => i.id)) };
    const shut = i => (order.shut.has(i.id) ? 1 : 0);
    const groups = DEPTS.map(x => { const g = items.filter(i => i.dept === x).sort((m, n) => shut(m) - shut(n)); return g.length ? `<section class="group"><h3>${x}</h3>${g.map(itemRow).join('')}</section>` : ''; }).join('');
    const none = items.length ? '' : `<div class="panel empty"><h3>Lista jest pusta</h3><p style="margin:8px 0 14px">${ui.sview === 'day' ? 'Na ten dzień' : 'Na ten okres'} nie ma w planie posiłków ze składnikami. Dodaj posiłek do planu, a składniki pojawią się tu same.</p><a class="btn" href="#plan" style="display:inline-block;color:inherit;text-decoration:none">Przejdź do planu</a></div>`;
    return `${head}<div class="shop"><aside>${sum}${warnBox(t.missing)}${eatBox}</aside><div>${items.length ? `<div class="row sp"><span class="hint">Kupione: ${t.done} z ${t.count}</span><button data-a="add-manual" id="add-manual">+ Dopisz rzecz</button></div>` : ''}${items.length ? '<p class="hint">Odhaczenia są wspólne dla dnia, tygodnia i miesiąca.</p>' : ''}${items.some(i => i.p?.samplePrice) ? '<p class="hint">Część cen jest przykładowa.</p>' : ''}${groups}${none}${items.length ? '' : '<button data-a="add-manual" id="add-manual" style="width:100%;margin-top:12px">+ Dopisz rzecz spoza planu</button>'}</div></div>`;
  }
  function itemRow(i) {
    const p = i.p, k = i.kind, id = `data-k="${k}" data-id="${i.id}"${i.key ? ` data-key="${i.key}"` : ''}`, info = [], packs = b => (p.byWeight || C.bare(p) || i.dim === 'p' ? qty(b, i.dim) : `${C.packsFor(p, b)}\u00a0opak. × ${C.packLabel(p)}`);
    const closed = i.bought || i.home || i.inStock, note = [];
    if (k === 'manual') { info.push(`Dopisane, ilość: <b>${num(i.m.qty)}</b>`); if (i.wide) info.push(`na okres ${span(...i.wide)}`); }
    else {
      const odd = Object.entries(i.odd).map(([d, q]) => qty(q, d));
      if (i.inPlan) info.push(`Potrzeba <b>${[i.need + i.homeAll > 0 ? qty(i.need + i.homeAll, i.dim) : '', ...odd].filter(Boolean).join(' + ')}</b>`);
      if (i.homeQ > 0) info.push(`Masz w domu <b>${qty(i.homeQ, i.dim)}</b>`); else if (i.split) info.push('Kupujesz całość, zapasy zostają');
      if (i.eaten > 0) info.push(`Już zużyte ${qty(i.eaten, i.dim)}`);
      if (i.stock - i.eaten > 1e-6 && !i.inStock && i.places.length) info.push(`Masz ${i.places.join(' i ')} <b>${qty(i.stock - i.eaten, i.dim)}</b>`);
      if (!p) note.push('Produkt usunięty. Popraw składniki posiłku.');
      else {
        if (i.partial) info.push(i.have ? `Kupiono ${qty(i.have, i.dim)}` : `Z zakupu na inny dzień ${qty(i.other, i.dim)}`, `<b>Dokup ${packs(i.leftBase)}</b>`); else if (p.byWeight) { if (i.need > 0) info.push('na wagę'); } else if (i.leftBase > 0 && !C.bare(p)) info.push(`Kup <b>${packs(i.leftBase)}</b>`);
        if (i.someHome && !i.homeQ) info.push('część masz w domu');
        if (i.oddStock) note.push(`Masz ${qty(i.oddStock, i.dim).replace(/\.$/, '')} w lodówce lub zamrażarce, ale posiłek liczy to w innej jednostce. ${piece(C.dimOf(p)) && !('v' in i.odd) ? 'Podaj wagę 1 sztuki.' : 'Popraw jednostkę w składnikach posiłku.'}`);
        else if (odd.length && !C.bare(p)) note.push(piece(C.dimOf(p)) && !('v' in i.odd) ? 'Podaj wagę 1 sztuki, żeby policzyć opakowania.' : 'Popraw jednostkę w składnikach posiłku.');
      }
    }
    const sum = i.home || i.elsewhere || i.inStock ? '' : i.cost === null ? `<span class="tag w">${i.reason === 'price' ? 'brak ceny' : 'nie policzono'}</span>` : money(i.cost) + (i.reason ? ' <span class="tag w">niepełna</span>' : '');
    const box = `<label class="chk"><input type="checkbox" id="b-${i.id}" data-a="buy" ${id}${i.bought ? ' checked' : ''}${i.home || i.inStock ? ' disabled' : ''} aria-label="Kupione: ${esc(i.name)}"></label>`;
    const some = k !== 'manual' && !i.home && (i.homeQ > 0 || i.split || i.someHome);
    const home = `<button data-a="home" ${id} id="h-${i.id}" class="hm${some ? ' some' : ''}" aria-pressed="${some ? 'mixed' : i.home}" aria-label="Mam w domu: ${esc(i.name)}">Mam w${closed ? '\u00a0' : ' '}domu</button>`;
    // Kupione i „mam w domu” zajmują jeden wiersz, żeby było widać, co jeszcze zostało.
    if (closed) return `<div class="item shut">${box}<div class="n"><span>${esc(i.name)}</span>${k === 'manual' ? `<small>ilość: ${num(i.m.qty)}</small>` : !i.inPlan ? '<small>nie ma już w planie</small>' : i.home && i.places.length ? '<small>odjęte z zapasów</small>' : i.inStock ? `<small>${i.before ? 'miniony dzień' : `masz ${i.places.join(' i ')}`}</small>` : i.elsewhere ? '<small>kupione z innym dniem</small>' : i.bought && p && i.have > 0 ? `<small>${packs(i.have)}</small>` : ''}</div>${i.home ? home : i.inStock && !i.before && i.open > 0 ? home : i.inStock ? `<button class="link" data-a="go-stock" id="g-${i.id}" aria-label="Pokaż w lodówce i zamrażarce: ${esc(i.name)}">Pokaż</button>` : i.elsewhere ? '' : p ? `<button class="link num" data-a="price" ${id} id="p-${i.id}" aria-label="Zmień cenę: ${esc(i.name)}">${sum}</button>` : k === 'manual' ? `<button class="link num" data-a="edit-manual" ${id} id="e-${i.id}" aria-label="Zmień: ${esc(i.name)}">${sum}</button>` : `<div class="sum">${sum}</div>`}</div>`;
    const priceB = k === 'manual' ? `<button data-a="edit-manual" ${id} id="e-${i.id}">${PEN}Zmień</button>` : p ? `<button data-a="price" ${id} id="p-${i.id}" aria-label="Zmień cenę: ${esc(i.name)}, ${priceText(p)}">${p.price === null ? 'Dodaj<br>cenę' : `<span class="num">${PEN}${money(p.price)}</span><small>za ${per(p)}</small>`}</button>` : '';
    return `<div class="item">${box}<div class="n top"><div><span>${esc(i.name)}</span></div><div class="sum num">${sum}</div></div><small class="info">${info.join('<br>')}</small><div class="acts">${priceB}${home}</div>${note.length ? `<div class="note"><span class="tag w">${note.join(' ')}</span>${p ? ` <button class="link" data-a="product" data-id="${i.id}">Popraw produkt</button>` : ''}</div>` : ''}${i.rest ? `<div class="note hint">Z wcześniejszych tygodni mogło zostać ${qty(i.rest, i.dim).replace(/\.$/, '')}. Jeśli nadal masz, naciśnij „Mam w domu”.</div>` : ''}${i.partial ? `<div class="note"><button class="link sm" data-a="unbuy" ${id}>Cofnij wcześniejszy zakup</button></div>` : ''}</div>`;
  }
  const findItem = id => shopFor(...period()).items.find(x => x.kind === 'plan' && x.id === id);
  function editManual(b, fn) { const l = getList(b.dataset.key), m = l.manual.find(x => x.id === b.dataset.id); if (m) { fn(m); saveList(b.dataset.key, l); } }
  function editIn(it, k, fn) { const l = getList(k), s = l.items[it.id] || { home: false, parts: [] }; fn(s); l.items[it.id] = { ...s, name: it.name, dept: it.dept }; saveList(k, l); }
  const snapLists = () => { const old = new Map([...D.lists].map(([k, l]) => [k, structuredClone(l)])); return id => () => {
    for (const k of new Set([...old.keys(), ...D.lists.keys()])) { const l = getList(k), was = old.get(k)?.items[id]; if (JSON.stringify(was) === JSON.stringify(l.items[id])) continue; if (was) l.items[id] = was; else delete l.items[id]; saveList(k, l); } }; };
  function buyItem(id) { const it = findItem(id), n = uid(); if (it) for (const [d, part] of C.buyParts(it, n, ...period())) editIn(it, C.dayKey(d), s => s.parts.push(part)); }
  // Cofnięcie zakupu usuwa go ze wszystkich dni, których dotyczył.
  function unbuyItem(id) {
    const it = findItem(id), [a, b] = period(), was = new Set(), undo = snapLists()(id); if (!it) return;
    const drop = ok => {
      const nums = new Set([...D.lists].flatMap(([k, l]) => (l.items[id]?.parts || []).filter(p => ok(p, k.slice(0, 10))).map(p => p.b)));
      for (const [k, l] of [...D.lists]) if (l.items[id]?.parts.some(p => nums.has(p.b))) { was.add(k.slice(0, 10)); editIn(it, k, s => { s.parts = s.parts.filter(p => !nums.has(p.b)); }); }
    };
    drop((p, d) => d >= a && d <= b); const now = findItem(id); if (now && (now.bought || now.partial)) drop(p => monday(p.from) <= b && addDays(monday(p.to), 6) >= a);
    const other = [...was].filter(d => d < a || d > b).sort();
    if (other.length) toast(`Zakup był też na: ${other.slice(0, 3).map(d => dWk(d) + ' ' + dShort(d)).join(', ')}${other.length > 3 ? ' i inne dni' : ''}. Tam też odznaczono.`, undo); else if (it.partial) toast('Cofnięto wcześniejszy zakup', undo);
  }
  // „Mam w domu”: całość jednym naciśnięciem albo część wpisana w oknie. To, co jest w spisie lodówki i zamrażarki, schodzi ze stanu od razu.
  const homeOff = it => { const [a0, b] = period(), t = today(), a = a0 < t && it.cells.some(c => c.n && c.d >= t) ? t : a0; // minionych dni nie cofa
    for (const [k, l] of [...D.lists]) { const [x, y] = k.split('_'), o = l.items[it.id]; if ((o?.home || o?.hq !== undefined) && x <= b && y >= a) editIn(it, k, s => { s.home = false; delete s.hq; delete s.hd; delete s.ht; }); } };
  const homeAll = it => { for (const c of it.act) editIn(it, C.dayKey(c.d), s => { s.home = true; delete s.hq; delete s.hd; s.ht = Date.now(); }); };
  function homePart(it, q) {
    homeOff(it); const now = findItem(it.id); if (!now || (!q && !now.got)) return;
    for (const [d, x] of C.splitHome(now, q, today())) editIn(now, C.dayKey(d), s => { s.hq = x; s.hd = now.dim; s.ht = Date.now(); });
  }
  function homeDo(it, fn, msg) {
    const undo = snapLists()(it.id), left = () => new Map(C.PLACES.map(p => [p.id, C.stockState(today(), D).filter(s => s.pid === it.id && s.place === p.id).reduce((n, s) => n + (s.shown || 0), 0)])), was = left();
    fn(); const now = left(), diff = C.PLACES.map(p => [p, was.get(p.id) - now.get(p.id)]), txt = (l, w) => (l.length ? ` ${w} ${l.map(([p, q]) => `${p.id === 'lodowka' ? 'lodówka' : 'zamrażarka'} ${qty(Math.abs(q), it.dim)}`).join(', ')}.` : '');
    render(); toast(msg + txt(diff.filter(([, q]) => q > 1e-6), 'Zeszło ze stanu:') + txt(diff.filter(([, q]) => q < -1e-6), 'Wróciło na stan:'), undo);
  }
  function homeItem(id) {
    const it = findItem(id), [a, b] = period(); if (!it) return;
    if (it.home) return homeDo(it, () => homeOff(it), a !== b ? 'Odznaczono „mam w domu” na cały ten okres.' : 'Odznaczono „mam w domu”.');
    if (it.inStock) return homeDo(it, () => homeAll(it), `${it.name}: masz w domu.`);
    homeSheet(it);
  }
  function homeSheet(it) {
    const p = it.p, [a, b] = period(), odd = !p || Object.keys(it.odd).length > 0, u = p && C.unitLabel(it.dim === 'p' ? 'porcje' : baseUnit({ ...p, packSize: 1 })), f = x => raw(+x.toFixed(3)), some = it.marked;
    const st = C.stockState(today(), D).filter(s => s.pid === it.id && s.now !== null), own = st.reduce((n, s) => n + s.free + s.next.filter(x => x.d <= b).reduce((m, x) => m + x.q, 0), 0);
    const h0 = it.got, need = it.act.length > 1 ? 'Na ten okres potrzeba' : 'Potrzeba';
    const d = sheet(it.name, `${odd ? '' : `<p>${need} <b>${qty(it.ask, it.dim)}</b>${it.ask - it.open > 1e-6 ? `, z tego kupione ${qty(it.ask - it.open, it.dim)}` : ''}.${own > 0 ? ` W spisie lodówki i zamrażarki masz <b>${qty(own, it.dim)}</b>.` : ''}</p>`}
      <button class="big" id="hall">Mam wszystko, nic nie kupuję</button>
      ${odd ? `<p class="hint">Tu nie da się wpisać części, bo posiłek liczy ten produkt w innej jednostce niż sklep.${p ? ' <button class="link sm" id="hfix">Popraw produkt</button>' : ''}</p>` : `<div class="panel"><b>Albo mam tylko część:</b><div class="two" style="margin-top:8px"><label>Mam w domu (${u})<input id="hh" inputmode="decimal" autocomplete="off" value="${some || h0 > 0 ? f(h0) : ''}" placeholder="0"></label><label>Do kupienia (${u})<input id="hb" inputmode="decimal" autocomplete="off" value="${f(it.open - h0)}"></label></div><p class="hint" id="hn" role="status" style="margin-top:8px"></p></div>`}`,
      `<p class="err grow" style="flex-basis:100%" role="alert"></p>${some ? '<button class="del" id="hoff">Nie mam w domu</button>' : '<button data-close>Anuluj</button>'}${odd ? '' : '<button class="pri" id="hok">Zapisz część</button>'}`, { enter: !odd, typing: !odd, dirty: () => !odd && h.value + '|' + buy.value !== start });
    $('#hall', d).onclick = () => { d.close(); homeDo(it, () => homeAll(it), `${it.name}: masz w domu.`); };
    if ($('#hoff', d)) $('#hoff', d).onclick = () => { d.close(); homeDo(it, () => homeOff(it), 'Odznaczono „mam w domu”.'); };
    if ($('#hfix', d)) $('#hfix', d).onclick = () => { d.close(); productForm(it.id); };
    if (odd) return;
    const h = $('#hh', d), buy = $('#hb', d), start = h.value + '|' + buy.value, err = m => { $('.err', d).textContent = m; };
    const note = () => {
      const q = parseNum(h.value) ?? 0; if (!(q >= 0)) { $('#hn', d).textContent = ''; return; }
      const left = Math.max(0, it.open - q), packed = !left ? 0 : p.byWeight || C.bare(p) ? left : C.packsFor(p, left) * C.packBase(p), drop = Math.min(q, own, it.open);
      $('#hn', d).innerHTML = noDbl(`${left > 1e-6 ? `W sklepie: <b>${p.byWeight || C.bare(p) || it.dim === 'p' ? qty(left, it.dim) : `${C.packsFor(p, left)}\u00a0opak. × ${C.packLabel(p)}`}</b>${p.price === null ? ', brak ceny' : `, ${money(C.buyCost(p, packed))}`}.` : 'Nic nie trzeba kupować.'}${drop > 1e-6 ? ` Ze stanu zejdzie ${qty(drop, it.dim)}.` : ''}`);
    };
    const link = (from, to) => { from.oninput = () => { err(''); const q = parseNum(from.value) ?? 0; if (q >= 0) to.value = f(Math.max(0, it.open - q)); note(); }; };
    link(h, buy); link(buy, h); note();
    $('#hok', d).onclick = () => {
      const q = parseNum(h.value) ?? 0, w = parseNum(buy.value) ?? 0;
      if (!(q >= 0)) { h.focus(); return err('Wpisz liczbę, na przykład 200.'); } if (!(w >= 0)) { buy.focus(); return err('Wpisz liczbę, na przykład 200.'); }
      if (w > it.open + 1e-3) { buy.focus(); return err(`Do planu potrzeba najwyżej ${qty(it.open, it.dim)}. Więcej dopiszesz przyciskiem „Dopisz rzecz”.`); }
      if (!q && !some && !h0) { h.focus(); return err('Wpisz, ile masz w domu.'); }
      const all = q >= it.open - 1e-3; d.close(); homeDo(it, () => (all ? homeAll(it) : homePart(it, q)), all ? `${it.name}: masz w domu.` : q ? `Masz ${qty(q, it.dim)}, do kupienia ${qty(it.open - q, it.dim)}.` : 'Zapisano: kupujesz całość.');
    };
  }
  function priceSheet(id) {
    if (C.bare(D.products.get(id))) return productForm(id);
    const p = D.products.get(id), d = sheet(p.name, `<label>Cena za ${per(p)} (zł)<input id="np" inputmode="decimal" autocomplete="off" value="${p.price === null ? '' : num2(p.price)}"></label><p class="hint">Nowa cena zapisze się też w produktach i przeliczy wszystkie koszty.</p>`, '<p class="err grow" style="flex-basis:100%" role="alert"></p><button data-close>Anuluj</button><button class="pri" id="nok">Zapisz cenę</button>', { focus: '#np', enter: true, dirty: () => inp.value !== start });
    const inp = $('#np', d), start = inp.value; inp.select();
    const save = () => { const v = parseNum(inp.value); if (v === null || Number.isNaN(v)) { $('.err', d).textContent = 'Wpisz cenę, na przykład 3,50.'; return; }
      const cur = D.products.get(id), price = C.round2(v); if (cur && (cur.price !== price || cur.samplePrice)) Store.put('products', id, { ...cur, price, priceDate: cur.price === price ? cur.priceDate : today(), sample: false, samplePrice: false }); d.close(); render(); toast('Cena zapisana'); };
    $('#nok', d).onclick = save;
  }
  function manualSheet(id, key = listKey()) {
    const m = (id && getList(key).manual.find(x => x.id === id)) || { name: '', qty: 1, price: null, dept: 'Inne' };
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
  const setRange = (from, to) => { ui.from = from; ui.to = to; keepUi(); render(); };

  // ---- kopia danych i przykłady ----
  function dataSheet() {
    const d = sheet('Kopia danych', `<div class="panel"><h3>Zapisz kopię</h3><p class="hint" style="margin:6px 0 12px">Plik zawiera wszystkie produkty, propozycje posiłków, plan, zapasy i listy zakupów. Trzymaj go w bezpiecznym miejscu.</p><button class="pri" id="ex" style="width:100%">Zapisz kopię do pliku</button></div>
      <div class="panel"><h3>Przywróć z kopii</h3><p class="hint" style="margin:6px 0 12px">Dane z pliku zastąpią wszystko, co jest teraz w aplikacji.</p><button id="im" style="width:100%">Wybierz plik z kopią</button><input type="file" id="imf" accept=".json,application/json,text/plain" hidden></div>
      ${hasSamples() ? '<div class="panel"><h3>Przykłady</h3><p class="hint" style="margin:6px 0 12px">Przykładowe produkty mają wymyślone ceny.</p><button class="del" data-a="del-samples" style="width:100%">Usuń przykłady</button></div>' : ''}<p class="err" role="alert"></p>`);
    const err = m => { $('.err', d).textContent = m; };
    $('#ex', d).onclick = async () => {
      err('');
      const text = JSON.stringify({ app: 'planer-posilkow', version: 1, date: today(), data: Object.fromEntries(C.COLS.map(c => [c, Object.fromEntries(D[c])])) }, null, 1), filename = `planer-posilkow-${today()}.json`;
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
      const n = x => `${x.products.size} ${plural(x.products.size, 'produkt', 'produkty', 'produktów')}, ${x.recipes.size} ${plural(x.recipes.size, 'propozycja', 'propozycje', 'propozycji')}, ${x.days.size} ${plural(x.days.size, 'zaplanowany dzień', 'zaplanowane dni', 'zaplanowanych dni')}${x.stock ? `, zapasy: ${[...x.stock.values()].filter(s => !s.end).length}` : ''}`;
      if (!await ask('Przywrócić dane z pliku?', `<p>W pliku: <b>${n(b.data)}</b>${C.isDate(b.date.slice(0, 10)) ? `, kopia z ${dNum(b.date.slice(0, 10))}` : ''}.</p><p>Teraz w aplikacji: <b>${n(D)}</b>.</p>${b.skipped ? `<p class="warn">Uszkodzone pozycje, które zostaną pominięte: ${b.skipped}.</p>` : ''}${b.data.stock ? '' : '<p>Ta kopia jest starsza niż spis lodówki, więc lodówka i zamrażarka zostaną bez zmian.</p>'}<div class="warn">Obecne dane zostaną zastąpione. Tego nie da się cofnąć.</div>`, [['Anuluj', 0], ['Zastąp dane', 1, 'pri']])) return;
      // Kopia sprzed spisu lodówki: zapasy zostają, razem z produktami, których w kopii nie ma.
      if (!b.data.stock) { settle(); for (const [id, s] of [...D.stock]) {
        const p = D.products.get(s.pid); if (b.data.products.has(s.pid)) continue; if (s.end || !p) { Store.del('stock', id); continue; }
        const same = [...b.data.products].find(([, x]) => norm(x.name) === norm(p.name) && C.toBase(x, 1, s.unit) !== null);
        if (same) Store.put('stock', id, { ...s, pid: same[0] }); else b.data.products.set(s.pid, p);
      } }
      for (const c of C.COLS) { if (!b.data[c]) continue; for (const [id, x] of b.data[c]) Store.put(c, id, x); for (const id of [...D[c].keys()]) if (!b.data[c].has(id)) Store.del(c, id); }
      d.close(); render(); toast('Dane przywrócone z kopii');
    };
  }
  // Dokłada tylko to, czego brakuje. Własnych produktów, cen i propozycji nie zmienia.
  function loadSamples() {
    const all = new Map(Samples(today()).products), add = noSamples(), ids = new Map();
    for (const [, r] of add) for (const i of r.ingredients) if (!ids.has(i.pid)) {
      const own = D.products.has(i.pid) ? i.pid : [...D.products].find(([, p]) => norm(p.name) === norm(all.get(i.pid).name))?.[0];
      ids.set(i.pid, own || i.pid); if (!own) Store.put('products', i.pid, all.get(i.pid));
    }
    for (const [id, r] of add) Store.put('recipes', id, { ...r, ingredients: r.ingredients.map(i => ({ ...i, pid: ids.get(i.pid) })) });
    $$('dialog').forEach(x => x.close()); render(); toast(`Dodano: ${add.length} ${plural(add.length, 'propozycja', 'propozycje', 'propozycji')}`);
  }
  async function delSamples() {
    const rs = [...D.recipes].filter(([, r]) => r.sample).map(([id]) => id), own = [...D.recipes].filter(([, r]) => !r.sample).flatMap(([, r]) => r.ingredients.map(i => i.pid)).concat([...D.stock.values()].filter(s => !s.end).map(s => s.pid));
    const all = [...D.products].filter(([, p]) => p.sample).map(([id]) => id), ps = all.filter(id => !own.includes(id)), planned = rs.reduce((n, id) => n + usesRecipe(id).length, 0);
    if (!ps.length && !rs.length) { toast('Pozostałe przykładowe produkty są w Twoich posiłkach albo w lodówce, więc zostają.'); return; }
    if (!await ask('Usunąć przykłady?', `<p>Znikną: ${rs.length} ${plural(rs.length, 'propozycja', 'propozycje', 'propozycji')} i ${ps.length} ${plural(ps.length, 'produkt', 'produkty', 'produktów')}. Przykłady, które zmieniłaś, zostają.</p>${all.length > ps.length ? `<p>Produkty użyte w Twoich posiłkach albo wpisane do lodówki też zostają (${all.length - ps.length}).</p>` : ''}${planned ? `<div class="warn">Przykładowe posiłki są w planie. Zniknie też stamtąd ${mealsWord(planned)}.</div>` : ''}`, [['Zostaw', 0], ['Usuń przykłady', 1, 'del']])) return;
    settle();
    for (const [d, x] of [...D.days]) { const m = x.meals.filter(y => !rs.includes(y.rid)); if (m.length !== x.meals.length) saveDay(d, m); }
    for (const [k, l] of [...D.lists]) if (ps.some(id => l.items[id])) { const x = getList(k); ps.forEach(id => delete x.items[id]); saveList(k, x); }
    rs.forEach(id => Store.del('recipes', id)); ps.forEach(id => Store.del('products', id));
    $$('dialog').forEach(x => x.close()); render(); toast('Przykłady usunięte');
  }

  // ---- rysowanie i zdarzenia ----
  const VIEWS = { plan: planView, propozycje: recipesView, lodowka: stockView, produkty: productsView, zakupy: shopView };
  let loaded = false;
  function render() {
    if (!loaded) return;
    const a = document.activeElement, main = $('#main'), fid = main.contains(a) ? a.id : '', sel = fid && a.type === 'search' ? a.selectionStart : null;
    main.innerHTML = VIEWS[ui.tab]();
    if (fid) { const n = document.getElementById(fid); if (n) { n.focus({ preventScroll: true }); if (sel !== null) n.setSelectionRange(sel, sel); } }
    $$('#nav a').forEach(x => (x.hash === '#' + ui.tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
  }
  const tabOf = () => { const t = location.hash.slice(1); return VIEWS[t] ? t : t === 'przepisy' ? 'propozycje' : 'plan'; };
  const route = () => { const t = tabOf(), old = ui.tab; ui.tab = t; order = {}; if (old === 'plan' && t === 'zakupy') ui.sdate = ui.date; render(); if (old !== ui.tab) scrollTo(0, 0); };
  const shift = (v, s, n) => (v === 'day' ? addDays(s, n) : v === 'week' ? addDays(s, 7 * n) : C.addMonths(s, n));
  const act = {
    view(b) { ui.view = b.dataset.v; keepUi(); }, now() { ui.date = today(); }, go(b) { ui.date = shift(ui.view === 'month' ? 'month' : 'week', ui.date, +b.dataset.n); },
    pick(b) { ui.date = b.dataset.d; if (b.dataset.scroll && !wide.matches) queueMicrotask(() => $('#daypanel').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })); },
    'open-day'(b) { ui.date = b.dataset.d; ui.view = 'day'; scrollTo(0, 0); },
    snow() { ui.sdate = today(); }, rcat(b) { ui.rcat = b.dataset.v; }, sview(b) { ui.sview = b.dataset.v; keepUi(); }, sgo(b) { ui.sdate = shift(ui.sview, ui.sdate, +b.dataset.n); }
  };
  const edit = {
    'add-meal'(b) { const { d, c } = b.dataset; ui.date = d; pickRecipe(d, c, rid => mealSheet(d, { id: uid(), rid, cat: c, servings: D.recipes.get(rid).servings }, true)); },
    meal(b) { const m = D.days.get(b.dataset.d)?.meals.find(x => x.id === b.dataset.id); if (m) mealSheet(b.dataset.d, m, false, true, b.dataset.on || b.dataset.d); },
    'copy-day': copyDay, 'copy-week': copyWeek, recipe: b => recipeSheet(b.dataset.id), 'new-recipe': () => recipeEditor(), product: b => productForm(b.dataset.id), 'new-product': () => productForm(null, {}),
    advice: b => adviceSheet(b.dataset.d || today()), 'adv-add'(b) { const { d, c, id } = b.dataset; mealSheet(d, { id: uid(), rid: id, cat: c, servings: D.recipes.get(id).servings }, true, true); },
    'go-stock'() { location.hash = '#lodowka'; }, 'add-stock': b => addStock(b.dataset.v), 'add-ready': b => readySheet(b.dataset.v), stock(b) { const s = findStock(b.dataset.id); if (s?.p) stockSheet(s.place, null, s.id); else if (s) removeStock(s.id); },
    'clear-stock'() { const undo = snapStock(), l = C.stockState(today(), D).filter(s => s.now === 0); l.forEach(s => closeStock(s)); render(); toast('Usunięto zużyte', undo); },
    'load-samples': loadSamples, 'del-samples': delSamples, data: dataSheet, range: rangeSheet, price: b => priceSheet(b.dataset.id), 'add-manual': () => manualSheet(), 'edit-manual': b => manualSheet(b.dataset.id, b.dataset.key),
    unbuy(b) { unbuyItem(b.dataset.id); render(); },
    home(b) { if (b.dataset.k === 'manual') editManual(b, m => { m.home = !m.home; m.bought = false; }); else homeItem(b.dataset.id); render(); },
    buy(b) { if (b.dataset.k === 'manual') editManual(b, m => { m.bought = b.checked; m.home = false; }), hush(); else { hush(); (b.checked ? buyItem : unbuyItem)(b.dataset.id); } render(); }
  };
  // Odświeżenie: najpierw zapis zmian i pobranie nowej wersji plików, dopiero potem przeładowanie. Bez internetu strona zostaje.
  let turning = false;
  async function refresh(b) {
    if (turning) return; turning = true; b.classList.add('spin'); b.setAttribute('aria-busy', 'true');
    const stop = m => { turning = false; b.classList.remove('spin'); b.removeAttribute('aria-busy'); toast(m); };
    for (let i = 0; !Store.idle() && i < 40; i++) await new Promise(r => setTimeout(r, 200));
    if (!Store.idle()) return stop('Ostatnie zmiany jeszcze się nie zapisały. Sprawdź internet i spróbuj ponownie.');
    if (location.protocol !== 'file:') try {
      const got = await Promise.all(['', 'app.css', 'core.js', 'samples.js', 'store.js', 'app.js'].map(f => fetch(f || location.pathname, { cache: 'reload', signal: AbortSignal.timeout(10000) }))); if (got.some(r => !r.ok)) throw 0;
    } catch { return stop('Nie udało się odświeżyć. Sprawdź internet i spróbuj ponownie.'); }
    if (!Store.idle() || $('dialog')) return stop('Odświeżanie przerwane, bo trwa edycja. Naciśnij jeszcze raz.');
    try { sessionStorage.setItem('planer-odswiezony', '1'); } catch {} location.reload();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'refresh') { refresh(b); return; }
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
  Store.onchange = () => { if (Store.ready || C.COLS.some(c => D[c].size)) { loaded = true; render(); } if (Store.ready) try { if (sessionStorage.getItem('planer-odswiezony')) { sessionStorage.removeItem('planer-odswiezony'); toast('Strona odświeżona'); } } catch {} };
  ui.tab = tabOf();
  // Po wgraniu nowej wersji strony przywróć widok i niedokończoną propozycję.
  const hot = window.claude?.hot;
  hot?.snapshot(() => { const d = draft && $('#rn') ? structuredClone(draft) : null; if (d) { d.r.name = $('#rn').value; d.r.cats = $$('[id^=rk-]:checked').map(x => x.value); d.r.servings = parseNum($('#serv').value) || d.r.servings; } return { ui: { ...ui }, draft: d }; });
  const boot = s => { if (s?.ui) Object.assign(ui, s.ui); Store.start(banner).then(() => {
    if (!s?.draft) return; const w = setInterval(() => { if (!Store.ready) return; clearInterval(w); recipeEditor(s.draft.id, s.draft.r, null, true); }, 100); }); };
  hot?.ready ? hot.ready(boot) : boot(hot?.data);
})();
