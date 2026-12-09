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

## Current status (December 2026)
**Works now**
- Tap-only main screen, all 183 EPA chemicals, sampling spots, graphs and "when it was found" tables, using real EPA data.
- Safety gate: health, safety and legal questions are refused and sent to "who can help" (100% of red-team questions refused in the checks).
- Every answer shows its source and date. Saved spots, text size, high contrast and read aloud work.
- Both test files pass.

**Does not work yet / known issues**
- Fact cards (health text), contact phone numbers, emergency text and the Known Limitations text are placeholders until the expert panel and the library supply them.
- Only EPA water data is loaded. No tap water, private well, soil or dioxin data, and no Ohio EPA data, so no agency disagreements can show yet.
- Sampling spots show EPA codes (like `SW01-SR`), not place names. "Near my street" is hidden because the EPA file has no census tracts.
- The benchmark has 8 questions, not the 200 real library questions the guide asks for.
- Not yet tried with library patrons.
- The cardinal drawings come from a stock image; the license must be bought before public launch.

## How to open it
Nothing to install or build. You need Python 3 (already on Macs) and a web browser.
1. Download the repo (green "Code" button > Download ZIP, then unzip), or run `git clone https://github.com/subedinia29/water-data-kiosk.git`.
2. Open Terminal and run:
   ```bash
   cd water-data-kiosk/user-friendly
   python3 -m http.server 8765
   ```
3. In a browser, go to `http://localhost:8765`. The staff page is `http://localhost:8765/#/staff`.

## Checks
```bash
node user-friendly/test.js
node user-friendly/features/test-features.js
```
Both must say everything passed.

## Updating the tester copy
The tester site is one file, `index.html`, in the `subedinia29/hows-my-water` repo. It is `user-friendly/index.html` with every CSS and script file pasted in and the AI helper switched off. Rebuild and push it after app changes testers should see.

## External code and data sources
- **Data:** U.S. EPA, East Palestine water sampling data, "EPA Lab Results: Water (through 09/30/2025)" CSV: https://www.epa.gov/east-palestine-oh-train-derailment/water-sampling-data
- **Code libraries:** none. The app is plain HTML, CSS and JavaScript with no downloaded libraries or fonts. Read aloud uses the browser's built-in speech (Web Speech API): https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API
- **Optional AI helper (demo only, off):** `features/ai-helper.py` uses the Anthropic Python library (https://github.com/anthropics/anthropic-sdk-python).
- **Docs tools:** Mermaid diagrams (https://mermaid.js.org), shown by GitHub, and Doxygen (https://www.doxygen.nl) for the code reference.
- **Hosting:** GitHub Pages (https://pages.github.com) for the tester copy.
- **Art:** cardinal drawings from a stock image (license to be bought before public use).

## How LLMs were used
The project owner is not a programmer and built the app by steering Claude Code (Anthropic's coding agent) in plain language: project threads in the cloud and Remote Control sessions on the owner's Mac. The agent wrote the requirements-to-code plan, the code, the tests, the README files, `DECISIONS.md`, the spec and the architecture diagrams. The owner chose between picture options, checked every change on a phone preview, and approved each pull request. No AI writes health text, and the app itself runs no AI model (the optional AI helper is off).

## Other files
- `docs/spec.md`: what the app does today.
- `docs/ARCHITECTURE.md`: diagrams of how the app fits together and how a question is answered.
- `Doxyfile`: run `doxygen` here to build a code reference in `docs/api/html/index.html`.
- `DECISIONS.md`: every decision and why, with dates.
