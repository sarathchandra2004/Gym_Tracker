# Gym Tracker

A simple, mobile-friendly workout tracker. Log everyday workouts with sets and reps,
pick from 32 well-known exercises (with reference photos), and get an estimated
calorie burn for each session.

## Features

- **Exercise picker** — 32 common exercises across Chest, Back, Legs, Shoulders,
  Arms, Core, Cardio, and Full Body, each with a reference photo, sourced from the
  public-domain [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (CC0).
- **Daily log** — record sets, reps, and optional weight per exercise, browsable by date.
- **Calorie estimate** — uses the MET (Metabolic Equivalent of Task) formula with
  standard values from the *Compendium of Physical Activities* (Ainsworth et al., 2011),
  combined with your bodyweight and estimated workout duration:
  `calories = MET × 3.5 × bodyweight(kg) / 200 × minutes`.
  This is a well-established estimation method, not an exact measurement —
  actual burn varies with effort, fitness level, and rest time.
- **Data storage** — everything is saved in your browser's local storage. No account,
  no server, works offline once loaded. Data stays on whichever device you use it on.

## Running it

No build step — it's plain HTML/CSS/JS. Open `index.html` directly, or serve the folder:

```
python3 -m http.server 8000
```

then visit `http://localhost:8000`.

## Hosting it for free on your phone (GitHub Pages)

1. Push this repo to GitHub (see below).
2. On GitHub, go to the repo → **Settings** → **Pages**.
3. Under "Build and deployment", set **Source** to `Deploy from a branch`, branch
   `main`, folder `/ (root)`. Save.
4. After a minute, GitHub shows your live URL, something like:
   `https://<username>.github.io/Gym_Tracker/`
5. Open that URL on your phone's browser. Optionally use the browser menu →
   "Add to Home Screen" to get an app-like icon (this uses `manifest.json`).

## Pushing to GitHub

```
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<username>/Gym_Tracker.git
git push -u origin main
```

When prompted for a password, use a **Personal Access Token** (GitHub no longer
accepts account passwords for git operations) — `public_repo` scope is enough for
a public repo. Settings → Developer settings → Personal access tokens.

## Data notes

- First launch asks for your bodyweight (used only for the calorie formula, stored locally).
- Exercise images and muscle-group data: CC0, from free-exercise-db.
- MET values are category-level estimates from the Compendium of Physical Activities,
  not exercise-specific lab measurements — treat calorie numbers as a reasonable
  estimate, not a precise count.
