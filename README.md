# How's My Water? (Water Test Results web app)

A web app for the IEEE Tech4Good project (26-T4G-227) with the East Palestine Memorial Public Library. It helps residents find and read official environmental test results.

**The app is in `user-friendly/`.** Start with `user-friendly/README.md`.

Try it online (tester copy): https://subedinia29.github.io/hows-my-water/

## What it does
- Shows real U.S. EPA water test results from East Palestine (Feb 2023 to Aug 2025). Only what is in the EPA file is shown.
- Tap-only: tap one of the 4 main chemicals, "More chemicals" for all 183, or a sampling spot. No typing.
- Each chemical has a graph of amounts over time and a short table of when it was found.
- People can save a creek or well. Saved spots show first on the home screen, with a "New tests" tag when new data arrives. Saved only on that device.
- Health, safety and legal questions go to a "who can help" card. Every answer shows its source and date.

## How to open it
1. Open Terminal and run:
   ```bash
   cd ~/Desktop/water-data-app/user-friendly
   python3 -m http.server 8765
   ```
2. In a browser, go to `http://localhost:8765`. The staff page is `http://localhost:8765/#/staff`.

## Checks
```bash
node user-friendly/test.js
node user-friendly/features/test-features.js
```
Both must say everything passed.

## Updating the tester copy
The tester site is one file, `index.html`, in the `subedinia29/hows-my-water` repo. It is `user-friendly/index.html` with every CSS and script file pasted in and the AI helper switched off. Rebuild and push it after app changes testers should see.

## Other files
- `docs/spec.md`: what the app does today.
- `docs/ARCHITECTURE.md`: diagrams of how the app fits together and how a question is answered.
- `Doxyfile`: run `doxygen` here to build a code reference in `docs/api/html/index.html`.
- `DECISIONS.md`: every decision and why, with dates.
