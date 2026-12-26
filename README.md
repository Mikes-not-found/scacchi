# Allenatore di aperture

App web per imparare le aperture di scacchi, giocare contro bot o persone vere (via Lichess) e rivedere ogni partita. Funziona anche offline, tranne il gioco online.

Sono file statici: non serve compilare nulla. Su GitHub Pages: **Settings → Pages → Deploy from a branch → main, / (root)**.

- `index.html`: interfaccia, repertorio, partite online (Board API di Lichess, accesso OAuth con PKCE)
- `motore.js`: bot, revisione e spiegazioni
- `stockfish.js`, `stockfish.wasm`: motore (GPL 3.0)
- `sw.js`: uso offline. Se modifichi un file, cambia anche la versione `V`

Durante le partite online motore, libro e repertorio sono disattivati, come richiede il [fair play di Lichess](https://lichess.org/page/fair-play).

Licenze dei componenti in `licenze.html`.
