# Mental Max

Eight short brain games with player profiles, scores, Wrapped (a year in review), sign in, multiplayer rooms, a timer and live chat.

The games, scores, Wrapped and solo timer work without any setup: open `index.html`. Sign in, Multiplayer and Live chat need a free Firebase project.

## Set up Firebase

1. **Create a project.** Go to https://console.firebase.google.com and choose to create a project. The free Spark plan is enough and needs no payment card. You can leave Google Analytics off.
2. **Create the database.** Open Databases & Storage > Realtime Database > Create database. Pick the location closest to your players (Singapore for Sri Lanka) and start in **locked mode**. Use Realtime Database, not Firestore.
3. **Turn on sign-in.** Open Security > Authentication > Sign-in method. Enable **Email/Password**, then enable **Google** and choose a support email.
4. **Get your config.** Open Project settings (gear icon) > General > Your apps. Add a **Web** app (`</>`), give it a name, and copy the `const firebaseConfig = { ... };` block.
5. **Paste it into `firebase-config.js`**, replacing the empty block. Check that it has a `databaseURL` line. If it doesn't, the database in step 2 was not created yet: create it, then copy the config again.
6. **Publish the rules.** Open Realtime Database > Rules, delete what is there, paste all of `database.rules.json`, and choose Publish.
7. **Allow your web address.** Open Authentication > Settings > Authorized domains. Add the domain you will host on, such as `yourname.github.io`, and `localhost` for testing. Type the domain only, without `https://` or a path.

## Run it

Google sign-in needs a web address, so it does not work by double-clicking the file.

- **On your computer:** run `npx serve` in this folder and open the localhost address it prints.
- **GitHub Pages:** push this folder to a repository and turn on Pages.
- **Firebase Hosting:** run `npm i -g firebase-tools`, `firebase login`, `firebase use --add`, then `firebase deploy`. This publishes the site and the rules together.

The values in `firebase-config.js` are not secret and can be in a public repository. The security rules protect the data.

## Files

- `index.html`: page shell, the four feature buttons and their panels
- `style.css`: all styling; colours are at the top in `:root`
- `app.js`: player profiles, backgrounds, screens and the eight games
- `wrapped.js`: the Wrapped story and the picture to share
- `features.js`: sign in, multiplayer, timer and chat
- `firebase-config.js`: your Firebase config
- `database.rules.json`: security rules
- `firebase.json`: settings for `firebase deploy`
- `assets/`: logo and fonts

To add a game, write a `play` function and add an entry to `GAMES` near the end of `app.js`, plus a background in `SCENES` and story colours in `STORY` (`wrapped.js`). A new skill also needs a title in `TYPES` (`wrapped.js`). Use `rnd`, `pick` and `shuffle` for anything random, so everyone in a room gets the same questions.

## Good to know

- Player profiles and best scores stay in the browser (`localStorage`, key `mentalmax.v1`). They are not copied to Firebase.
- The last player to leave a room deletes it, chat included. If everyone closes the page without leaving, the room stays in the database. Delete old ones under `rooms` in the console.
- Wrapped uses the last 1,500 games saved in the browser. **Save picture** shows when the app runs from its own web address.
- The free plan allows 100 connections to the database at once.
- Scores are counted in each player's browser, so a determined player could fake their own score. Nobody can change another player's.
