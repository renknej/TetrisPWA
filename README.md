# Bauhaus Tetris

Tetris als installierbare PWA (Progressive Web App) im Stil des Bauhaus der 1920er Jahre – optimiert für iPhone und Android, spielbar auf Wunsch auch am Desktop.

**Live:** https://renknej.github.io/TetrisPWA/

## Features

- Vollständige Tetris-Guideline-Mechanik: SRS-Rotation mit Wall Kicks, 7-Bag-Randomizer, Hold, Ghost-Teil, Next-Vorschau (5), Lock Delay mit Move-Resets, Soft/Hard Drop, Combo, Back-to-Back und T-Spin-Erkennung
- Level-System mit Guideline-Gravitation und -Punktewertung, Highscore lokal gespeichert
- Reine Touch-Bedienung auf dem Spielfeld (keine On-Screen-Buttons), Spielfeld füllt die gesamte untere Displayfläche; Doppel-Tap- und Pinch-Zoom sind deaktiviert
- Tastatursteuerung für Desktop
- Installierbar als PWA, offline spielbar (Service Worker via Workbox), Icons und Manifest inklusive
- Klang über WebAudio-Synth (abschaltbar), dezente Haptik auf Android
- Bauhaus-Designsystem: Papier & Tinte, Primärfarben Rot/Gelb/Blau, Jost (Futura-nah), klare Linien und Formen
- Spielsteine als menschliche Figuren: Sprites direkt aus der Referenz-Bildtafel extrahiert (I, O, T, Z, L exakt; S und J als Spiegelung der passenden Z/L-Figur, da die Vorlage nur je eine Spiegelform als 4-Zeller enthält), freigestellt und aufs Zellenraster ausgerichtet

## Steuerung

### Touch (iPhone / Android)

| Geste auf dem Spielfeld | Aktion |
| --- | --- |
| 1× tippen | Im Uhrzeigersinn drehen |
| Lange tippen (gedrückt halten, ohne zu ziehen) | Hard Drop (sofort fallen lassen) |
| Horizontal ziehen | Verschieben (schrittweise pro Zelle) |
| Nach unten ziehen | Soft Drop (schrittweise) |
| Schneller Flick nach unten | Hard Drop |
| Nach oben wischen | Hold |

Es werden keine Tasten unter dem Spielfeld eingeblendet – die gesamte untere Displayfläche gehört dem Spielfeld. Gesten lassen sich in der Pause deaktivieren.

### Tastatur

| Taste | Aktion |
| --- | --- |
| ← / → | Bewegen |
| ↑ / X | Im Uhrzeigersinn drehen |
| Z / Strg | Gegen den Uhrzeigersinn drehen |
| ↓ | Soft Drop |
| Leertaste | Hard Drop |
| C / Shift | Hold |
| P / Esc | Pause |
| Enter | Start / Neustart / Weiter |

## Entwicklung

Voraussetzungen: Node.js ≥ 20 und npm.

```bash
npm install        # Abhängigkeiten installieren
npm run dev        # Dev-Server mit HMR (auch im Netzwerk erreichbar)
npm test           # Engine-Unit-Tests (Vitest)
npm run build      # Typprüfung + Produktions-Build inkl. Service Worker
npm run preview    # Produktions-Build lokal testen
npm run icons      # PWA-Icons aus dem SVG-Design neu erzeugen
```

## Architektur

```
src/
  game/            Reine Spiellogik ohne DOM – vollständig testbar
    pieces.ts        Tetromino-Formen und SRS-Kick-Tabellen
    bag.ts           Seedbarer PRNG und 7-Bag-Randomizer
    board.ts         Spielfeld, Kollisionen, Reihen löschen
    scoring.ts       Gravitation, Level, Punkte, T-Spin/B2B/Combo
    engine.ts        Zustandsmaschine (start, update, rotate, hardDrop, hold, pause)
  render/
    theme.ts         Bauhaus-Palette und Kachelfarben
    pieceArt.ts      Laden der Stein-Sprites (src/assets/pieces/*.webp)
    renderer.ts      Canvas-Rendering: Kacheln + Figuren, Ghost, Clear-Animation, Hold/Next
  input/
    keyboard.ts      Tastatur (Desktop)
    touch.ts         Gesten auf dem Spielfeld (Tippen, langes Tippen, Ziehen)
  audio.ts           WebAudio-Synth
  storage.ts         Einstellungen und Highscore (localStorage)
  main.ts            Verdrahtung, UI-Overlays, Game-Loop
  style.css          Responsive Layouts (Hochformat, Querformat, Desktop)
tests/
  engine.test.ts     Unit-Tests für Bag, Rotation, Lock Delay, Clears, Scoring, Hold, Game Over
```

Die Engine läuft mit festem Zeitschritt-Akkumulator unabhängig von der Bildrate; `visibilitychange` pausiert automatisch.

## Deployment (GitHub Pages)

Der Workflow `.github/workflows/deploy.yml` testet, baut und veröffentlicht die App bei jedem Push auf `main` über GitHub Actions Pages. Der Vite-Build nutzt `base: './'`, daher funktioniert die App unter jedem Unterpfad (Projektseite).

Einmalig in den Repository-Einstellungen nötig: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Browser-Unterstützung

- iOS Safari 15.4+ (PWA-Installation über „Zum Home-Bildschirm“)
- Android Chrome (Installations-Prompt über das Browsermenü)
- Desktop: Chrome, Edge, Firefox, Safari

## Design & Lizenzen

- Schrift: [Jost](https://fonts.google.com/specimen/Jost) von Owen Earl – SIL Open Font License 1.1, lokal eingebunden unter `src/assets/fonts/`.
- Gestaltung: inspiriert von der Bauhaus-Bewegung (1919–1933) – Form folgt Funktion, Primärfarben, konstruktive Geometrie.
- Spielstein-Figuren: aus der Referenz-Bildtafel extrahierte WebP-Sprites unter `src/assets/pieces/`; sie rotieren mit dem Stein und werden bei gesetzten Steinen über die verbliebenen Kacheln geclippt.
