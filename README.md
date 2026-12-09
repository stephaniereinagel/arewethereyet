# Are We There Yet?

Our Christmas road trip app.

A kid-friendly road trip app for the tablets: a snack menu, a movie menu and a map of the drive from Gravette, AR to Mesa, AZ.

- `public/index.html` is the whole app.
- `netlify/functions/trip.mjs` keeps the shared state (where the car is, which snacks and movies are hidden or added) in Netlify Blobs, so a change on one phone shows on every tablet within about 15 seconds.
- `public/sw.js` saves a copy of the app so it still opens when the hotspot drops.

Grown-ups: press and hold the "Grown-ups: hold" button to move the car and edit the menus.

Deploys on Netlify with no build step: publish directory `public`, functions in `netlify/functions`.
