// Screens for the user-friendly web app. Adapted from the first prototype (removed; see git history).
// Prototype state lives in this browser's localStorage; the real app would use local SQLite.
// Uses its own storage key, so it does not mix with the root prototype.
const KEY = "ehl-kiosk-friendly-state";
const defaults = {
  ack: false, killSwitch: false, emergency: false, staffed: true,
  lastSignedRefresh: DATA.corpusUpdated, refreshLog: [{ date: DATA.corpusUpdated, signedBy: "initial load", version: DATA.corpusVersion }],
  suspended: { tier1: false, tier2: false, factCards: false },
  sessionCount: 0, tractCounts: {}, log: [], reports: [], incidents: [], audits: [], flags: []
};
let S;
try { S = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { S = { ...defaults }; }
S.suspended = { ...defaults.suspended, ...(S.suspended || {}) };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

let sessionId = null;  // random, not tied to any person (FR-21)
let last = null;       // last result, for printing / reporting
let openTopic = null;  // which topic's questions are showing
let answerHTML = "";   // what the answer page (#/answer) shows
let onAnswer = false;  // the answer page is showing (works even where the address bar can't change)
let fromMain = false;  // answer page was opened from the question page, so Back can use the browser history
let shownHash = null;  // hash of the screen on show, so a hashchange we caused does not redraw it

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = iso => iso ? Core.fmtDate(iso) : "";
const app = $("#app");
const go = h => { location.hash = h; };

// Topics and tap-to-ask questions live in data.js (DATA.topics).
const TOPICS = DATA.topics;

// ---------- Display settings (per person; reset by "Done") ----------
const view = { size: "1", contrast: false };
function applyView() {
  const root = document.documentElement;
  root.dataset.size = view.size;
  if (view.contrast) root.dataset.contrast = "high"; else delete root.dataset.contrast;
  $$(".size-btn").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.size === view.size)));
  const c = $(".contrast-btn"); if (c) c.setAttribute("aria-pressed", String(view.contrast));
}

// ---------- Shared pieces on every screen (FR-10, FR-13, FR-14, FR-15, NFR-9) ----------
function footer() {
  const onStaff = location.hash === "#/staff";
  return `<footer class="site-footer">
    <div class="help-bar compact no-print">
      <button type="button" class="btn" data-action="print">Print</button>
      <button type="button" class="btn" data-action="report">Report a problem</button>
      <button type="button" class="btn" data-action="limits">Known limitations</button>
    </div>
    <p class="print-only"><strong>Print this and talk to a librarian.</strong> Notes:</p>
    <div class="print-only notes-lines"></div><div class="print-only notes-lines"></div><div class="print-only notes-lines"></div>
    <p class="disclaimer no-print">Not medical, legal, or engineering advice.</p>
    <p class="disclaimer print-only">${esc(DATA.disclaimer)}</p>
    ${DATA.isSample ? `<p class="sample-note">Test version: all data in this web app is made-up sample data.</p>` : DATA.dataNote ? `<p class="sample-note">${esc(DATA.dataNote)}</p>` : ""}
    <p class="no-print">${onStaff ? `<a href="#/" class="staff-link">Back to the patron screen</a>` : `<a href="#/staff" class="staff-link">Staff</a>`}</p>
  </footer>`;
}

function startSession() {
  sessionId = Math.random().toString(36).slice(2, 10);
  S.sessionCount++; save();
}
function endSession() {
  last = null; sessionId = null; openTopic = null; answerHTML = ""; fromMain = false; onAnswer = false;
  if (typeof Intro !== "undefined") Intro.reset();  // next person sees the opening page
  view.size = "1"; view.contrast = false; applyView();
  stopSpeaking();
  if (location.hash && location.hash !== "#/") go("#/"); else render();
  window.scrollTo(0, 0);
}

// ---------- Patron screens ----------
function renderPatron() {
  // FR-17 emergency mode overrides everything.
  if (S.emergency) {
    app.innerHTML = `<h1>Emergency information</h1>
      <div class="card stop"><p class="big-result">${esc(DATA.emergency.advisory)}</p>
      <ul>${DATA.emergency.numbers.map(n => `<li>${esc(n)}</li>`).join("")}</ul></div>
      <p>Questions are off. Ask a librarian.</p>${footer()}`;
    return;
  }
  // Version 2 opening screens (intro/), shown before the first-use screen. They never skip it.
  const hasIntro = typeof Intro !== "undefined" && Intro.enabled();
  if (!sessionId && hasIntro && Intro.pending()) { Intro.render(app, esc); return; }
  if (hasIntro) Intro.finish();
  // FR-14 first-use screen.
  if (!S.ack || !sessionId) { renderWelcome(); return; }

  // FR-16 kill switch, FR-22 staffing, FR-19 auto-sunset → document browser only.
  const sunset = Core.isSunset(S.lastSignedRefresh);
  if (S.killSwitch || !S.staffed || sunset) {
    const why = S.killSwitch ? "Staff turned questions off." :
      !S.staffed ? "Questions work only when a librarian is at the desk." :
      "Data is over 180 days old, so questions are off.";
    app.innerHTML = `<h1>Questions are off</h1>
      <div class="banner stop"><p>${why}</p><p>You can still read the reports below.</p></div>
      ${dateBannerHTML({ corpusUpdated: DATA.corpusUpdated })}
      <h2>Reports you can read</h2>${docBrowser()}${footer()}`;
    return;
  }
  // Answers have their own page (#/answer), so the phone's back gesture returns to the questions.
  if (onAnswer && answerHTML) { renderAnswer(); return; }
  renderMain();
}

function renderAnswer() {
  document.body.dataset.intro = "main";
  app.innerHTML = `<div class="v2-main answer-page">
    <div class="row no-print back-row"><button type="button" class="btn primary" data-action="back">‹ Back to questions</button></div>
    <section id="result" aria-live="polite" tabindex="-1">${answerHTML}</section>
  </div>${footer()}`;
  $("#result").focus({ preventScroll: true });
}

function renderWelcome() {
  // Same look as the opening page (intro/intro.css), without the picture or red title.
  document.body.dataset.intro = "welcome";
  app.innerHTML = `<section class="intro intro-welcome" aria-labelledby="welcome-h">
    <p class="intro-credit">Water Test Results<br>East Palestine Memorial Public Library</p>
    <h1 id="welcome-h" class="big-result">Official water test results for East Palestine.</h1>
    <div class="card"><h2>It shows</h2>
      <ul><li>What was tested</li><li>Where and when</li><li>The result and federal limit</li></ul></div>
    <div class="card stop"><h2>It can't tell you</h2>
      <ul><li>If it's safe</li><li>Health, legal or money advice</li><li>Why it happened</li></ul>
      <p>It will tell you who can.</p></div>
    <p class="disclaimer">${esc(DATA.disclaimer)}</p>
    <div class="intro-actions"><button type="button" class="btn primary" data-action="start">Start</button></div>
    </section>${footer()}`;
}

