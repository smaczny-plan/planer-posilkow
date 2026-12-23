// Przykładowe produkty i przepisy. Ceny są wymyślone i tak oznaczone w aplikacji.
(function (root) {
  const P = (id, name, dept, packSize, unit, price, pieceWeight) => ['p-' + id, { name, dept, byWeight: false, packSize, unit, price, pieceWeight: pieceWeight || null }];
  const W = (id, name, dept, price, pieceWeight) => ['p-' + id, { name, dept, byWeight: true, packSize: 1, unit: 'kg', price, pieceWeight: pieceWeight || null }];
  const V = 'Warzywa i owoce', N = 'Nabiał', S = 'Produkty suche';
  const products = [
    P('maka', 'Mąka pszenna', S, 1, 'kg', 3.5), P('platki', 'Płatki owsiane', S, 500, 'g', 3.2), P('makaron', 'Makaron', S, 500, 'g', 4.9),
    P('ryz', 'Ryż', S, 1, 'kg', 6.5), P('oliwa', 'Oliwa', S, 500, 'ml', 26), P('pomidory-puszka', 'Pomidory w puszce', S, 400, 'g', 4.2),
    P('ciecierzyca', 'Ciecierzyca w puszce', S, 400, 'g', 4.5), P('miod', 'Miód', S, 400, 'g', 18), P('orzechy', 'Orzechy włoskie', S, 100, 'g', 6.5),
    P('mleko', 'Mleko', N, 1, 'l', 3.9), P('jajka', 'Jajka', N, 10, 'szt', 11), P('maslo', 'Masło', N, 200, 'g', 7.5),
    P('jogurt', 'Jogurt naturalny', N, 400, 'g', 3.8), P('ser', 'Ser żółty', N, 150, 'g', 6.9), P('chleb', 'Chleb', 'Pieczywo', 500, 'g', 5.5, 35),
    P('tortilla', 'Tortilla', 'Pieczywo', 6, 'szt', 7), W('kurczak', 'Filet z kurczaka', 'Mięso i ryby', 26.9),
    W('banany', 'Banany', V, 6.5, 150), W('marchew', 'Marchew', V, 3.5, 80), W('cebula', 'Cebula', V, 3.9, 100), W('pomidory', 'Pomidory', V, 12),
    W('jablka', 'Jabłka', V, 4.5, 180), P('salata', 'Sałata', V, 1, 'szt', 4.5), P('szpinak', 'Szpinak mrożony', 'Mrożonki', 450, 'g', 6.5)
  ];
  const names = new Map(products.map(([id, p]) => [id, p.name]));
  const R = (id, name, cats, servings, ing, steps, notes) => ['r-' + id, { name, cats, servings, steps, notes: notes || '',
    ingredients: ing.split(', ').map(x => { const [pid, qty, unit] = x.split(' '); return { pid: 'p-' + pid, qty: +qty, unit, name: names.get('p-' + pid) }; }) }];
  const recipes = [
    R('owsianka', 'Owsianka z bananem', ['sniadanie'], 2, 'platki 100 g, mleko 400 ml, banany 1 szt, orzechy 30 g, miod 20 g', '1. Zagotuj mleko z płatkami i gotuj 5 minut na małym ogniu.\n2. Dodaj pokrojonego banana, orzechy i miód.'),
    R('nalesniki', 'Naleśniki', ['sniadanie', 'kolacja'], 4, 'maka 300 g, mleko 500 ml, jajka 2 szt, maslo 30 g', '1. Zmiksuj mąkę, mleko i jajka na gładkie ciasto. Odstaw na 15 minut.\n2. Smaż cienkie naleśniki na maśle, po minucie z każdej strony.', 'Dobre też na zimno następnego dnia.'),
    R('spaghetti', 'Makaron z sosem pomidorowym', ['obiad'], 4, 'makaron 400 g, pomidory-puszka 800 g, cebula 1 szt, marchew 1 szt, oliwa 20 ml, ser 60 g', '1. Podsmaż na oliwie posiekaną cebulę i startą marchew.\n2. Dodaj pomidory i gotuj 20 minut.\n3. Wymieszaj z ugotowanym makaronem i posyp serem.'),
    R('kurczak', 'Kurczak z ryżem i szpinakiem', ['obiad', 'wynos'], 4, 'kurczak 600 g, ryz 300 g, szpinak 450 g, cebula 1 szt, oliwa 20 ml', '1. Ugotuj ryż.\n2. Podsmaż cebulę i pokrojonego kurczaka, aż mięso nie będzie różowe w środku.\n3. Dodaj szpinak i duś 10 minut.'),
    R('tortilla', 'Tortilla z kurczakiem', ['kolacja', 'wynos'], 2, 'tortilla 2 szt, kurczak 200 g, salata 0.5 szt, pomidory 150 g, jogurt 60 g', '1. Usmaż pokrojonego kurczaka.\n2. Posmaruj placki jogurtem, ułóż warzywa i mięso, zwiń.'),
    R('kanapki', 'Kanapki z serem i pomidorem', ['wynos', 'sniadanie'], 1, 'chleb 2 szt, maslo 10 g, ser 40 g, pomidory 60 g', 'Posmaruj chleb masłem, dodaj ser i plasterki pomidora.', '1 szt. chleba to kromka (35 g).'),
    R('jogurt', 'Jogurt z jabłkiem i orzechami', ['przekaski'], 1, 'jogurt 200 g, jablka 1 szt, orzechy 15 g', 'Pokrój jabłko, wymieszaj z jogurtem i posyp orzechami.'),
    R('hummus', 'Pasta z ciecierzycy z marchewką', ['przekaski', 'wynos'], 4, 'ciecierzyca 400 g, oliwa 30 ml, marchew 4 szt', '1. Odsącz ciecierzycę i zmiksuj z oliwą na gładko. Dopraw do smaku.\n2. Podawaj z pokrojoną marchewką.')
  ];
  const make = date => ({
    products: products.map(([id, p]) => [id, { ...p, priceDate: date, sample: true, samplePrice: true }]),
    recipes: recipes.map(([id, r]) => [id, { ...r, sample: true }])
  });
  if (typeof module !== 'undefined') module.exports = make; else root.Samples = make;
})(typeof window !== 'undefined' ? window : globalThis);
