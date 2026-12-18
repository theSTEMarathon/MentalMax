# Mental Max

Eight short brain games with player profiles, scores, Wrapped (a year in review), a game maker, sign in with verified email, multiplayer rooms, a timer and live chat.

The games, scores, Wrapped, making games and solo timer work without any setup: open `index.html`. Sign in, Multiplayer, Live chat and sharing made games need a free Firebase project.

## Set up Firebase

1. **Create a project.** Go to https://console.firebase.google.com and choose to create a project. The free Spark plan is enough and needs no payment card. You can leave Google Analytics off.
2. **Create the database.** Open Databases & Storage > Realtime Database > Create database. Pick the location closest to your players (Singapore for Sri Lanka) and start in **locked mode**. Use Realtime Database, not Firestore.
3. **Turn on sign-in.** Open Security > Authentication > Sign-in method. Enable **Email/Password**, then enable **Google** and choose a support email.
4. **Get your config.** Open Project settings (gear icon) > General > Your apps. Add a **Web** app (`</>`), give it a name, and copy the `const firebaseConfig = { ... };` block.
5. **Paste it into `firebase-config.js`**, replacing the empty block. Check that it has a `databaseURL` line. If it doesn't, the database in step 2 was not created yet: create it, then copy the config again.
6. **Publish the rules.** Do this again whenever `database.rules.json` changes. Open Realtime Database > Rules, delete what is there, paste all of `database.rules.json`, and choose Publish.
7. **Allow your web address.** Open Authentication > Settings > Authorized domains. Add the domain you will host on, such as `yourname.github.io`, and `localhost` for testing. Type the domain only, without `https://` or a path.
8. **Optional: the verification email.** Open Authentication > Templates > Email address verification to change the sender name and wording. The free plan sends up to 1,000 of these a day.
9. **Make yourself an admin.** Sign in to the app once, then open Authentication > Users in Firebase and copy your User UID. In Realtime Database > Data, add a child `admins` to the root, then under it a child named your UID with the value `true` (a boolean, not text). Reload the app and an **Admin** tab appears. Do the same for anyone else who should see the dashboard.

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
- `admin.js`: the admin dashboard (players, rooms, shared games)
- `maker.js`: the game maker, My games and shared games
- `firebase-config.js`: your Firebase config
- `database.rules.json`: security rules
- `firebase.json`: settings for `firebase deploy`
- `assets/`: logo and fonts

To add a game, write a `play` function and add an entry to `GAMES` near the end of `app.js`, plus a background in `SCENES` and story colours in `STORY` (`wrapped.js`). A new skill also needs a title in `TYPES` (`wrapped.js`). Use `rnd`, `pick` and `shuffle` for anything random, so everyone in a room gets the same questions.

## Good to know

- Multiplayer, chat and sharing need a verified email. Email sign-ups get a link to click; Google accounts are verified already. The database rules check this too.
- Games that players make are saved in their browser. Sharing one copies it to `games/CODE` in the database. Anyone with the link can play it without signing in, and only its maker can change or delete it. To take one down yourself, delete its code under `games` in the console.
- The admin dashboard counts only players who sign in. Each signed-in player saves a small summary to `users/UID` (name, when they joined and were last seen, games played, points). It holds no email address. Admins can close any room and take down any shared game, but cannot edit them.
- Made games keep their own best score. They do not add to points or Wrapped.
- Player profiles and best scores stay in the browser (`localStorage`, key `mentalmax.v1`). They are not copied to Firebase.
- The last player to leave a room deletes it, chat included. If everyone closes the page without leaving, the room stays in the database. Delete old ones under `rooms` in the console.
- Parallax settings (which shapes, where, how fast) are in `FLOATS` in `app.js`. Games never use it, and the Motion switch turns it off.
- Wrapped uses the last 1,500 games saved in the browser. **Save picture** shows when the app runs from its own web address.
- The free plan allows 100 connections to the database at once.
- Scores are counted in each player's browser, so a determined player could fake their own score. Nobody can change another player's.
