# Planer posiłków

Aplikacja po polsku do planowania posiłków na cały miesiąc. Dodajesz propozycje posiłków ze składnikami i wstawiasz je do planu, a aplikacja sama tworzy listę zakupów na dzień, tydzień lub miesiąc i liczy koszt.

- **Plan:** dzień, tydzień i miesiąc, sześć kategorii posiłków, kopiowanie dnia i tygodnia. Posiłek można ugotować raz na kilka dni: składniki trafiają na zakupy raz, w dniu gotowania.
- **Propozycje:** śniadania, obiady, kolacje, przekąski, desery i posiłki na wynos. Każda ma listę składników i koszt jednej porcji.
- **Lodówka:** spis tego, co jest w lodówce i zamrażarce, z ilością i datą „zużyj do”, a przy warzywach i owocach także z datą zakupu. Posiłki z planu same odejmują składniki, a lista zakupów pokazuje tylko to, czego brakuje. Są tu też gotowe dania liczone w porcjach: wybierasz je przy planowaniu, a porcje same schodzą ze stanu.
- **Doradca:** przy planowaniu podpowiada własne propozycje, które zużyją to, co się zaraz zepsuje, i wymagają najmniej zakupów.
- **Produkty:** opakowania, ceny i data ostatniej zmiany ceny.
- **Zakupy:** zsumowana lista według działów sklepu, wspólne odhaczanie na dzień, tydzień i miesiąc, „mam w domu” na całość albo na część (planer liczy, ile dokupić, i odejmuje resztę ze stanu lodówki i zamrażarki), rzeczy spoza planu.

Aplikacja pokazuje dwie kwoty: koszt posiłków (zużyte składniki) i koszt zakupów (pełne opakowania).

## Uruchomienie na komputerze

Pobierz projekt (Code → Download ZIP), rozpakuj go i otwórz `app/index.html` w przeglądarce. Dane zapisują się tylko w tej przeglądarce, więc co jakiś czas użyj przycisku „Kopia danych”.

Aplikacja działa też w internecie: https://smaczny-plan.github.io/planer-posilkow/app/. Dane zapisują się tam osobno w każdej przeglądarce, więc telefon i komputer mają osobne plany. Przenieść je można przez „Kopię danych”.

## Dla programistów

Czysty HTML, CSS i JavaScript, bez instalowania bibliotek. Testy (Node.js):

```
node --test --test-force-exit test/core.test.js test/store.test.js
```

Podgląd: `node test/serve.js`, potem http://localhost:4173.

Ceny w przykładowych danych są wymyślone.
