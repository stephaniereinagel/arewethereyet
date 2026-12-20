# Are We There Yet?

Our Christmas road trip app for the kids' tablets, for the drive from Gravette, AR to Mesa, AZ. Live at https://arewethereyet-christmas.netlify.app

Built for preschoolers who can't read yet: big pictures everywhere, and the app says out loud whatever a kid taps.

## What's in it

- **Snack Shack**: photos of the snacks we packed. Tap one to make a ticket for Mom and Dad, or tap 📨 Send to put it on the grown-up's phone. The "I need…" row (potty, tummy hurts, cold, hug, help) is always there, even when snacks are closed.
- **North Pole Theater**: each movie has its own picture scene, and the name is read aloud when tapped.
- **Games**: Road Trip Bingo, a Scavenger Hunt for things on our actual route, Guess What? (a 20 Questions game for little kids), I Spy colors, Memory match, Animal Sounds with a quiz, Counting, a Drawing pad, and three logic puzzles for the bigger kids: What Comes Next? (picture and number patterns), Odd One Out, and Picture Sudoku (4×4, easy to hard). The puzzles level up after a few right answers.
- **Brain puzzles** (levels and a 💡 Help button that shows the next good move): Slide Puzzle (3×3 up to the 4×4 15-puzzle), Klotski (slide the big reindeer out the door, 10 levels plus the classic), Sokoban (push presents onto stars, 10 levels, with Undo), Tower of Hanoi (2–6 rings), Peg Solitaire (from 2 pegs up to the full board), Lights Out (turn off the Christmas lights, 3×3 to 5×5), Ball Sort with a Water Sort mode (7 levels, every deal checked to be solvable), and Mastermind (crack Santa's picture code; Easy marks each spot like Wordle). Finished levels get a ⭐.
- **Play together**: Tic-Tac-Toe (the buddies' animals are the marks), Sea Battle (a 5×5 battleship game with three hidden boats each, one tablet per player), and Reindeer Race (2–4 players roll the dice to the Christmas tree, with candy-cane jumps and snowdrift slides). Kids join by tapping their animal; two players can share one tablet for Tic-Tac-Toe and the race. Each tablet hears "Your turn!" and everyone sees who won.
- **Countdowns**: on the Map tab, the next planned stop (🍔 food, ⛽ gas, 🚽 potty, 🛝 play), tonight's hotel 🛏️, and the end of the trip, each in hours and a row of 🎬 movies that shrinks as we drive. "Are we there yet?" reads all three out loud.
- **Going home**: flip the trip to Mesa → Gravette in the grown-up menu; the van, countdowns, map and fun facts all turn around (including the clock jumping ahead an hour in Texas).
- **Map**: the route with landmarks, a family van that moves as we go, and a big "Are we there yet?" button that answers in movies-to-go.
- **Buddies**: each tablet picks an animal buddy, so orders and stars know who's who. The grown-up's phone picks 🧑 Grown-up.

## Grown-up controls

Press and hold the ⚙️ / "Grown-ups: hold" button (a single tap on the grown-up's phone) to:

- see and clear snack, movie and potty requests
- give or take stars per buddy (the kid's tablet celebrates)
- turn on **Quiet time** (every kid tablet shows a calm night screen and goes silent) or close the Snack Shack
- pick the direction (To Mesa / Going home) and mark planned stops in the Trip plan
- move the van: on the phone set to 🧑 Grown-up, the app checks the phone's location each time it's opened (and every 5 minutes while open), matches it to the route, and updates the van and time left on every tablet. You can also tap a stop to move it by hand.
- keep count of each snack under **How many do we have?** (marking an order ✓ Done uses one up; at 0 the kids' tile says "All gone")
- hide snacks or movies that ran out, or add new ones
- turn talking and sounds on or off for that tablet
- turn on **🔔 alerts** on the grown-up's phone: a notification for every snack, movie or potty request, even with the app closed. On iPhone this needs the Home Screen app (Share → Add to Home Screen, iOS 16.4+).

## How it works

- `public/index.html` is the whole app.
- `netlify/functions/trip.mjs` keeps the shared state (where the van is, menus, requests, stars, switches) in Netlify Blobs. Every device checks in every 10 seconds.
- `netlify/functions/game.mjs` runs the multiplayer games: one room per game, moves checked on the server, Sea Battle boats kept hidden from the other tablet. Tablets check it every 1.5 seconds while a game is open.
- Phone alerts use web push. The server makes its own signing key the first time and keeps it, with the phones' subscriptions, in a private Blobs store (`road-trip-secrets`) that is never sent to the tablets.
- `public/sw.js` saves a copy of the app and the snack photos so it still opens when the hotspot drops.
- Game progress (bingo card, scavenger hunt stars) stays on each tablet.

Deploys on Netlify with no build step: publish directory `public`, functions in `netlify/functions`.