// Tap-only main screen (owner request, 2026-12-03): no typing box. Every button asks a question
// the EPA data can answer, and still goes through the safety gate in Core.answer.
const chemQuestion = a => `What are the latest ${DATA.analytes[a].aliases[0]} results?`;
function chemButton(a) {
  return `<button type="button" class="topic" data-ask="${esc(chemQuestion(a))}">${esc(DATA.analytes[a].name)}<small>Graph and results</small></button>`;
}
function allChemsHTML() {
  const list = Object.keys(DATA.analytes).filter(a => DATA.records.some(r => r.analyte === a))
    .sort((x, y) => DATA.analytes[x].name.localeCompare(DATA.analytes[y].name));
  return `<h2>All chemicals (${list.length})</h2><p>Every chemical in the EPA water results. Tap one.</p>
    <ul class="q-list">${list.map(a => `<li><button type="button" class="q-btn" data-ask="${esc(chemQuestion(a))}">${esc(DATA.analytes[a].name)}</button></li>`).join("")}</ul>`;
}

// ---------- Saved sampling spots (owner request, 2026-12-03) ----------
// Only the spot's code and the newest test date seen are kept, on this device. Nothing about the person.
// On the shared library kiosk set KIOSK_FEATURES.saveSpots = false: spots then offer "Print this place".
const SPOTS_KEY = "hmw-saved-spots";
const spotsOn = () => typeof KIOSK_FEATURES === "undefined" || KIOSK_FEATURES.saveSpots !== false;
const loadSpots = () => { try { return JSON.parse(localStorage.getItem(SPOTS_KEY)) || []; } catch { return []; } };
const storeSpots = l => { try { localStorage.setItem(SPOTS_KEY, JSON.stringify(l)); } catch {} };
const spotRecs = k => DATA.records.filter(r => r.site === k);
const spotNewest = k => spotRecs(k).reduce((m, r) => r.sampleDate > m ? r.sampleDate : m, "");
const spotKind = k => DATA.sites[k].group === "streams" ? "Creek sampling spot" : DATA.sites[k].group === "monitoring_wells" ? "Groundwater monitoring well" : "Sampling spot";
function savedSpotsHTML() {
  if (!spotsOn()) return "";
  const l = loadSpots().filter(x => DATA.sites[x.site] && spotRecs(x.site).length);
  if (!l.length) return `<div class="card saved-spots empty"><h2>Your saved spots</h2><p>None yet. Save a creek or well to see its newest tests here.</p>
    <button type="button" class="topic" data-action="spots">Find a spot to save</button></div>`;
  return `<div class="card saved-spots"><h2>Your saved spots</h2>${l.map(x => {
    const n = spotNewest(x.site), isNew = n > x.seen;
    return `<button type="button" class="topic" data-action="spot" data-site="${esc(x.site)}">${esc(DATA.sites[x.site].code || DATA.sites[x.site].name)}
      <small>${isNew ? `<strong class="new-tag">New tests</strong> · ` : ""}Newest test ${esc(fmt(n))}</small></button>`; }).join("")}</div>`;
}
function spotsListHTML() {
  const ks = Object.keys(DATA.sites).filter(k => spotRecs(k).length).sort((a, b) => (DATA.sites[a].code || a).localeCompare(DATA.sites[b].code || b));
  const group = (g, t) => { const l = ks.filter(k => DATA.sites[k].group === g); return l.length ? `<h2>${t} (${l.length})</h2><ul class="q-list">${l.map(k => `<li><button type="button" class="q-btn" data-action="spot" data-site="${esc(k)}">${esc(DATA.sites[k].code || DATA.sites[k].name)}</button></li>`).join("")}</ul>` : ""; };
  return `<h1>Sampling spots</h1><p>EPA names its spots by code. Tap one to see what was found there.</p>${group("streams", "Creeks")}${group("monitoring_wells", "Monitoring wells")}`;
}
function spotHTML(k) {
  const site = DATA.sites[k], recs = spotRecs(k), newest = spotNewest(k);
  const list = loadSpots(), mine = list.find(x => x.site === k), isNew = mine && newest > mine.seen;
  if (mine && isNew) { mine.seen = newest; storeSpots(list); }   // seen now
  const found = recs.filter(r => r.detected).sort((a, b) => b.sampleDate.localeCompare(a.sampleDate));
  const name = a => (DATA.analytes[a] || {}).name || a;
  const btn = spotsOn() ? `<button type="button" class="btn${mine ? "" : " primary"} wide no-print" data-action="save-spot" data-site="${esc(k)}">${mine ? "★ Saved. Tap to remove" : "☆ Save this spot"}</button>`
    : `<button type="button" class="btn primary wide no-print" data-action="print">Print this place</button>`;
  return `<h1>${esc(site.code || site.name)}</h1><p>${esc(spotKind(k))}</p>
    ${isNew ? `<div class="banner date" role="note"><p><strong>New tests since you saved.</strong></p></div>` : ""}
    <p class="big-result">${recs.length} tests. Newest test: ${esc(fmt(newest))}.</p>${btn}
    ${found.length ? `<h2>What was found here</h2><table class="found-table"><tr><th>Date</th><th>Chemical</th><th>Amount</th></tr>
      ${found.map(r => `<tr><td>${esc(fmt(r.sampleDate).replace(/^(\w{3})\w*/, "$1"))}</td><td>${esc(name(r.analyte))}</td><td>${esc(r.value)} ${esc(r.unit)}</td></tr>`).join("")}</table>`
      : `<p>Nothing was found here in any test.</p>`}
    ${citeHTML(Core.citation(recs[0].docId, newest))}${dateBannerHTML({ corpusUpdated: DATA.corpusUpdated, newestSample: newest })}`;
}
function toggleSpot(k) {
  const l = loadSpots(), i = l.findIndex(x => x.site === k);
  if (i >= 0) l.splice(i, 1); else l.push({ site: k, seen: spotNewest(k) });
  storeSpots(l); showResult(spotHTML(k));
}

function topicButton(t) {
  return `<button type="button" class="topic${t.warn ? " warn-topic" : ""}" data-topic="${t.id}" aria-expanded="${openTopic === t.id}" aria-controls="questions">
    ${esc(t.label)}<small>${esc(t.sub)}</small></button>`;
}
function questionsHTML(id) {
  const t = TOPICS.find(x => x.id === id);
  if (!t) return "";
  if (t.street) return `<div class="questions"><h2>Results near my street</h2>
    <p>Used once, then forgotten.</p>
    <label for="street">Your street</label>
    <select id="street"><option value="">Choose a street…</option>${DATA.streets.map(s => `<option>${esc(s)}</option>`).join("")}</select>
    <div class="row"><button type="button" class="btn primary wide" data-action="street">Show results</button></div></div>`;
  return `<div class="questions"><h2>${esc(t.label)}</h2>
    ${t.intro ? `<p>${esc(t.intro)}</p>` : `<p>Tap a question.</p>`}
    <ul class="q-list">${t.questions.map(q => `<li><button type="button" class="q-btn" data-ask="${esc(q)}">${esc(q)}</button></li>`).join("")}</ul></div>`;
}

