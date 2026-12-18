# KomiPad — Instalace přes LiveContainer na iPad Pro 11" M2

KomiPad je připraven tak, aby běžel **100% lokálně v LiveContaineru** bez jakýchkoliv chráněných Apple oprávnění (žádné Push notifikace, žádné App Extensions ani Keychain Sharing) a bez potřeby vlastnit Mac nebo placený Apple Developer účet.

---

## 1. Sestavení `KomiPad-unsigned.ipa` zdarma přes GitHub Actions

1. Nahraj tento projekt do svého repozitáře na GitHubu (`main` větev).
2. Na GitHubu otevři záložku **Actions** → vyber workflow **Build Unsigned IPA (LiveContainer)** → klikni na **Run workflow** (nebo se spustí automaticky po pushi na `main`).
3. Po dokončení (~8–12 minut) v sekci **Artifacts** stáhni archiv **`KomiPad-unsigned-ipa`** a rozbal z něj soubor **`KomiPad-unsigned.ipa`**.

---

## 2. Import do LiveContaineru na iPadu

1. Stáhni `KomiPad-unsigned.ipa` přímo v Safari na iPadu (nebo jej přenes přes iCloud Drive / USB-C flashku do aplikace **Soubory**).
2. Otevři **LiveContainer** na iPadu Pro M2.
3. Klepni vpravo nahoře na **`+`** → vyber **`KomiPad-unsigned.ipa`**.
4. Po importu klepni na ikonu **KomiPad** a spusť aplikaci.
   - KomiPad používá engine **Hermes**, takže běží jak s **JIT-less podpisem LiveContaineru**, tak se zapnutým JIT.

---

## 3. Jak do KomiPadu dostat vlastní Marvel komiksy offline

### Možnost A: Přímý import souborů (`.cbz`, `.cbr`, `.pdf`)
1. Ulož si své Marvel komiksy (např. `Amazing Spider-Man #001 (2022).cbz`, `.cbr` nebo `.pdf`) do aplikace **Soubory** na iPadu (lokálně, na iCloud Drive nebo na připojený USB-C SSD).
2. V KomiPadu na kartě **Knihovna** klepni na **Importovat CBZ / CBR / PDF** a vyber jeden nebo více souborů najednou.
3. KomiPad automaticky:
   - Rozbalí `.cbz` (ZIPFoundation), `.cbr` (UnrarKit) nebo vyrenderuje `.pdf` ve vysokém Retina rozlišení (Apple PDFKit).
   - Načte metadata z **`ComicInfo.xml`** (a názvů souborů) a seskupí čísla do přehledných sérií s obálkami.
   - Uloží vše lokálně — od té chvíle můžeš číst kdykoliv v režimu Letadlo!

### Možnost B: Domácí knihovna přes OPDS (Komga / Kavita na Windows PC)
1. Spusť si doma na Windows PC zdarma server **Komga** nebo **Kavita** nasměrovaný na složku s tvými Marvel sériemi.
2. V KomiPadu otevři **Procházet → OPDS / Komga / Kavita → Přidat server** a zadej adresu svého OPDS katalogu (např. `http://192.168.x.x:25600/opds/v1.2/catalog`).
3. Vyber celou sérii a klepni na **Stáhnout celou sérii offline** — KomiPad ji stáhne do iPadu pro čtení na cestách.

### Možnost C: Vestavěné legální katalogy (EN + CS)
- **Internet Archive (Západní)**: volně dostupné klasické západní komiksy (`.cbz` / `.pdf`).
- **MangaDex (EN / CS)**: vyhledávání s filtrem **EN**, **CS** nebo **EN + CS** a okamžité offline stahování kapitol.

---

## 4. Tipy pro interaktivní čtení na iPad Pro 11" M2

- **Na šířku (Landscape)**: automatická dvoustránka s inteligentní detekcí širokých Marvel centerfold „splash“ stránek.
- **Guided View (Panel po panelu)**: klepni na spodní liště na **Guided View** — aplikace analyzuje mezery mezi okénky a plynule ve 120 Hz přibližuje panel po panelu zleva doprava.
- **Lupa 2.5×**: v režimu jedné stránky podrž prst kdekoliv na stránce pro detailní čtení malého písma.
- **Apple Pencil**: klepni v horní liště čtečky na ikonu **tužky** pro psaní poznámek a zvýrazňování přímo nad stránkou komiksu (ukládá se lokálně ke každé stránce).
