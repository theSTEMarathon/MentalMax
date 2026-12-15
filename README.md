# Mental Max

Open `index.html` in a browser. There is nothing to install or build.

- `index.html`: page shell (header, navigation, delete dialog)
- `style.css`: all styling; colours are at the top in `:root`
- `app.js`: storage, backgrounds, screens and the four games
- `assets/`: logo and fonts

To add a game, write a `play` function and add an entry to `GAMES` near the end of `app.js`, plus a background in `SCENES`.

Players and scores are saved in `localStorage` under `mentalmax.v1`.