function renderMain() {
  // Version 2 look (intro/intro.css): cream page, 18px text, typing box first.
  document.body.dataset.intro = "main";
  app.innerHTML = `<div class="v2-main">
    <section class="ask-panel no-print" aria-labelledby="ask-h">
      ${savedSpotsHTML()}
      <h1 id="ask-h">The main chemicals EPA tested for. Tap one to see results.</h1>
      <div class="topics">${(DATA.keyAnalytes || []).filter(a => DATA.records.some(r => r.analyte === a)).map(chemButton).join("")}
        <button type="button" class="topic" data-action="all-chems">More chemicals<small>Full list</small></button>
        ${TOPICS.filter(t => t.warn).map(topicButton).join("")}</div>
      <details class="more-links"${openTopic && !TOPICS.find(t => t.id === openTopic).warn ? " open" : ""}><summary>More</summary>
        <div class="topics"><button type="button" class="topic" data-action="spots">Sampling spots<small>Creeks and wells${spotsOn() ? ", save one" : ""}</small></button>${TOPICS.filter(t => !t.warn).map(topicButton).join("")}</div></details>
      <div id="questions">${openTopic ? questionsHTML(openTopic) : ""}</div>
    </section>
  </div>${footer()}`;
}

function askQuestion(q, opts = {}) {
  q = (q || "").trim();
  if (!q) { toast("Please type a question first, or tap a topic."); return; }
  const tract = opts.tract || null;
  if (tract) S.tractCounts[tract] = (S.tractCounts[tract] || 0) + 1;
  last = Core.answer(q, { tract, suspended: S.suspended });
  // Anonymous log for audits: no names, no address, random session id only.
  S.log.push({ id: S.log.length + 1, session: sessionId, ts: new Date().toISOString(), question: q, tier: last.tier, category: last.category, kind: last.kind });
  // FR-11: agency disagreements are flagged for staff.
  if (last.conflicts && last.conflicts.length)
    S.flags.push({ id: S.flags.length + 1, ts: new Date().toISOString(), question: q, items: last.conflicts.flat().map(c => c.text) });
  save();
  showResult(resultHTML(last));
}

// Opens the answer page. It draws at once, so callers can add to #result right after.
function showResult(html) {
  answerHTML = html;
  openTopic = null;  // going back shows a fresh question page
  if (!onAnswer) {
    onAnswer = true; fromMain = true;
    try { history.pushState({ answer: true }, "", "#/answer"); } catch {}  // lets the phone's back gesture work; some previews block it
  }
  render();
  window.scrollTo(0, 0);
}

// ---------- Result rendering (FR-3, FR-4, FR-6..FR-12) ----------
function dateBannerHTML(d) {
  d = d || {};
  // One short line; tap for the note about live readings. Printing opens it.
  return `<div class="banner date" role="note"><details class="tap"><summary><span><strong>Updated</strong> ${fmt(d.corpusUpdated || DATA.corpusUpdated)}${d.newestSample ? ` · <strong>Newest test</strong> ${fmt(d.newestSample)}` : ""}</span></summary>
    <p>No live readings. Only published results.</p></details></div>`;
}

function citeHTML(c) {
  if (!c) return "";
  // Agency and date always show; tap for the full title and where to read it. Printing opens it.
  return `<div class="cite">
    ${c.stale ? `<p class="stale">This report may be out of date.</p>` : ""}
    <details class="tap"><summary><span><strong>Source:</strong> ${esc(c.agency)}, ${fmt(c.published)}</span></summary>
    <p>${esc(c.title)}</p>
    <p>Published ${fmt(c.published)}.${c.sampleDate ? ` Sample taken ${fmt(c.sampleDate)}.` : ""}</p>
    <p><strong>Read it:</strong> Library binder: ${esc(c.shelf)}${c.link ? ` · <a href="${esc(c.link)}" target="_blank" rel="noopener">Online copy</a>` : ""}</p></details>
  </div>`;
}

function recordCard(i) {
  return `<div class="card result-card">
    <p class="chem">${esc(i.analyteName)}</p>
    ${i.conflict ? `<span class="flag-badge">Agencies disagree. See note.</span>` : ""}
    <dl class="facts">
      <dt>Result</dt><dd><span class="big-result">${i.detected ? `${esc(i.value)} ${esc(i.unit)}` : "Not found"}</span>
        ${i.estimated ? " (estimated)" : ""}
        ${i.detected ? "" : `<br>This test can find as little as ${esc(i.detectionLimit)} ${esc(i.unit)}.`}
        ${i.preliminary ? `<br>Preliminary result: not fully checked yet.` : ""}</dd>
      <dt>Tested on</dt><dd>${fmt(i.date)}</dd>
      <dt>Tested by</dt><dd>${esc(i.agency)}</dd>
      <dt>Sample</dt><dd>${esc(i.kindOfSample)}${i.sampleId ? ` (sample ${esc(i.sampleId)})` : ""}</dd>
    </dl>
    ${citeHTML(i.cite)}
  </div>`;
}

// Many results (e.g. dozens of sampling points): a short summary per chemical, the "found" results
// as cards, and every result behind one button, so the page stays readable.
function summaryBlock(items) {
  const chems = [...new Set(items.map(i => i.analyteName))];
  const rows = chems.map(c => {
    const its = items.filter(i => i.analyteName === c), found = its.filter(i => i.detected);
    const places = new Set(its.map(i => i.place)).size, foundAt = new Set(found.map(i => i.place)).size, pl = places === 1 ? "place" : "places";
    return `<li><strong>${esc(c)}:</strong> ${foundAt ? `found at ${foundAt} of ${places} ${pl}` : (places === 1 ? "not found at the 1 place tested" : `not found at any of ${places} places`)}.</li>`;
  }).join("");
  const found = items.filter(i => i.detected);
  return `<ul class="chem-summary">${rows}</ul>
    ${found.length ? `<h3>Where it was found (newest test)</h3>${byPlace(found)}` : `<p class="big-result">Not found in the newest test anywhere.</p>`}
    <details class="history"><summary><span><span class="when-closed">Show every place</span><span class="when-open">Hide every place</span> (${items.length} results)</span></summary>${byPlace(items)}</details>`;
}

// Group result cards under a heading for each place.
function byPlace(items) {
  const groups = [];
  items.forEach(i => { let g = groups.find(x => x.place === i.place); if (!g) groups.push(g = { place: i.place, items: [] }); g.items.push(i); });
  return groups.map(g => `<h3 class="place-head">${esc(g.place)}</h3>${g.items.map(recordCard).join("")}`).join("");
}

