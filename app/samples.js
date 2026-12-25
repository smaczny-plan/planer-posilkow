// Przykładowe produkty i propozycje posiłków. Ceny są wymyślone i tak oznaczone w aplikacji.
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
    W('jablka', 'Jabłka', V, 4.5, 180), P('salata', 'Sałata', V, 1, 'szt', 4.5), P('szpinak', 'Szpinak mrożony', 'Mrożonki', 450, 'g', 6.5),
    P('twarog', 'Twaróg', N, 250, 'g', 5.9), P('mozzarella', 'Mozzarella', N, 125, 'g', 4.9), P('smietana', 'Śmietana', N, 200, 'g', 3.6), P('tunczyk', 'Tuńczyk w puszce', S, 170, 'g', 8.5),
    W('ziemniaki', 'Ziemniaki', V, 3.2, 120), W('ogorki', 'Ogórki', V, 9, 180), W('losos', 'Filet z łososia', 'Mięso i ryby', 79), P('brokul', 'Brokuł mrożony', 'Mrożonki', 450, 'g', 7.5)
  ];
  const names = new Map(products.map(([id, p]) => [id, p.name]));
  const R = (id, name, cats, servings, ing) => ['r-' + id, { name, cats, servings,
    ingredients: ing.split(', ').map(x => { const [pid, qty, unit] = x.split(' '); return { pid: 'p-' + pid, qty: +qty, unit, name: names.get('p-' + pid) }; }) }];
  const recipes = [
    R('owsianka', 'Owsianka z bananem', ['sniadanie'], 2, 'platki 100 g, mleko 400 ml, banany 1 szt, orzechy 30 g, miod 20 g'),
    R('jajecznica', 'Jajecznica z pomidorem', ['sniadanie', 'kolacja'], 2, 'jajka 5 szt, maslo 15 g, pomidory 150 g, chleb 4 szt'),
    R('twarozek', 'Twarożek z ogórkiem i chlebem', ['sniadanie', 'kolacja'], 2, 'twarog 250 g, jogurt 50 g, ogorki 1 szt, chleb 4 szt'),
    R('nalesniki', 'Naleśniki', ['sniadanie', 'kolacja'], 4, 'maka 300 g, mleko 500 ml, jajka 2 szt, maslo 30 g'),
    R('spaghetti', 'Makaron z sosem pomidorowym', ['obiad'], 4, 'makaron 400 g, pomidory-puszka 800 g, cebula 1 szt, marchew 1 szt, oliwa 20 ml, ser 60 g'),
    R('kurczak', 'Kurczak z ryżem i szpinakiem', ['obiad', 'wynos'], 4, 'kurczak 600 g, ryz 300 g, szpinak 450 g, cebula 1 szt, oliwa 20 ml'),
    R('losos', 'Łosoś z ziemniakami i brokułem', ['obiad'], 2, 'losos 300 g, ziemniaki 500 g, brokul 300 g, maslo 20 g'),
    R('zupa', 'Zupa pomidorowa z ryżem', ['obiad'], 4, 'pomidory-puszka 800 g, marchew 3 szt, cebula 1 szt, ryz 150 g, smietana 100 g, maslo 20 g'),
    R('tortilla', 'Tortilla z kurczakiem', ['kolacja', 'wynos'], 2, 'tortilla 2 szt, kurczak 200 g, salata 0.5 szt, pomidory 150 g, jogurt 60 g'),
    R('salatka', 'Sałatka z tuńczykiem', ['kolacja', 'wynos'], 2, 'tunczyk 170 g, salata 0.5 szt, pomidory 200 g, ogorki 1 szt, jajka 2 szt, oliwa 15 ml'),
    R('kanapki', 'Kanapki z serem i pomidorem', ['wynos', 'sniadanie'], 1, 'chleb 2 szt, maslo 10 g, ser 40 g, pomidory 60 g'),
    R('jogurt', 'Jogurt z jabłkiem i orzechami', ['przekaski'], 1, 'jogurt 200 g, jablka 1 szt, orzechy 15 g'),
    R('hummus', 'Pasta z ciecierzycy z marchewką', ['przekaski', 'wynos'], 4, 'ciecierzyca 400 g, oliwa 30 ml, marchew 4 szt'),
    R('koreczki', 'Pomidory z mozzarellą', ['przekaski'], 2, 'mozzarella 125 g, pomidory 200 g, oliwa 10 ml'),
    R('koktajl', 'Koktajl bananowy', ['przekaski', 'sniadanie'], 2, 'banany 2 szt, mleko 400 ml, miod 10 g'),
    R('jablka-pieczone', 'Pieczone jabłka z miodem i orzechami', ['deser'], 4, 'jablka 4 szt, miod 40 g, orzechy 40 g'),
    R('deser-twarogowy', 'Deser twarogowy z bananem', ['deser', 'przekaski'], 2, 'twarog 250 g, jogurt 100 g, banany 1 szt, miod 20 g')
  ];
  const make = date => ({
    products: products.map(([id, p]) => [id, { ...p, priceDate: date, sample: true, samplePrice: true }]),
    recipes: recipes.map(([id, r]) => [id, { ...r, sample: true }])
  });
  if (typeof module !== 'undefined') module.exports = make; else root.Samples = make;
})(typeof window !== 'undefined' ? window : globalThis);
