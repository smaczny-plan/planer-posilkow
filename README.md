# Planer posiłków

Aplikacja po polsku do planowania posiłków na cały miesiąc. Z własnych przepisów i cen produktów sama tworzy listę zakupów i liczy koszt.

- **Plan:** dzień, tydzień i miesiąc, pięć kategorii posiłków, kopiowanie dnia i tygodnia.
- **Przepisy:** składniki z bazy produktów, koszt przepisu i jednej porcji.
- **Produkty:** opakowania, ceny i data ostatniej zmiany ceny.
- **Zakupy:** zsumowana lista według działów sklepu, odhaczanie, „mam w domu”, rzeczy spoza planu.

Aplikacja pokazuje dwie kwoty: koszt posiłków (zużyte składniki) i koszt zakupów (pełne opakowania).

## Uruchomienie na komputerze

Pobierz projekt (Code → Download ZIP), rozpakuj go i otwórz `app/index.html` w przeglądarce. Dane zapisują się tylko w tej przeglądarce, więc co jakiś czas użyj przycisku „Kopia danych”.

Zapis wspólny dla telefonu i komputera działa tylko w wersji umieszczonej na claude.ai. Pod zwykłym adresem w internecie, np. na GitHub Pages, aplikacja w tej postaci nie zapisze danych.

## Dla programistów

Czysty HTML, CSS i JavaScript, bez instalowania bibliotek. Testy (Node.js):

```
node --test --test-force-exit test/core.test.js test/store.test.js
```

Podgląd: `node test/serve.js`, potem http://localhost:4173.

Ceny w przykładowych danych są wymyślone.