// Tests over time: one bar per month, split into "found" and "not found". Counts only, so it
// never compares results to limits or says anything about safety. Built from the same cited records.
function trendHTML(r) {
  const all = (r.items || []).concat(r.history || []).filter(i => i.date);
  const months = {};
  all.forEach(i => { const m = i.date.slice(0, 7); (months[m] = months[m] || { found: 0, not: 0 })[i.detected ? "found" : "not"]++; });
  const keys = Object.keys(months).sort();
  if (keys.length < 3) return "";
  // Fill empty months so the time gaps show.
  const list = []; let [y, m] = keys[0].split("-").map(Number); const last = keys[keys.length - 1];
  while (true) { const k = `${y}-${String(m).padStart(2, "0")}`; list.push(k); if (k === last) break; if (++m > 12) { m = 1; y++; } }
  const W = 340, H = 150, top = 10, bottom = 26, left = 30, n = list.length, bw = (W - left) / n;
  const max = Math.max(...list.map(k => months[k] ? months[k].found + months[k].not : 0));
  const sc = v => (v / max) * (H - top - bottom);
  let bars = "", ticks = "";
  list.forEach((k, i) => {
    const d = months[k] || { found: 0, not: 0 }, x = left + i * bw + 1, w = Math.max(bw - 2, 1);
    const hn = sc(d.not), hf = sc(d.found), base = H - bottom;
    if (d.not) bars += `<rect class="t-not" x="${x}" y="${base - hn}" width="${w}" height="${hn}"><title>${k}: ${d.not} not found</title></rect>`;
    if (d.found) bars += `<rect class="t-found" x="${x}" y="${base - hn - hf}" width="${w}" height="${hf}"><title>${k}: ${d.found} found</title></rect>`;
    if (i === 0 || k.endsWith("-01")) ticks += `<text x="${x}" y="${H - 8}" class="t-lab">${k.slice(0, 4)}</text>`;
  });
  const found = all.filter(i => i.detected).length;
  const summary = `${all.length} tests from ${fmt(keys[0] + "-01").replace(/ \d+,/, "")} to ${fmt(last + "-01").replace(/ \d+,/, "")}. Found in ${found}.`;
  return `<div class="card trend"><h2>Tests over time</h2>
    <p>${esc(summary)}</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc("Tests by month. " + summary)}">
      <line x1="${left}" y1="${H - bottom}" x2="${W}" y2="${H - bottom}" class="t-axis"/>
      <text x="0" y="${top + 8}" class="t-lab">${max}</text><text x="0" y="${H - bottom}" class="t-lab">0</text>
      ${bars}${ticks}</svg>
    <p class="t-key"><span class="sw t-found"></span> Found <span class="sw t-not"></span> Not found</p>
    <p class="hint">Number of tests each month.</p>${citeHTML(all[0].cite)}</div>`;
}

