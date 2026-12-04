# Kira Bar & Restaurant – website

Playful three.js website for Kira Bar & Restaurant, Bophut, Koh Samui.
You walk in from the street, break on the pool table, and each ball leads to a part of the bar:
Pim & pool, cocktails, food, sport, conversations, birthdays, quiz & karaoke, find us.

## Run it

```
npm install
npm run dev
```

`npm run build` type-checks and builds to `dist/`. Pushing to `main` publishes to GitHub Pages.

## Where things are

- `src/content.ts` – all text, facts and the drinks menu (edit prices and wording here)
- `src/panels.ts` – the content of each section
- `src/street.ts`, `src/room.ts`, `src/table.ts`, `src/pim.ts`, `src/mural.ts` – the 3D world
- `src/main.ts` – camera, pool game and navigation
- `src/plain.ts` – the simple one-page version (`?plain`, or when 3D is unavailable)
- `public/img` – photos

Useful while testing: `?time=20` pretends it is 20:00 on Samui (day/night and the open sign).

The Pim figure is a generic placeholder, not a likeness.
