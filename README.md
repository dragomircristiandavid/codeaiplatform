# Platformă AI pentru automatizarea codului

Platformă web pentru programatori, care automatizează sarcini repetitive în cod cu ajutorul inteligenței artificiale:

- **Generare cod** — descrii ce vrei, primești cod complet
- **Teste** — teste automate pentru codul tău, cu framework la alegere
- **Documentație** — README, comentarii în cod, documentație API sau ghid de utilizare
- **Refactorizare** — cod mai lizibil, mai rapid sau mai curat, cu același comportament

Include 13 limbaje de programare, mod **Rapid** (implicit, răspuns scurt) și mod **Complet** (explicații detaliate), exemple de pornire, copiere și descărcare a rezultatului, continuare cu altă sarcină din rezultat și un istoric cu căutare, filtre și favorite (salvat în browserul tău).

Proiectul e scris în Node.js **fără dependențe externe** — nu trebuie să instalezi nimic cu `npm install`.

## Ce îți trebuie

1. **Node.js 18 sau mai nou** — descarcă-l de pe [nodejs.org](https://nodejs.org) (versiunea LTS) și instalează-l. Verifici cu:
   ```bash
   node --version
   ```
2. **O cheie API** de la un furnizor compatibil OpenAI (de exemplu OpenAI). Cheia se obține din contul tău de la furnizor.

> ⚠️ **Atenție la costuri:** apelurile AI se plătesc la furnizor, în funcție de modelul folosit și de lungimea textelor trimise/primite. Modul Rapid consumă mai puțin. Verifică prețurile și soldul în contul furnizorului.

> 🔐 **Cheia API e secretă.** Nu o trimite nimănui, nu o pune în codul frontend și nu o urca pe GitHub. În acest proiect cheia stă doar în fișierul `.env` de pe calculatorul tău și e folosită doar de server.

## Instalare și pornire

1. Dezarhivează proiectul într-un folder (dacă l-ai primit ca `.zip`).
2. În folderul proiectului, copiază fișierul de exemplu ca `.env`:
   - Windows (PowerShell): `Copy-Item .env.example .env`
   - macOS / Linux: `cp .env.example .env`
3. Deschide `.env` cu un editor de text și completează cheia ta:
   ```
   OPENAI_API_KEY=cheia-ta-aici
   ```
4. Pornește serverul (nu e nevoie de `npm install`):
   ```bash
   npm start
   ```
5. Deschide în browser: **http://localhost:3000**

Dacă vezi mesajul „Cheie API lipsă”, înseamnă că `.env` nu e completat sau serverul nu a fost repornit după completare. Oprește serverul cu `Ctrl+C` și pornește-l din nou cu `npm start`.

## Configurare (variabile de mediu, în `.env`)

| Variabilă | Obligatorie | Implicit | Descriere |
|---|---|---|---|
| `OPENAI_API_KEY` | Da | — | Cheia API de la furnizor. Rămâne doar pe server. |
| `OPENAI_BASE_URL` | Nu | `https://api.openai.com/v1` | Adresa API-ului compatibil OpenAI. Schimb-o dacă folosești alt furnizor. |
| `OPENAI_MODEL` | Nu | `gpt-4o-mini` | Modelul AI folosit. |
| `PORT` | Nu | `3000` | Portul pe care rulează serverul local. |

### Alt furnizor sau alt model

Orice furnizor cu API compatibil OpenAI Chat Completions merge: schimbi în `.env` valorile `OPENAI_BASE_URL`, `OPENAI_MODEL` și `OPENAI_API_KEY` cu cele de la furnizorul ales, apoi repornești serverul. De exemplu, pentru un model mai puternic de la același furnizor, schimbi doar `OPENAI_MODEL`.

## Cum se folosește

1. Alege sarcina: **Generare cod**, **Teste**, **Documentație** sau **Refactorizare**.
2. Alege limbajul și opțiunea specifică sarcinii (framework de testare, format de documentație, obiectiv de refactorizare).
3. Scrie descrierea sau lipește codul. Opțional, adaugă context (ex.: „proiect Node.js, fără librării externe”). Poți porni și de la un exemplu.
4. Alege modul: **Rapid** pentru răspuns scurt și ieftin, **Complet** pentru explicații detaliate și observații.
5. Apasă **Rulează cu AI** (sau `Ctrl+Enter`). În timpul generării vezi un cronometru.
6. Din rezultat poți **copia** codul, îl poți **descărca** ca fișier cu extensia limbajului sau poți **continua** direct cu altă sarcină (de exemplu, generezi codul, apoi îi ceri teste).

Aceeași cerere repetată întoarce instant rezultatul din istoric, fără un nou apel AI (deci fără cost). Dacă vrei o variantă proaspătă, apasă „Generează din nou cu AI”.

Istoricul se salvează în browser (localStorage), cu căutare, filtru pe tip de sarcină, favorite și ștergere. Nu pleacă nicăieri de pe calculatorul tău.

## Structura proiectului

```
platforma-ai-cod-proiect/
├── server.js          # Server Node.js (fără dependențe): frontend + POST /api/run
├── package.json       # npm start
├── .env.example       # Model de configurare (copiază-l ca .env)
├── .gitignore         # Exclude .env din Git
├── README.md
└── public/
    ├── index.html     # Interfața (în română)
    ├── styles.css
    └── app.js         # Logica frontend + istoric în localStorage
```

## Cum funcționează

- Browserul trimite cererea la serverul tău local (`POST /api/run`).
- Serverul validează cererea, adaugă cheia API și apelează furnizorul AI (endpoint compatibil OpenAI `/chat/completions`), cu timeout de 60 de secunde.
- AI-ului i se cere un răspuns JSON structurat (`title`, `code`, `explanation`, `notes`), pe care serverul îl parsează și îl întoarce browserului.
- Cheia API nu ajunge niciodată în browser.

## Probleme frecvente

- **„Lipsește cheia API”** — completează `OPENAI_API_KEY` în `.env` și repornește serverul.
- **„Cheia API pare invalidă” (401)** — verifică dacă ai copiat cheia complet, fără spații.
- **Eroare 429** — limită de cereri sau credit epuizat la furnizor; verifică soldul contului.
- **Portul 3000 e ocupat** — schimbă `PORT` în `.env` (ex.: `PORT=3001`) și deschide `http://localhost:3001`.
- **Răspuns lent** — folosește modul Rapid și trimite cod mai scurt (doar funcția relevantă, nu tot fișierul).