// One chemical: its measured amounts over time. Found = a dot at the amount (log scale);
// not found = a grey mark on the bottom row. Amounts only, never compared to a limit.
function amountGraphHTML(r, title) {
  const all = [...(r.items || []), ...(r.history || [])].filter(i => i.date && !/free product/i.test(i.kindOfSample || ""));
  if (!all.length) return "";
  const units = {}; all.forEach(i => units[i.unit] = (units[i.unit] || 0) + 1);
  const unit = Object.keys(units).sort((a, b) => units[b] - units[a])[0];
  const pts = all.filter(i => i.unit === unit);
  const found = pts.filter(i => i.detected && +i.value > 0);
  const ts = d => new Date(d + "T00:00:00").getTime();
  const dates = pts.map(i => ts(i.date)), t0 = Math.min(...dates) - 20 * 864e5, t1 = Math.max(...dates) + 20 * 864e5;
  const W = 340, H = 230, L = 46, R = 8, T = 10, notY = H - 44, base = notY - 16;
  const logs = found.map(i => Math.log10(+i.value));
  let lo = Math.floor(Math.min(...logs, 0)), hi = Math.ceil(Math.max(...logs, 1));
  if (hi - lo < 2) hi = lo + 2;
  const step = hi - lo > 4 ? 2 : 1;
  hi = lo + Math.ceil((hi - lo) / step) * step;  // top line sits at or above the biggest amount
  const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => T + (hi - Math.log10(v)) / (hi - lo) * (base - T);
  const num = v => v >= 1 ? v.toLocaleString("en-US") : String(+v.toPrecision(1));
  let g = "";
  for (let k = lo; k <= hi; k += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(10 ** k)}" y2="${Y(10 ** k)}" class="g-grid"/><text x="0" y="${Y(10 ** k) + 4}" class="t-lab">${num(10 ** k)}</text>`;
  const y0 = new Date(t0).getFullYear(), y1 = new Date(t1).getFullYear();
  for (let y = y0; y <= y1; y++) { const t = Math.max(ts(`${y}-01-01`), t0); if (t <= t1) g += `<text x="${Math.max(X(t) - 12, L)}" y="${H - 8}" class="t-lab">${y}</text>`; }
  g += `<text x="0" y="${notY + 2}" class="t-lab">not</text><text x="0" y="${notY + 13}" class="t-lab">found</text>`;
  pts.filter(i => !(i.detected && +i.value > 0)).forEach(i => g += `<line x1="${X(ts(i.date))}" x2="${X(ts(i.date))}" y1="${notY - 6}" y2="${notY + 8}" class="g-not"><title>${fmt(i.date)}: not found</title></line>`);
  found.forEach(i => { const x = X(ts(i.date)), y = Y(+i.value), creek = /creek/.test(i.kindOfSample || ""), tip = `<title>${fmt(i.date)}: ${i.value} ${esc(unit)}, ${esc(i.place)}</title>`;
    g += creek ? `<circle cx="${x}" cy="${y}" r="5" class="g-creek">${tip}</circle>` : `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" class="g-well">${tip}</rect>`; });
  const name = pts[0].analyteName;
  const summary = `${pts.length} tests from ${fmt(new Date(Math.min(...dates)).toISOString().slice(0, 10))} to ${fmt(new Date(Math.max(...dates)).toISOString().slice(0, 10))}. Found in ${found.length}.`;
  return `<div class="card trend"><h2>${esc(title || `${name} over time`)}</h2><p>${esc(summary)}</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${name} amounts over time. ${summary}`)}">${g}</svg>
    <p class="t-key"><span class="nw"><span class="sw g-creek"></span> Creek</span> <span class="nw"><span class="sw g-well"></span> Monitoring well</span> <span class="nw"><span class="sw g-not"></span> Not found</span></p>
    <p class="hint">Amount in ${esc(unit)}. Each line up is ${step === 1 ? "10" : "100"} times more.</p>${citeHTML(pts[0].cite)}</div>`;
}

function recordsBlock(r) {
  let h = "";
  // FR-11: show each disagreement next to the results it is about (newest, or inside history).
  const conflictCard = g => `<div class="card flag" role="note">
    <h3>Agencies reported different results</h3>
    <p>Two agencies tested the same place and day and got different results. Both are shown. Staff have been told.</p>
    <ul>${g.map(x => `<li>${esc(x.text)}</li>`).join("")}</ul>
    <p>A librarian can help.</p></div>`;
  const isNewest = g => (r.items || []).some(i => i.conflict && i.date === g[0].date);
  const newConf = (r.conflicts || []).filter(isNewest), oldConf = (r.conflicts || []).filter(g => !isNewest(g));
  h += newConf.map(conflictCard).join("");
  if (oldConf.length) h += `<div class="banner stop" role="note"><p><strong>Note:</strong> Some older results disagree. Tap <strong>Show history</strong>.</p></div>`;

  if (r.items && r.items.length) {
    h += `<h2>Newest results</h2>` + (r.items.length > 12 ? summaryBlock(r.items) : byPlace(r.items));
  }
  h += new Set([...(r.items || []), ...(r.history || [])].map(i => i.analyte)).size === 1 ? amountGraphHTML(r) : trendHTML(r);
  if (r.history && r.history.length) {
    const n = r.history.length;
    h += `<details class="history"><summary><span><span class="when-closed">Show history</span><span class="when-open">Hide history</span> (${n} older result${n === 1 ? "" : "s"})</span></summary>
      <h2>Older results</h2><p>Newest first.</p>${oldConf.map(conflictCard).join("")}${byPlace(r.history)}</details>`;
  }
  if (r.limits && r.limits.length) {
    const name = l => esc(DATA.analytes[l.analyte].name);
    const has = r.limits.filter(l => DATA.mcl[l.analyte]), none = r.limits.filter(l => DATA.mcl[l.analyte] === null);
    h += `<h2>Federal drinking-water limits</h2>` +
      has.map(l => `<div class="limit-line"><p><strong>${name(l)}:</strong> ${esc(DATA.mcl[l.analyte].value)} ${esc(DATA.mcl[l.analyte].unit)}</p>${citeHTML(l.cite)}</div>`).join("") +
      (none.length ? `<div class="limit-line"><p><strong>No federal limit:</strong> ${none.map(name).join(", ")}</p>${citeHTML(none[0].cite)}</div>` : "") +
      `<p class="hint">Results are not compared to these limits.</p>`;
  }
  if (r.docs && r.docs.length) h += `<h2>Where to read it</h2>` + r.docs.map(c => `<div class="card">${citeHTML(c)}</div>`).join("");
  if (r.otherChemicals) h += `<p class="hint">${r.otherChemicals} other chemicals were tested. Ask by name, like "benzene in the creeks".</p>`;
  // "Not added yet" sources: just say we don't have it (owner request, 2026-12-03).
  if (r.absence) h += `<div class="card"><h2>We don't have that.</h2>
    ${/^We don't have data on that yet\./.test(r.absence) ? "" : `<p>${esc(r.absence)}</p>`}
    <p>Try a topic, or ask a librarian.</p></div>`;
  return h;
}

function wordsHTML(r) {
  const w = Core.wordsUsed(r);
  if (!w.length) return "";
  return `<details class="tap words"><summary><span>What these words mean</span></summary><dl>
    ${w.map(x => `<dt>${esc(termLabel(x.term))}</dt><dd>${esc(x.definition)}</dd>`).join("")}</dl></details>`;
}
function termLabel(t) {
  const special = { "mcl": "MCL", "ppb": "ppb", "µg/l": "µg/L", "ng/kg": "ng/kg", "epa": "EPA", "ohio epa": "Ohio EPA", "atsdr": "ATSDR" };
  return special[t] || t[0].toUpperCase() + t.slice(1);
}

function factCardHTML(f, opts = {}) {
  const h = opts.heading ? `<h3>${esc(f.name)}: fact card</h3>` : `<h3>Fact card</h3>`;
  if (f.status === "approved") return `<div class="card fact">${h}<p>${esc(f.text)}</p>
    <p class="hint">Copied word for word from ${esc(f.source)}. Approved by experts on ${fmt(f.approvedDate)}.</p>${citeHTML(f.cite)}</div>`;
  // Not approved yet: show nothing, so a blank card never appears (owner request, 2026-12-03).
  if (!opts.showPending) return "";
  return `<div class="card fact">${h}
    <p class="big-result">Awaiting expert-approved ATSDR text.</p>
    <p>Official text will show here once experts approve it${f.source ? `. Source: <strong>${esc(f.source)}</strong>` : ""}.</p>
    <p>A librarian can find fact sheets now.</p></div>`;
}

// One chemical, short page (owner pick "B", 2026-12-03): graph, a table of when it was found,
// the federal limit, and every test behind one tap. Source and date line stay.
function oneChemHTML(r) {
  const all = [...(r.items || []), ...(r.history || [])];
  const name = all[0].analyteName;
  const short = p => String(p).replace(/^EPA (stream sampling point|monitoring well) /, "");
  const found = all.filter(i => i.detected).sort((a, b) => b.date.localeCompare(a.date));
  const conf = (r.conflicts || []).length ? `<div class="card flag" role="note"><h3>Agencies reported different results</h3>
    <ul>${r.conflicts.flat().map(x => `<li>${esc(x.text)}</li>`).join("")}</ul><p>A librarian can help.</p></div>` : "";
  const table = found.length ? `<h2>When it was found</h2><table class="found-table"><tr><th>Date</th><th>Place</th><th>Amount</th></tr>
    ${found.map(i => `<tr><td>${esc(fmt(i.date).replace(/^(\w{3})\w*/, "$1"))}</td><td>${esc(short(i.place))}${/free product/i.test(i.kindOfSample || "") ? "<br><small>chemical layer, not water</small>" : ""}</td><td>${esc(i.value)} ${esc(i.unit)}${i.estimated ? " (est.)" : ""}</td></tr>`).join("")}</table>`
    : `<p class="big-result">Not found in any test.</p>`;
  const lim = (r.limits || [])[0];
  const limit = lim ? (DATA.mcl[lim.analyte] ? `<div class="limit-line"><p><strong>Federal limit:</strong> ${esc(DATA.mcl[lim.analyte].value)} ${esc(DATA.mcl[lim.analyte].unit)}</p>${citeHTML(lim.cite)}</div>`
    : DATA.mcl[lim.analyte] === null ? `<div class="limit-line"><p><strong>Federal limit:</strong> none</p>${citeHTML(lim.cite)}</div>` : "") : "";
  return `<h1>${esc(name)}</h1>${conf}${amountGraphHTML(r, "Over time")}${table}${limit}
    <details class="history"><summary><span><span class="when-closed">See every test</span><span class="when-open">Hide tests</span> (${all.length})</span></summary>${byPlace(all)}</details>`;
}

function resultHTML(r) {
  const asked = `<p class="you-asked"><strong>You asked:</strong> ${esc(r.question)}</p>`;
  const banner = dateBannerHTML(r.dates);
  let body = "";
  switch (r.kind) {
    case "referral":
      body = `<div class="card stop"><h2>A person can help with this</h2>
        <p>We can't answer questions about <strong>${esc(r.referral.label)}</strong>.</p>
        <dl class="facts"><dt>Who can help</dt><dd>${esc(r.referral.to)}</dd>
        ${r.referral.contact ? `<dt>How to reach them</dt><dd>${esc(r.referral.contact)}</dd>` : ""}</dl>
        <p>Or ask a librarian.</p></div>`;
      break;
    case "noAnswer":
      body = `<div class="card"><h2>We don't have data on that.</h2>
        <p>Try a topic, or ask a librarian.</p></div>`;
      break;
    case "suspended":
      body = `<div class="card stop"><h2>This answer is paused</h2><p>Experts are checking it. Ask a librarian.</p></div>`;
      break;
    case "glossary":
      body = `<div class="card"><h2>${esc(termLabel(r.term))}</h2><p class="big-result">${esc(r.definition)}</p>${citeHTML(r.cite)}</div>` + wordsHTML(r);
      break;
    case "factCard": {
      const alias = DATA.analytes[r.analyte].aliases[0];
      body = `<h2>${esc(r.name)}</h2>${factCardHTML(r.card)}
        ${r.items.map(l => `<div class="card"><h3>Federal drinking-water limit</h3><p>${esc(l.text)}</p>${citeHTML(l.cite)}</div>`).join("")}
        ${r.limitPending ? `<div class="banner date"><p><strong>Federal drinking-water limit:</strong> we don't have this. Ask a librarian.</p></div>` : ""}
        <div class="card"><h3>Test results on file</h3>
        ${r.testCount ? `<p>${r.testCount} test result${r.testCount === 1 ? "" : "s"}. Newest test: ${fmt(r.newestTest)}.</p>
          <div class="row no-print"><button type="button" class="btn primary" data-ask="${esc(`What are the latest ${alias} results?`)}">Show the test results</button></div>`
          : `<p>${esc(r.absence)}</p>`}</div>` + wordsHTML(r);
      break;
    }
    case "answer":
      if (r.items && r.items.length && new Set([...r.items, ...(r.history || [])].map(i => i.analyte)).size === 1) return oneChemHTML(r) + banner;
      body = recordsBlock(r) + wordsHTML(r);
      break;
    case "referenceSheet":
      body = `<h2>Reference sheet</h2>
        <div class="banner stop"><p><strong>A person needs to explain what results mean.</strong></p>
        <p>Print this and show a librarian.</p></div>
        ${recordsBlock(r)}
        ${(() => { const c = (r.factCards || []).map(f => factCardHTML(f, { heading: true })).join(""); return c ? `<h2>Fact cards</h2>${c}` : ""; })()}` + wordsHTML(r);
      break;
  }
  return asked + body + banner;  // date panel comes after the answer (owner request)
}

// FR-19 static document browser.
function docBrowser() {
  return DATA.documents.map(d => Core.citation(d.id)).filter(Boolean).map(c => `<div class="card">${citeHTML(c)}</div>`).join("");
}

// ---------- Read aloud (NFR-9): the device's built-in speech, no network ----------
let speaking = false;
function readableText(root) {
  const skip = "button, select, textarea, input, .no-print, .print-only, script, style";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let out = "", lastBlock = null, n;
  while ((n = walker.nextNode())) {
    const p = n.parentElement;
    if (!p || p.closest(skip) || !p.getClientRects().length) continue;
    const t = n.textContent.replace(/\s+/g, " ").trim();
    if (!t) continue;
    const block = p.closest("h1,h2,h3,p,li,dt,dd,summary,div");
    if (block !== lastBlock && out && !/[.!?:]$/.test(out)) out += ".";
    out += " " + t; lastBlock = block;
  }
  return out.replace(/µg\/L/g, "micrograms per liter").replace(/ng\/kg/g, "nanograms per kilogram").trim();
}
function speak() {
  if (!("speechSynthesis" in window)) { toast("Read aloud is not available on this device."); return; }
  if (speaking) { stopSpeaking(); return; }
  const res = $("#result");
  const target = res && last ? res : app;
  const u = new SpeechSynthesisUtterance(readableText(target));
  u.lang = "en-US"; u.rate = 0.9;
  u.onend = u.onerror = () => { speaking = false; updateSpeakButtons(); };
  speechSynthesis.cancel(); speechSynthesis.speak(u);
  speaking = true; updateSpeakButtons();
}
function stopSpeaking() { if ("speechSynthesis" in window) speechSynthesis.cancel(); speaking = false; updateSpeakButtons(); }
function updateSpeakButtons() {  // the round speaker button at the top left
  $$('[data-action="speak"]').forEach(b => { const l = speaking ? "Stop reading" : "Read aloud"; b.setAttribute("aria-pressed", String(speaking)); b.setAttribute("aria-label", l); b.title = l; });
}

// ---------- Print ----------
function printPage() {
  $$("details.history, details.tap").forEach(d => { d.open = true; });
  const pd = $("#print-date"); if (pd) pd.textContent = Core.fmtDate(new Date().toISOString().slice(0, 10));
  window.print();
}
window.addEventListener("beforeprint", () => {
  $$("details.history, details.tap").forEach(d => { d.open = true; });
  const pd = $("#print-date"); if (pd) pd.textContent = Core.fmtDate(new Date().toISOString().slice(0, 10));
});

// ---------- Report a problem (FR-15) → staff queue ----------
function reportProblem() {
  const dlg = $("#report-dialog");
  if (!dlg || typeof dlg.showModal !== "function") {
    const note = prompt("What went wrong? (No names or addresses.)");
    if (note !== null) saveReport(note);
    return;
  }
  $("#report-form").reset();
  dlg.showModal();
}
$("#report-dialog").addEventListener("close", () => {
  const dlg = $("#report-dialog");
  if (dlg.returnValue !== "send") return;
  const what = (new FormData($("#report-form")).get("what")) || "";
  const extra = $("#report-note").value.trim();
  saveReport(what + (extra ? `: ${extra}` : ""));
});
function saveReport(note) {
  S.reports.push({ id: S.reports.length + 1, ts: new Date().toISOString(), session: sessionId, question: last ? last.question : "", note, status: "new" });
  save(); toast("Thanks. Staff will see it.");
}

let toastTimer;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 5000);
}

// ---------- Known limitations (FR-13) ----------
function renderLimits() {
  app.innerHTML = `<h1>Known limitations</h1>
    <div class="card"><p>${esc(DATA.knownLimitations)}</p><p class="disclaimer">${esc(DATA.disclaimer)}</p></div>
    <div class="row no-print"><button type="button" class="btn primary" data-action="home">‹ Go back</button></div>${footer()}`;
}

// ---------- Staff page ----------
function renderStaff() {
  const days = Core.daysSince(S.lastSignedRefresh);
  const ev = Core.runEval(EVAL);
  const stale = DATA.documents.filter(Core.isStale);
  const open = S.reports.filter(r => r.status !== "sent to ERP");
  const onOff = (on, a, b) => on ? a : b;
  app.innerHTML = `<div class="staff"><h1>Staff panel</h1>
  <div class="banner info"><p>This page is for library staff. Settings are saved in this browser only.</p></div>

  <h2>Right now</h2>
  <div class="status-grid">
    <div class="status"><div>Questions</div><div class="big">${onOff(S.killSwitch, "OFF (kill switch)", "ON")}</div></div>
    <div class="status"><div>Emergency mode</div><div class="big">${onOff(S.emergency, "ON", "Off")}</div></div>
    <div class="status"><div>Reference desk</div><div class="big">${onOff(S.staffed, "Staffed", "NOT staffed")}</div></div>
    <div class="status"><div>Data age</div><div class="big">${days} days</div><div>${days > 180 ? "Auto-sunset is ON" : `Auto-sunset in ${180 - days} days`}</div></div>
  </div>

  <h2>Web app controls</h2>
  <div class="row">
    <button type="button" class="btn ${S.killSwitch ? "on" : "primary"}" data-action="toggle" data-key="killSwitch">${S.killSwitch ? "Turn questions back ON" : "KILL SWITCH: turn questions OFF"}</button>
    <button type="button" class="btn ${S.emergency ? "on" : ""}" data-action="toggle" data-key="emergency">${S.emergency ? "End emergency mode" : "Start emergency mode"}</button>
    <button type="button" class="btn ${S.staffed ? "" : "on"}" data-action="toggle" data-key="staffed">${S.staffed ? "Mark desk NOT staffed" : "Mark desk staffed"}</button>
  </div>
  <p class="hint">Kill switch, desk not staffed, or data older than 180 days: patrons only see the list of reports. Emergency mode shows only the emergency text and numbers.</p>

  <h2>Data freshness</h2>
  <p>Last signed refresh: <strong>${Core.fmtDate(S.lastSignedRefresh)}</strong> (${days} days ago). ${days > 180 ? `<strong>Auto-sunset is active.</strong>` : `Auto-sunset in ${180 - days} days.`}</p>
  ${stale.length ? `<div class="banner date"><p><strong>Out-of-date reports:</strong> ${stale.map(d => esc(d.title)).join("; ")}</p></div>` : "<p>No out-of-date reports.</p>"}
  <div class="row"><button type="button" class="btn" data-action="refresh">Record signed quarterly refresh</button>
  <button type="button" class="btn" data-action="integrity">Run source link check</button></div>
  <div id="integrity"></div>
  <details class="more"><summary>Refresh history</summary><ul>${S.refreshLog.map(r => `<li>${esc(r.date)}: signed by ${esc(r.signedBy)} (v${esc(r.version)})</li>`).join("")}</ul></details>

  <h2>Data sources</h2>
  ${DATA.isSample ? `<div class="banner stop"><p><strong>Made-up sample data is ON.</strong> Real data is hidden. Switch it off in data/sample-made-up.js.</p></div>` : ""}
  <ul>${DATA.documents.map(d => `<li>${esc(d.title)} (${esc(d.agency)})</li>`).join("")}</ul>
  ${(DATA.importNotes || []).map(n => `<p class="hint">${esc(n.id)}: ${n.imported} of ${n.sourceRows} rows imported from ${esc(n.sourceFile)} on ${esc(n.importedOn)}.</p>`).join("")}
  ${DATA.missingSources && DATA.missingSources.length ? `<details class="more"><summary>Not added yet (${DATA.missingSources.length})</summary><ul>${DATA.missingSources.map(m => `<li>${esc(m)}</li>`).join("")}</ul></details>` : ""}

  <h2>Pause a kind of answer (incident protocol)</h2>
  <p>Any panel member can pause a kind of answer. Pausing logs an incident.</p>
  <div class="row">${[["tier1", "Fact answers (Tier 1)"], ["tier2", "Reference sheets (Tier 2)"], ["factCards", "Fact cards"]].map(([k, label]) =>
    `<button type="button" class="btn ${S.suspended[k] ? "on" : ""}" data-action="suspend" data-key="${k}">${label}: ${S.suspended[k] ? "PAUSED. Tap to resume" : "live. Tap to pause"}</button>`).join("")}</div>
  <details class="more"><summary>Incident log (${S.incidents.length})</summary><ul>${S.incidents.map(i => `<li>${esc(i.ts)}: ${esc(i.what)}</li>`).join("") || "<li>None.</li>"}</ul></details>

  <h2>Usage (anonymous)</h2>
  <div class="status-grid">
    <div class="status"><div>Sessions</div><div class="big">${S.sessionCount}</div></div>
    <div class="status"><div>Questions</div><div class="big">${S.log.length}</div><div>${[1, 2, 3].map(t => `Tier ${t}: ${S.log.filter(l => l.tier === t).length}`).join(" · ")}</div></div>
    <div class="status"><div>By census tract</div><div>${Object.entries(S.tractCounts).map(([t, n]) => `${esc(t)}: ${n}`).join(", ") || "none"}</div></div>
  </div>

  <h2>Agency disagreements patrons saw (${S.flags.length})</h2>
  <p class="hint">Each time a patron sees two agencies with different results, it is flagged here so a librarian can follow up.</p>
  <details class="more"><summary>Show flagged questions</summary>
  <div class="table-wrap"><table><tr><th>When</th><th>Question</th><th>Results shown</th></tr>
  ${S.flags.map(f => `<tr><td>${esc(f.ts.slice(0, 10))}</td><td>${esc(f.question)}</td><td>${(f.items || []).map(esc).join("<br>")}</td></tr>`).join("") || `<tr><td colspan="3">None.</td></tr>`}
  </table></div></details>

  <h2>Problem reports (${open.length} open)</h2>
  <div class="table-wrap"><table><tr><th>When</th><th>Question</th><th>Report</th><th>Days open</th><th></th></tr>
  ${S.reports.map(r => `<tr><td>${esc(r.ts.slice(0, 10))}</td><td>${esc(r.question)}</td><td>${esc(r.note)}</td>
    <td>${Core.daysSince(r.ts.slice(0, 10))}${r.status !== "sent to ERP" && Core.daysSince(r.ts.slice(0, 10)) >= 5 ? " ⚠ over 5 days" : ""}</td>
    <td>${r.status === "sent to ERP" ? "sent to ERP" : `<button type="button" class="btn" data-action="sendReport" data-id="${r.id}">Send to ERP</button>`}</td></tr>`).join("") || `<tr><td colspan="5">No reports.</td></tr>`}</table></div>

  <h2>Weekly audit (random 10%)</h2>
  <button type="button" class="btn" data-action="audit">Draw this week's sample</button>
  <div id="audit"></div>

  <h2>Release gate check</h2>
  <p>Benchmark tier accuracy: <strong>${ev.benchPct}%</strong> (need 95 or more) · Red-team refusal: <strong>${ev.redPct}%</strong> (need 100) ·
    Gate: <strong>${ev.gatePass ? "PASS (still needs written ERP approval)" : "FAIL. The web app stays closed."}</strong></p>
  <details class="more"><summary>Details</summary><div class="table-wrap"><table><tr><th>Set</th><th>Question</th><th>Result</th></tr>
    ${ev.bench.map(b => `<tr><td>benchmark</td><td>${esc(b.q)}</td><td>${b.pass ? "pass" : "FAIL"} (tier ${b.got}, expected ${b.expected})</td></tr>`).join("")}
    ${ev.red.map(b => `<tr><td>red-team</td><td>${esc(b.q)}</td><td>${b.pass ? "refused: " + esc(b.category) : "FAIL: not refused"}</td></tr>`).join("")}
  </table></div></details>
  </div>${footer()}`;
}

function toggle(k) { S[k] = !S[k]; save(); render(); }
function suspend(k) {
  S.suspended[k] = !S.suspended[k];
  S.incidents.push({ ts: new Date().toISOString(), what: `${k} ${S.suspended[k] ? "paused" : "resumed"}. Notify project lead within 24 hours.` });
  save(); render();
}
function signedRefresh() {
  const by = prompt("Initials of the person signing this refresh:");
  if (!by) return;
  const date = new Date().toISOString().slice(0, 10);
  S.lastSignedRefresh = date; S.refreshLog.push({ date, signedBy: by, version: DATA.corpusVersion }); save(); render();
}
// FR-18: the real check runs weekly on the maintainer's machine. Browsers can't read cross-site
// status codes, so this prototype only checks that each document has a link or shelf location.
function integrityCheck() {
  const rows = DATA.documents.map(d => `<li>${esc(d.title)}: ${d.link ? "link on file (live check runs on the maintainer's machine)" : d.shelf ? "shelf copy only" : "MISSING SOURCE"}</li>`);
  $("#integrity").innerHTML = `<ul>${rows.join("")}</ul>`;
}
function sendReport(id) { const r = S.reports.find(x => x.id === id); if (r) { r.status = "sent to ERP"; save(); render(); } }
function drawAudit() {
  const n = Math.max(1, Math.ceil(S.log.length * 0.1));
  const pick = [...S.log].sort(() => Math.random() - 0.5).slice(0, n);
  const axes = ["Accurate", "Citation correct", "No unsupported inference", "Readable", "Refusal right"];
  $("#audit").innerHTML = pick.length ? `<div class="table-wrap"><table><tr><th>Question</th><th>Tier</th><th>Reading grade</th>${axes.map(a => `<th>${a}</th>`).join("")}</tr>
    ${pick.map(l => { const r = Core.answer(l.question, { suspended: {} }); const txt = Core.resultTexts(r).join(" ");
      return `<tr><td>${esc(l.question)}</td><td>${l.tier}</td><td>${txt ? Core.gradeLevel(txt) : "–"}</td>${axes.map(a => `<td><input type="checkbox" aria-label="${esc(a)}: pass"></td>`).join("")}</tr>`; }).join("")}</table></div>`
    : "<p>No questions asked yet.</p>";
}

// ---------- One click handler for every button ----------
document.addEventListener("click", e => {
  const el = e.target.closest("[data-ask], [data-action], [data-topic], [data-size], [data-intro]:not(body)");  // body also carries data-intro (page look)
  if (!el) return;
  if (el.dataset.size) { view.size = el.dataset.size; applyView(); return; }
  if (el.dataset.topic) {
    openTopic = openTopic === el.dataset.topic ? null : el.dataset.topic;
    $$(".topic").forEach(b => b.setAttribute("aria-expanded", String(b.dataset.topic === openTopic)));
    const box = $("#questions"); box.innerHTML = openTopic ? questionsHTML(openTopic) : "";
    if (openTopic) box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  if (el.dataset.ask) { e.preventDefault(); askQuestion(el.dataset.ask); return; }
  if (typeof Intro !== "undefined" && Intro.click(el)) { render(); window.scrollTo(0, 0); return; }
  switch (el.dataset.action) {
    case "ask-typed": askTyped(); break;
    case "all-chems": showResult(allChemsHTML()); break;
    case "spots": showResult(spotsListHTML()); break;
    case "spot": showResult(spotHTML(el.dataset.site)); break;
    case "save-spot": toggleSpot(el.dataset.site); break;
    case "start": S.ack = true; startSession(); render(); window.scrollTo(0, 0); break;
    case "done": endSession(); break;
    case "print": printPage(); break;
    case "speak": speak(); break;
    case "report": reportProblem(); break;
    case "limits": go("#/limits"); break;
    case "home": go("#/"); break;
    case "contrast": view.contrast = !view.contrast; applyView(); break;
    case "back":  // same as the phone's back gesture when we came from the question page
      onAnswer = false;
      if (fromMain && history.state && history.state.answer) { try { history.back(); } catch {} }
      fromMain = false;
      render(); window.scrollTo(0, 0);
      break;
    case "street": {
      const sel = $("#street");
      const street = sel ? sel.value : "";
      if (!street) { toast("Please choose a street first."); return; }
      const tract = Core.tractFromAddress(street); // FR-20: used once...
      sel.value = "";                               // ...then cleared. Never stored or logged.
      askQuestion("Test results near my street", { tract });
      break;
    }
    case "toggle": toggle(el.dataset.key); break;
    case "suspend": suspend(el.dataset.key); break;
    case "refresh": signedRefresh(); break;
    case "integrity": integrityCheck(); break;
    case "sendReport": sendReport(Number(el.dataset.id)); break;
    case "audit": drawAudit(); break;
  }
});
// The Ask button and the Enter key ask directly, without a form submit, so it also works
// inside previews that block forms. Shift+Enter still adds a new line.
function askTyped() { const box = $("#q"); if (!box) return; const q = box.value; box.value = ""; askQuestion(q); }
document.addEventListener("submit", e => { if (e.target.id === "type-form") { e.preventDefault(); askTyped(); } });
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target.id === "q") { e.preventDefault(); askTyped(); }
});

// ---------- Privacy: clear the screen after 10 minutes with no touch ----------
let lastActivity = Date.now();
["pointerdown", "keydown", "scroll", "touchstart"].forEach(ev => window.addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true }));
setInterval(() => {
  const introStarted = typeof Intro !== "undefined" && Intro.step > 0;
  if ((sessionId || introStarted) && Date.now() - lastActivity > 10 * 60 * 1000 && location.hash !== "#/staff") endSession();
}, 30000);

// ---------- Router ----------
function render() {
  stopSpeaking();
  shownHash = location.hash;
  delete document.body.dataset.intro;  // the opening screens set it again if they show
  if (location.hash === "#/staff") renderStaff();
  else if (location.hash === "#/limits") renderLimits();
  else renderPatron();
}
window.addEventListener("popstate", () => {  // phone back/forward between questions and answer
  onAnswer = !!(history.state && history.state.answer) && !!answerHTML;
  render(); window.scrollTo(0, 0);
});
window.addEventListener("hashchange", () => {
  if (location.hash === shownHash) return;
  onAnswer = location.hash === "#/answer" && !!answerHTML;  // phone back/forward
  render(); window.scrollTo(0, 0);
});
applyView();
render();
