# How the app is built

A plain-words map of the "How's My Water?" web app in `user-friendly/`. GitHub draws the diagrams below automatically.

## The files and how they connect

```mermaid
flowchart LR
  subgraph Data["data/ (test results)"]
    EPA["epa-water-sampling.js<br>real EPA results"]
    NAMES["location-names.js<br>names for sampling points"]
    WAIT["not-yet-available.js<br>sources not added yet"]
    FAKE["sample-made-up.js<br>demo data, OFF"]
  end
  CSV["raw EPA CSV"] -->|tools/import_epa_water.py| EPA
  Data --> DATAJS["data.js<br>wording, word list, topics,<br>limits, fact cards, contacts"]
  DATAJS --> CORE["core.js<br>safety gate, search,<br>answer templates"]
  CORE --> APP["app.js<br>screens, graphs, saved spots,<br>printing, staff page"]
  INTRO["intro/<br>opening page"] --> APP
  FEAT["features/<br>switches, extras"] --> APP
  APP --> PAGE["index.html + styles.css<br>+ theme.css (red look)<br>what people see"]
  APP <--> LS[("Browser storage<br>settings, saved spots<br>no names")]
  CORE --> TEST["test.js<br>automatic checks"]
  FEAT --> FTEST["features/test-features.js"]
```

Scripts load in this order: data files, `data.js`, `core.js`, `app.js`. Nothing is loaded from the internet.

## What happens when someone asks a question

```mermaid
flowchart TD
  Q["Button tapped<br>(chemical, topic or spot)"] --> G{"Safety gate:<br>health, safety, legal,<br>money or blame?"}
  G -->|yes| REF["'A person can help' card<br>who to call"]
  G -->|no| W{"'What does X mean?'<br>for a known word?"}
  W -->|yes| GL["Word definition<br>from the word list"]
  W -->|no| T2{"Asks what results mean?"}
  T2 -->|yes| RS["Printable sheet<br>for a librarian"]
  T2 -->|no| F{"Names a chemical, place<br>or date we have?"}
  F -->|"What is chemical?"| FC["Fact card + federal limit<br>+ number of tests"]
  F -->|yes| ANS["One chemical: amounts graph<br>+ when found + limit<br>Several: tests over time chart"]
  F -->|"topic with no data"| ND["We don't have that"]
  F -->|no| NA["We couldn't find that"]
  REF & GL & RS & FC & ANS & ND & NA --> CITE["Every answer: source and date line"]
```

The safety gate always runs first. A question it stops never reaches the search. The app has no typing box now, so every button sends a ready-made question through this same path.

## Saved spots

```mermaid
flowchart LR
  H["Home screen"] --> BOX["Your saved spots<br>(empty: Find a spot to save)"]
  BOX --> LIST["Sampling spots list"]
  LIST --> SPOT["Spot page: tests,<br>what was found, source"]
  SPOT -->|"☆ Save"| STORE[("This browser only:<br>spot code + date seen")]
  STORE --> BOX
  BOX -->|"newer test than date seen"| NEW["New tests tag"]
```

On the shared library kiosk, set `saveSpots: false` so nothing is saved there.

## Staff controls

```mermaid
flowchart LR
  STAFF["Staff page #/staff"] --> KS["Kill switch"]
  STAFF --> EM["Emergency mode"]
  STAFF --> DESK["Desk staffed?"]
  STAFF --> PAUSE["Pause a kind of answer"]
  KS & DESK & SUN["No data refresh in 180 days"] --> OFF["Questions off:<br>list of reports only"]
  EM --> EMS["Emergency text and numbers only"]
```

## Code reference
Run `doxygen` from the project folder. It reads `Doxyfile` and writes a browsable code reference to `docs/api/html/index.html`. That folder is not uploaded to GitHub; make it again any time.
