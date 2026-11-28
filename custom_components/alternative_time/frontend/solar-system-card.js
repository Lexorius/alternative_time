// Alternative Time — Solar System card.
//
// A dashboard card that draws the solar system for any date between 3000 BC and
// 3000 AD. Drag to rotate, wheel or pinch to zoom. Everything is computed in the
// browser; the card writes nothing to Home Assistant.
//
// No build step and no dependencies: plain custom element, plain canvas.
import {
  BODIES,
  GENERATED,
  accuracyAt,
  bodyById,
  heliocentricPath,
  heliocentricPosition,
  moonsOf,
  nameOf,
  relativePath,
  relativePosition,
} from "./bodies.js";
import {
  J2000,
  calendarDate,
  daysInMonth,
  julianDay,
  length,
  longitudeOf,
  satellitePath,
  toTerrestrialTime,
} from "./ephemeris.js";

const TAG = "alternative-time-solar-system-card";
const YEAR_MIN = -3000;
const YEAR_MAX = 3000;
const JD_MIN = julianDay(YEAR_MIN, 1, 1);
const JD_MAX = julianDay(YEAR_MAX, 12, 31);
const COMPRESSION = 0.45;
const GROUPS = { planets: "planet", dwarfs: "dwarf", asteroids: "asteroid", moons: "moon" };
const DEFAULT_SHOW = ["planets", "ceres", "pluto", "moons"];
const SPEEDS = [0, 1 / 24, 1, 30, 365.25, 3652.5]; // days per second
const DEFAULT_VIEW = { yaw: -0.6, pitch: 1.05, zoom: 1 };
const LABEL_ORDER = { star: 0, planet: 1, dwarf: 2, moon: 3, asteroid: 4 };

const STRINGS = {
  en: {
    system: "Solar system", moonsOf: "Moons of {name}", view: "View", distances: "Distances",
    compressed: "Compressed", trueScale: "True to scale", date: "Date", day: "Day", month: "Month",
    year: "Year", yearHelp: "Year 0 is 1 BC, -1 is 2 BC. Dates before 15 October 1582 are Julian calendar dates.",
    now: "Now", timelapse: "Time-lapse",
    speeds: ["Off", "1 hour per second", "1 day per second", "1 month per second", "1 year per second", "10 years per second"],
    objects: "Objects", planets: "Planets", dwarfs: "Dwarf planets", asteroids: "Asteroids", moons: "Moons",
    zoomIn: "Zoom in", zoomOut: "Zoom out", reset: "Reset view", julian: "Julian calendar", bc: "BC",
    hint: "Click or tap the picture, then: drag to rotate · wheel or two fingers to zoom · double-click to centre",
    invalidDate: "That date does not exist. Year {min} to {max}.",
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    fromSun: "from the Sun", fromEarth: "from Earth", from: "from {name}", longitude: "ecliptic longitude",
    period: "one orbit in {days} days", au: "au", km: "km", sun: "Sun", canvas: "Solar system, drag to rotate",
    accuracy: "accurate to about {err}°", checked: "checked against NASA JPL for {from} to {to}",
    unverified: "outside the checked years {from} to {to}: position is an estimate",
    candidate: "dwarf planet candidate",
    sourcesTitle: "Orbit data: NASA/JPL — sources and accuracy",
    sourcePlanets: "Planets: NASA JPL, “Approximate Positions of the Planets” (E. M. Standish, J. G. Williams), table 2a/2b, valid 3000 BC to 3000 AD.",
    sourceSmall: "Dwarf planets and asteroids: orbits fitted to NASA JPL Horizons. Each object lists the years it was checked for and its largest error; outside those years it is drawn hollow, because the position is only an estimate.",
    sourceMoons: "Moons: circular orbits fitted to NASA JPL Horizons for 1900 to 2100. Earth’s Moon: Jean Meeus, “Astronomical Algorithms” (leading terms of ELP-2000/82).",
    sourceNotes: "Dates before 15 October 1582 are read as Julian calendar dates. Sizes are not to scale. Data retrieved from JPL on {date}.",
  },
  de: {
    system: "Sonnensystem", moonsOf: "Monde von {name}", view: "Ansicht", distances: "Abstände",
    compressed: "Gestaucht", trueScale: "Maßstabsgetreu", date: "Datum", day: "Tag", month: "Monat",
    year: "Jahr", yearHelp: "Jahr 0 ist 1 v. Chr., -1 ist 2 v. Chr. Daten vor dem 15. Oktober 1582 gelten als julianischer Kalender.",
    now: "Jetzt", timelapse: "Zeitraffer",
    speeds: ["Aus", "1 Stunde pro Sekunde", "1 Tag pro Sekunde", "1 Monat pro Sekunde", "1 Jahr pro Sekunde", "10 Jahre pro Sekunde"],
    objects: "Objekte", planets: "Planeten", dwarfs: "Zwergplaneten", asteroids: "Asteroiden", moons: "Monde",
    zoomIn: "Vergrößern", zoomOut: "Verkleinern", reset: "Ansicht zurücksetzen", julian: "julianischer Kalender", bc: "v. Chr.",
    hint: "Bild anklicken oder antippen, dann: Ziehen dreht · Mausrad oder zwei Finger zoomen · Doppelklick zentriert",
    invalidDate: "Dieses Datum gibt es nicht. Jahr {min} bis {max}.",
    months: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
    fromSun: "von der Sonne", fromEarth: "von der Erde", from: "von {name}", longitude: "ekliptikale Länge",
    period: "ein Umlauf in {days} Tagen", au: "AE", km: "km", sun: "Sonne", canvas: "Sonnensystem, zum Drehen ziehen",
    accuracy: "auf etwa {err}° genau", checked: "geprüft gegen NASA JPL für {from} bis {to}",
    unverified: "außerhalb der geprüften Jahre {from} bis {to}: Position ist geschätzt",
    candidate: "Zwergplaneten-Kandidat",
    sourcesTitle: "Bahndaten: NASA/JPL — Quellen und Genauigkeit",
    sourcePlanets: "Planeten: NASA JPL, „Approximate Positions of the Planets“ (E. M. Standish, J. G. Williams), Tabelle 2a/2b, gültig 3000 v. Chr. bis 3000 n. Chr.",
    sourceSmall: "Zwergplaneten und Asteroiden: Bahnen an NASA JPL Horizons angepasst. Bei jedem Objekt stehen die geprüften Jahre und der größte Fehler; außerhalb dieser Jahre wird es hohl gezeichnet, weil die Position nur geschätzt ist.",
    sourceMoons: "Monde: Kreisbahnen, an NASA JPL Horizons für 1900 bis 2100 angepasst. Erdmond: Jean Meeus, „Astronomical Algorithms“ (führende Terme der ELP-2000/82).",
    sourceNotes: "Daten vor dem 15. Oktober 1582 gelten als julianischer Kalender. Größen sind nicht maßstäblich. Daten beim JPL abgerufen am {date}.",
  },
};

const STYLE = `
  /* Lines and control outlines are derived from the text colour. Themes may set
     --divider-color to transparent, and then nothing would look like a button. */
  :host { display: block; --at-line: rgba(127, 127, 127, 0.25); --at-outline: rgba(127, 127, 127, 0.55);
          --at-fill: rgba(127, 127, 127, 0.12); }
  @supports (color: color-mix(in srgb, red 50%, blue)) {
    :host { --at-line: color-mix(in srgb, var(--primary-text-color) 14%, transparent);
            --at-outline: color-mix(in srgb, var(--primary-text-color) 34%, transparent);
            --at-fill: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
  }
  ha-card { display: block; overflow: hidden; }
  .title { padding: 12px 16px 0; font-size: 1.15em; font-weight: 500; color: var(--primary-text-color); }
  .stage { position: relative; }
  /* Until the card is clicked or tapped, a swipe or the wheel scrolls the page. */
  canvas { display: block; width: 100%; touch-action: pan-y; cursor: grab; outline: none; }
  canvas.armed { touch-action: none; box-shadow: inset 0 0 0 2px var(--at-outline); }
  .hud { position: absolute; left: 16px; top: 10px; font-size: 12px; color: var(--secondary-text-color); pointer-events: none; }
  .hud b { display: block; font-size: 14px; font-weight: 500; color: var(--primary-text-color); }
  .bar { display: flex; flex-wrap: wrap; gap: 8px 10px; align-items: center; padding: 10px 16px;
         font-size: 13px; color: var(--secondary-text-color); border-top: 1px solid var(--at-line); }
  .bar label { display: inline-flex; align-items: center; gap: 6px; }
  select, input, button { font: inherit; color: var(--primary-text-color); background: var(--at-fill);
         border: 1px solid var(--at-outline); border-radius: 8px; padding: 0 8px; height: 32px; box-sizing: border-box;
         max-width: 100%; }
  select option { color: #000; background: #fff; }
  button { cursor: pointer; min-width: 32px; }
  button:hover, select:hover, input:hover { border-color: var(--primary-text-color); }
  button[aria-pressed="true"] { border-color: var(--primary-color); color: var(--primary-color); }
  input.d { width: 3.6em; } input.y { width: 5.4em; }
  .error { flex-basis: 100%; color: var(--error-color, #db4437); }
  .panel { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 4px 12px;
           padding: 8px 16px 12px; font-size: 13px; border-top: 1px solid var(--at-line); color: var(--primary-text-color); }
  .panel[hidden], .error[hidden], .bar label[hidden] { display: none; }
  .group { grid-column: 1 / -1; margin-top: 6px; font-weight: 500; }
  .group button { height: 26px; font-weight: 500; }
  .item { display: flex; align-items: center; gap: 6px; cursor: pointer; }
  .item input { height: auto; }
  .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; border: 1px solid var(--at-outline); }
  .info { padding: 8px 16px; font-size: 13px; min-height: 1.4em; color: var(--primary-text-color);
          border-top: 1px solid var(--at-line); }
  .info span { color: var(--secondary-text-color); }
  details { padding: 8px 16px 14px; font-size: 12px; color: var(--secondary-text-color); border-top: 1px solid var(--at-line); }
  summary { cursor: pointer; }
  details p { margin: 6px 0 0; }
  a { color: var(--primary-color); }
`;

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nowJd = () => Date.now() / 86400000 + 2440587.5;
const yearOf = (jd) => 2000 + (jd - J2000) / 365.25;

function squash(v) {
  const r = length(v);
  if (r === 0) return v;
  const f = Math.pow(r, COMPRESSION) / r;
  return [v[0] * f, v[1] * f, v[2] * f];
}

class AlternativeTimeSolarSystemCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._language = "en";
    this._state = null;
    this._hits = [];
    this._pointers = new Map();
    this._frame = 0;
    this._lastTick = 0;
    this._lastSync = 0;
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    this._config = config || {};
    const stored = this._load();
    const shown = new Set();
    for (const entry of stored.shown || this._config.show || DEFAULT_SHOW) {
      if (GROUPS[entry]) BODIES.filter((b) => b.kind === GROUPS[entry]).forEach((b) => shown.add(b.id));
      else if (bodyById(entry)) shown.add(entry);
    }
    let jdUT = nowJd();
    let live = true;
    const match = /^(-?\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(String(this._config.date || ""));
    if (match) {
      jdUT = julianDay(Number(match[1]), Number(match[2]), Number(match[3]) + 0.5);
      live = false;
    }
    const view = stored.view || this._config.view;
    this._state = {
      ...DEFAULT_VIEW,
      view: view && moonsOf(view).length ? view : "sun",
      centre: "sun",
      compressed: (stored.scale || this._config.scale) !== "true",
      shown,
      jdUT,
      live,
      speed: 0,
      selected: null,
      panel: false,
    };
    this._build();
  }

  set hass(hass) {
    const code = (hass && ((hass.locale && hass.locale.language) || hass.language)) || navigator.language || "en";
    const language = String(code).toLowerCase().startsWith("de") ? "de" : "en";
    if (language !== this._language) {
      this._language = language;
      if (this._state) this._build();
    }
  }

  getCardSize() {
    return Math.round(((Number(this._config.height) || 420) + 120) / 50);
  }

  connectedCallback() {
    this._observer = new ResizeObserver(() => this._invalidate());
    if (this._canvas) this._observer.observe(this._canvas);
    this._liveTimer = setInterval(() => this._state && this._state.live && this._invalidate(), 60000);
    this._invalidate();
  }

  disconnectedCallback() {
    if (this._observer) this._observer.disconnect();
    clearInterval(this._liveTimer);
    cancelAnimationFrame(this._frame);
    this._frame = 0;
  }

  // ------------------------------------------------------------------ storage
  _storageKey() {
    return `alternative-time-solar-system:${this._config.title || "default"}`;
  }

  // What the user ticked is remembered per browser — until the card's own
  // settings change, then the YAML wins again.
  _configSignature() {
    return JSON.stringify([this._config.show || null, this._config.view || null, this._config.scale || null]);
  }

  _load() {
    try {
      const stored = JSON.parse(localStorage.getItem(this._storageKey()) || "{}") || {};
      return stored.config === this._configSignature() ? stored : {};
    } catch (err) {
      return {};
    }
  }

  _save() {
    const s = this._state;
    try {
      localStorage.setItem(this._storageKey(), JSON.stringify({
        config: this._configSignature(), shown: [...s.shown], view: s.view,
        scale: s.compressed ? "compressed" : "true",
      }));
    } catch (err) {
      // private mode or blocked storage: the selection just is not remembered
    }
  }

  // ---------------------------------------------------------------------- DOM
  _t(key) {
    return STRINGS[this._language][key];
  }

  _build() {
    const s = this._state;
    const t = (key) => escapeHtml(this._t(key));
    const name = (body) => escapeHtml(nameOf(body, this._language));
    const height = Math.max(200, Number(this._config.height) || 420);
    this._fixedHeight = Boolean(Number(this._config.height));
    const views = ["sun", ...BODIES.filter((b) => moonsOf(b.id).length).map((b) => b.id)];
    const viewOptions = views.map((id) => {
      const label = id === "sun" ? this._t("system") : fill(this._t("moonsOf"), { name: nameOf(bodyById(id), this._language) });
      return `<option value="${id}">${escapeHtml(label)}</option>`;
    }).join("");
    const speedOptions = this._t("speeds").map((label, n) => `<option value="${n}">${escapeHtml(label)}</option>`).join("");

    const item = (body) => {
      const accuracy = body.accuracy;
      const tip = accuracy
        ? `${fill(this._t("checked"), { from: accuracy.valid[0], to: accuracy.valid[1] })}, ${fill(this._t("accuracy"), { err: this._number(accuracy.err, 1) })}`
        : "";
      return `<label class="item" title="${escapeHtml(tip)}"><input type="checkbox" data-body="${body.id}">` +
        `<span class="dot" style="background:${body.color}"></span>${name(body)}</label>`;
    };
    const group = (key, bodies, label) =>
      `<div class="group"><button type="button" data-group="${key}">${escapeHtml(label)}</button></div>` + bodies.map(item).join("");
    let panel = "";
    for (const key of ["planets", "dwarfs", "asteroids"]) {
      panel += group(key, BODIES.filter((b) => b.kind === GROUPS[key]), this._t(key));
    }
    for (const id of views.slice(1)) {
      panel += group(`moons:${id}`, moonsOf(id), fill(this._t("moonsOf"), { name: nameOf(bodyById(id), this._language) }));
    }

    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <ha-card>
        ${this._config.title ? `<div class="title">${escapeHtml(this._config.title)}</div>` : ""}
        <div class="stage">
          <canvas tabindex="0" role="img" aria-label="${t("canvas")}" style="height:${height}px"></canvas>
          <div class="hud"><b id="when"></b><span id="what"></span></div>
        </div>
        <div class="bar">
          <button type="button" id="out" aria-label="${t("zoomOut")}" title="${t("zoomOut")}">−</button>
          <button type="button" id="in" aria-label="${t("zoomIn")}" title="${t("zoomIn")}">+</button>
          <button type="button" id="reset" title="${t("reset")}" aria-label="${t("reset")}">⟲</button>
          <label>${t("view")} <select id="view">${viewOptions}</select></label>
          <label id="scaleLabel">${t("distances")} <select id="scale">
            <option value="compressed">${t("compressed")}</option><option value="true">${t("trueScale")}</option>
          </select></label>
          <label title="${t("yearHelp")}">${t("date")}
            <input class="d" id="day" type="number" min="1" max="31" aria-label="${t("day")}">
            <input class="d" id="month" type="number" min="1" max="12" aria-label="${t("month")}">
            <input class="y" id="year" type="number" min="${YEAR_MIN}" max="${YEAR_MAX}" aria-label="${t("year")}">
          </label>
          <button type="button" id="now">${t("now")}</button>
          <label>${t("timelapse")} <select id="speed">${speedOptions}</select></label>
          <button type="button" id="objects" aria-pressed="false">${t("objects")}</button>
          <div class="error" id="error" role="alert" hidden></div>
        </div>
        <div class="panel" id="panel" hidden>${panel}</div>
        <div class="info" id="info"></div>
        <details>
          <summary>${t("sourcesTitle")}</summary>
          <p>${t("sourcePlanets")} <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html" target="_blank" rel="noreferrer noopener">ssd.jpl.nasa.gov/planets/approx_pos.html</a></p>
          <p>${t("sourceSmall")} <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noreferrer noopener">ssd.jpl.nasa.gov/horizons</a></p>
          <p>${t("sourceMoons")}</p>
          <p>${escapeHtml(fill(this._t("sourceNotes"), { date: GENERATED }))}</p>
        </details>
      </ha-card>`;

    const $ = (id) => this.shadowRoot.getElementById(id);
    this._el = {
      when: $("when"), what: $("what"), view: $("view"), scale: $("scale"), day: $("day"), month: $("month"),
      year: $("year"), speed: $("speed"), scaleLabel: $("scaleLabel"), objects: $("objects"), panel: $("panel"), info: $("info"), error: $("error"),
      bar: this.shadowRoot.querySelector(".bar"),
    };
    this._canvas = this.shadowRoot.querySelector("canvas");
    this._ctx = this._canvas.getContext("2d");
    if (this._observer) {
      this._observer.disconnect();
      this._observer.observe(this._canvas);
    }

    $("in").addEventListener("click", () => this._zoom(1.4));
    $("out").addEventListener("click", () => this._zoom(1 / 1.4));
    $("reset").addEventListener("click", () => {
      Object.assign(s, DEFAULT_VIEW, { centre: "sun" });
      this._invalidate();
    });
    this._el.view.addEventListener("change", () => this._setView(this._el.view.value));
    this._el.scale.addEventListener("change", () => {
      s.compressed = this._el.scale.value === "compressed";
      this._save();
      this._invalidate();
    });
    for (const key of ["day", "month", "year"]) this._el[key].addEventListener("change", () => this._dateEntered());
    $("now").addEventListener("click", () => {
      s.live = true;
      s.speed = 0;
      s.jdUT = nowJd();
      this._el.speed.value = "0";
      this._syncDate(true);
      this._invalidate();
    });
    this._el.speed.addEventListener("change", () => {
      s.speed = SPEEDS[Number(this._el.speed.value)] || 0;
      if (s.speed) s.live = false;
      this._lastTick = 0;
      this._invalidate();
    });
    this._el.objects.addEventListener("click", () => {
      s.panel = !s.panel;
      this._el.panel.hidden = !s.panel;
      this._el.objects.setAttribute("aria-pressed", String(s.panel));
    });
    this._el.panel.addEventListener("change", (event) => {
      const id = event.target.dataset.body;
      if (!id) return;
      if (event.target.checked) s.shown.add(id);
      else s.shown.delete(id);
      this._save();
      this._invalidate();
    });
    this._el.panel.addEventListener("click", (event) => {
      const key = event.target.dataset.group;
      if (!key) return;
      const bodies = key.startsWith("moons:") ? moonsOf(key.slice(6)) : BODIES.filter((b) => b.kind === GROUPS[key]);
      const all = bodies.every((b) => s.shown.has(b.id));
      bodies.forEach((b) => (all ? s.shown.delete(b.id) : s.shown.add(b.id)));
      this._syncPanel();
      this._save();
      this._invalidate();
    });
    this._bindCanvas();

    this._el.view.value = s.view;
    this._el.scale.value = s.compressed ? "compressed" : "true";
    this._el.scaleLabel.hidden = s.view !== "sun";
    this._el.speed.value = String(Math.max(0, SPEEDS.indexOf(s.speed)));
    this._el.panel.hidden = !s.panel;
    this._el.objects.setAttribute("aria-pressed", String(s.panel));
    this._syncPanel();
    this._syncDate(true);
    this._invalidate();
  }

  _syncPanel() {
    for (const box of this._el.panel.querySelectorAll("input[data-body]")) {
      box.checked = this._state.shown.has(box.dataset.body);
    }
  }

  _syncDate(force) {
    const active = this.shadowRoot.activeElement;
    if (!force && (active === this._el.day || active === this._el.month || active === this._el.year)) return;
    const date = calendarDate(this._state.jdUT);
    this._el.day.value = Math.floor(date.day);
    this._el.month.value = date.month;
    this._el.year.value = date.year;
    this._el.error.hidden = true;
  }

  _dateEntered() {
    const s = this._state;
    const day = Number(this._el.day.value);
    const month = Number(this._el.month.value);
    const year = Number(this._el.year.value);
    const valid = [day, month, year].every(Number.isInteger) && year >= YEAR_MIN && year <= YEAR_MAX &&
      month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
    if (!valid) {
      this._el.error.textContent = fill(this._t("invalidDate"), { min: YEAR_MIN, max: YEAR_MAX });
      this._el.error.hidden = false;
      return;
    }
    this._el.error.hidden = true;
    s.jdUT = julianDay(year, month, day + 0.5);
    s.live = false;
    this._invalidate();
  }

  _setView(view) {
    const s = this._state;
    s.view = view === "sun" || moonsOf(view).length ? view : "sun";
    s.centre = "sun";
    s.zoom = 1;
    s.selected = null;
    this._el.view.value = s.view;
    this._el.scaleLabel.hidden = s.view !== "sun";
    this._save();
    this._invalidate();
  }

  _zoom(factor) {
    const s = this._state;
    const zoom = Math.min(5000, Math.max(0.4, s.zoom * factor));
    const changed = zoom !== s.zoom;
    s.zoom = zoom;
    this._invalidate();
    return changed;
  }

  // -------------------------------------------------------------- interaction
  _bindCanvas() {
    const canvas = this._canvas;
    const s = this._state;
    let moved = 0;
    let pinch = null;
    let lastTap = { time: 0, id: null };

    // "Armed" = the user clicked or tapped the picture. Only then the wheel zooms
    // and a vertical swipe tilts; before that both scroll the dashboard as usual.
    const arm = (on) => canvas.classList.toggle("armed", on);
    canvas.addEventListener("blur", () => arm(false));
    canvas.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" && !this._pointers.size) arm(false);
    });

    canvas.addEventListener("pointerdown", (event) => {
      arm(true);
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      this._pointers.set(event.pointerId, [event.clientX, event.clientY]);
      moved = 0;
      if (this._pointers.size === 2) {
        const [a, b] = [...this._pointers.values()];
        pinch = { distance: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, zoom: s.zoom };
      }
      canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (event) => {
      const previous = this._pointers.get(event.pointerId);
      if (!previous) return;
      this._pointers.set(event.pointerId, [event.clientX, event.clientY]);
      if (this._pointers.size === 2 && pinch) {
        const [a, b] = [...this._pointers.values()];
        s.zoom = Math.min(5000, Math.max(0.4, pinch.zoom * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.distance)));
        moved = 99;
      } else if (this._pointers.size === 1) {
        const dx = event.clientX - previous[0];
        const dy = event.clientY - previous[1];
        moved += Math.abs(dx) + Math.abs(dy);
        s.yaw += dx * 0.008;
        s.pitch = Math.min(1.5533, Math.max(0, s.pitch - dy * 0.008));
      }
      this._invalidate();
    });
    const release = (event) => {
      if (!this._pointers.has(event.pointerId)) return;
      this._pointers.delete(event.pointerId);
      if (this._pointers.size < 2) pinch = null;
      if (this._pointers.size === 0) canvas.style.cursor = "grab";
      if (event.type !== "pointerup" || moved > 6 || this._pointers.size) return;
      const box = canvas.getBoundingClientRect();
      const id = this._hit(event.clientX - box.left, event.clientY - box.top);
      const time = performance.now();
      if (time - lastTap.time < 400 && lastTap.id === id) {
        this._activate(id);
        lastTap = { time: 0, id: null };
      } else {
        s.selected = id;
        lastTap = { time, id };
        this._invalidate();
      }
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("wheel", (event) => {
      if (!canvas.classList.contains("armed")) return;
      if (this._zoom(Math.exp(-event.deltaY * 0.0015))) event.preventDefault();
    }, { passive: false });
    canvas.addEventListener("keydown", (event) => {
      const keys = {
        ArrowLeft: () => (s.yaw -= 0.1), ArrowRight: () => (s.yaw += 0.1),
        ArrowUp: () => (s.pitch = Math.max(0, s.pitch - 0.1)), ArrowDown: () => (s.pitch = Math.min(1.5533, s.pitch + 0.1)),
        "+": () => this._zoom(1.4), "=": () => this._zoom(1.4), "-": () => this._zoom(1 / 1.4),
      };
      if (!keys[event.key]) return;
      keys[event.key]();
      event.preventDefault();
      this._invalidate();
    });
  }

  _hit(x, y) {
    let best = null;
    let bestDistance = 16;
    for (const hit of this._hits) {
      const distance = Math.hypot(hit.x - x, hit.y - y) - hit.r;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = hit.id;
      }
    }
    return best;
  }

  // Double-click: open a planet's moons, or centre the view on the object.
  _activate(id) {
    const s = this._state;
    if (s.view === "sun" && id && moonsOf(id).length) {
      this._setView(id);
      return;
    }
    if (s.view === "sun") s.centre = id || "sun";
    s.selected = id;
    this._invalidate();
  }

  // ------------------------------------------------------------------ drawing
  _invalidate() {
    if (!this._frame && this.isConnected && this._state) {
      this._frame = requestAnimationFrame((time) => this._tick(time));
    }
  }

  _tick(time) {
    this._frame = 0;
    const s = this._state;
    if (s.live) s.jdUT = nowJd();
    if (s.speed) {
      const elapsed = this._lastTick ? Math.min(0.25, (time - this._lastTick) / 1000) : 0;
      s.jdUT = Math.min(JD_MAX, Math.max(JD_MIN, s.jdUT + elapsed * s.speed));
      if (s.jdUT === JD_MAX || s.jdUT === JD_MIN) {
        s.speed = 0;
        this._el.speed.value = "0";
      }
    }
    this._lastTick = s.speed ? time : 0;
    if (time - this._lastSync > 250) {
      this._syncDate(false);
      this._lastSync = time;
    }
    this._draw();
    if (s.speed) this._invalidate();
  }

  _number(value, digits) {
    return Number(value).toLocaleString(this._language, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  }

  _dateText(jdUT) {
    const date = calendarDate(jdUT);
    const year = date.year > 0 ? String(date.year) : `${1 - date.year} ${this._t("bc")}`;
    const months = this._t("months");
    const text = this._language === "de"
      ? `${Math.floor(date.day)}. ${months[date.month - 1]} ${year}`
      : `${Math.floor(date.day)} ${months[date.month - 1]} ${year}`;
    return date.gregorian ? text : `${text} (${this._t("julian")})`;
  }

  _scene(jd) {
    const s = this._state;
    const year = yearOf(jd);
    const items = [];
    const paths = [];
    let radius;
    if (s.view === "sun") {
      const shape = s.compressed ? squash : (v) => v;
      const centre = shape(heliocentricPosition(bodyById(s.centre) || bodyById("sun"), jd));
      const place = (v) => {
        const p = shape(v);
        return [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]];
      };
      let far = 1.6;
      for (const body of BODIES) {
        if (body.kind === "moon" || (body.kind !== "star" && !s.shown.has(body.id))) continue;
        const position = heliocentricPosition(body, jd);
        const uncertain = !accuracyAt(body, year).verified;
        const p = place(position);
        // "foot": the point straight below (or above) the body in the plane of Earth's orbit
        items.push({ body, p, foot: [p[0], p[1], -centre[2]], uncertain, size: body.size });
        if (body.el) {
          far = Math.max(far, body.el[0] * (1 + body.el[2]));
          paths.push({ color: body.color, uncertain, points: heliocentricPath(body, jd).map(place) });
        }
      }
      radius = s.compressed ? Math.pow(far, COMPRESSION) : far;
    } else {
      const planet = bodyById(s.view);
      const moons = moonsOf(planet.id);
      radius = 1.15 * Math.max(...moons.map((m) => (m.orbit ? m.orbit.a : 405500)));
      items.push({ body: planet, p: [0, 0, 0], km: planet.radius });
      if (planet.ring) {
        const plane = bodyById(planet.ring[2]).orbit;
        for (const r of planet.ring.slice(0, 2)) {
          paths.push({ color: planet.color, points: satellitePath({ ...plane, a: r }) });
        }
      }
      for (const moon of moons) {
        if (!s.shown.has(moon.id)) continue;
        const uncertain = !accuracyAt(moon, year).verified;
        items.push({ body: moon, p: relativePosition(moon, jd), uncertain, size: moon.size });
        paths.push({ color: moon.color, uncertain, points: relativePath(moon, jd) });
      }
      const toSun = heliocentricPosition(planet, jd).map((c) => -c);
      items.sunDirection = toSun.map((c) => c / length(toSun));
    }
    return { items, paths, radius };
  }

  _draw() {
    const s = this._state;
    const canvas = this._canvas;
    const ctx = this._ctx;
    const width = canvas.clientWidth;
    if (!width) return;
    if (!this._fixedHeight) {
      // A narrow card (phone, sidebar column) gets a lower picture: the system
      // is drawn at a slant and needs less height than width.
      const wanted = `${Math.round(Math.min(420, Math.max(240, width * 0.85)))}px`;
      if (canvas.style.height !== wanted) canvas.style.height = wanted;
    }
    const height = canvas.clientHeight;
    if (!height) return;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const textColor = getComputedStyle(this._el.info).color;
    const mutedColor = getComputedStyle(this._el.bar).color;
    ctx.font = `12px ${getComputedStyle(this).fontFamily || "sans-serif"}`;

    const jd = toTerrestrialTime(s.jdUT);
    const { items, paths, radius } = this._scene(jd);
    // Fit the widest orbit to the card. A wide card may use more than its height:
    // seen at a slant, the orbits are much flatter than they are wide.
    const scale = (Math.min(width, height * 1.6) / 2 / radius) * 0.92 * s.zoom;
    const cx = width / 2, cy = height / 2;
    const cosYaw = Math.cos(s.yaw), sinYaw = Math.sin(s.yaw), cosPitch = Math.cos(s.pitch), sinPitch = Math.sin(s.pitch);
    const project = (v) => {
      const x = v[0] * cosYaw - v[1] * sinYaw;
      const y = v[0] * sinYaw + v[1] * cosYaw;
      return [cx + x * scale, cy - (y * cosPitch + v[2] * sinPitch) * scale, v[2] * cosPitch - y * sinPitch];
    };

    ctx.lineWidth = 1;
    for (const path of paths) {
      ctx.beginPath();
      path.points.forEach((point, n) => {
        const q = project(point);
        if (n) ctx.lineTo(q[0], q[1]);
        else ctx.moveTo(q[0], q[1]);
      });
      ctx.setLineDash(path.uncertain ? [3, 4] : []);
      ctx.strokeStyle = path.color;
      ctx.globalAlpha = 0.55;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    if (items.sunDirection) {
      const q = project(items.sunDirection.map((c) => c * 1e9));
      const dx = q[0] - cx, dy = q[1] - cy;
      const d = Math.hypot(dx, dy) || 1;
      const edge = Math.min(width, height) / 2 - 22;
      const ax = cx + (dx / d) * edge, ay = cy + (dy / d) * edge;
      ctx.strokeStyle = "#F5B301";
      ctx.fillStyle = mutedColor;
      ctx.beginPath();
      ctx.moveTo(ax - (dx / d) * 14, ay - (dy / d) * 14);
      ctx.lineTo(ax, ay);
      ctx.lineTo(ax - (dx / d) * 6 - (dy / d) * 4, ay - (dy / d) * 6 + (dx / d) * 4);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - (dx / d) * 6 + (dy / d) * 4, ay - (dy / d) * 6 - (dx / d) * 4);
      ctx.stroke();
      ctx.fillText(this._t("sun"), ax - (dx / d) * 18 - 14, ay - (dy / d) * 18 + 4);
    }

    const drawn = items.map((item) => ({ ...item, q: project(item.p), r: item.km ? Math.max(4, item.km * scale) : item.size }));
    drawn.sort((a, b) => a.q[2] - b.q[2]);
    this._hits = [];
    for (const item of drawn) {
      const [x, y] = item.q;
      if (item.foot) {
        const foot = project(item.foot);
        if (Math.abs(foot[1] - y) > 2) {
          ctx.beginPath();
          ctx.moveTo(foot[0], foot[1]);
          ctx.lineTo(x, y);
          ctx.strokeStyle = mutedColor;
          ctx.globalAlpha = item.body.id === s.selected ? 0.8 : 0.3;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      if (item.body.id === "saturn" && !item.km) {
        ctx.beginPath();
        ctx.ellipse(x, y, item.r * 1.9, Math.max(0.5, item.r * 1.9 * Math.abs(cosPitch)), 0, 0, 2 * Math.PI);
        ctx.strokeStyle = item.body.color;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, item.r, 0, 2 * Math.PI);
      if (item.uncertain) {
        ctx.strokeStyle = item.body.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.lineWidth = 1;
      } else {
        ctx.fillStyle = item.body.color;
        ctx.fill();
        ctx.strokeStyle = mutedColor;
        ctx.globalAlpha = 0.35;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (item.body.id === s.selected) {
        ctx.beginPath();
        ctx.arc(x, y, item.r + 4, 0, 2 * Math.PI);
        ctx.strokeStyle = textColor;
        ctx.stroke();
      }
      if (x > -20 && x < width + 20 && y > -20 && y < height + 20) this._hits.push({ id: item.body.id, x, y, r: item.r });
    }

    // Labels: most important first, skip the ones that would overlap.
    const boxes = [];
    const ordered = [...drawn].sort((a, b) =>
      (b.body.id === s.selected) - (a.body.id === s.selected) || LABEL_ORDER[a.body.kind] - LABEL_ORDER[b.body.kind] || b.r - a.r);
    for (const item of ordered) {
      const label = nameOf(item.body, this._language);
      const box = { x: item.q[0] + item.r + 5, y: item.q[1] - 7, w: ctx.measureText(label).width, h: 14 };
      // near the right edge the name goes to the left of the dot instead of being cut off
      if (box.x + box.w > width - 4 && item.q[0] - item.r - 5 - box.w > 0) box.x = item.q[0] - item.r - 5 - box.w;
      if (box.x > width || box.x + box.w < 0 || box.y > height || box.y + box.h < 0) continue;
      if (boxes.some((o) => box.x < o.x + o.w + 2 && o.x < box.x + box.w + 2 && box.y < o.y + o.h && o.y < box.y + box.h)) continue;
      boxes.push(box);
      ctx.fillStyle = item.body.id === s.selected ? textColor : mutedColor;
      ctx.fillText(label, box.x, box.y + 11);
    }

    this._el.when.textContent = this._dateText(s.jdUT);
    this._el.what.textContent = s.view === "sun"
      ? `${this._t("system")} · ${this._t(s.compressed ? "compressed" : "trueScale").toLowerCase()}`
      : fill(this._t("moonsOf"), { name: nameOf(bodyById(s.view), this._language) });
    this._el.info.innerHTML = this._infoHtml(jd);
  }

  _infoHtml(jd) {
    const s = this._state;
    const body = s.selected && bodyById(s.selected);
    if (!body) return `<span>${escapeHtml(this._t("hint"))}</span>`;
    const parts = [];
    if (body.kind === "moon") {
      const parent = bodyById(body.parent);
      parts.push(`${this._number(length(relativePosition(body, jd)), 0)} ${this._t("km")} ${fill(this._t("from"), { name: nameOf(parent, this._language) })}`);
      const days = body.orbit ? 360 / Math.abs(body.orbit.n) : 27.321662;
      parts.push(fill(this._t("period"), { days: this._number(days, 2) }));
    } else if (body.kind !== "star") {
      const position = heliocentricPosition(body, jd);
      const earth = heliocentricPosition(bodyById("earth"), jd);
      parts.push(`${this._number(length(position), 3)} ${this._t("au")} ${this._t("fromSun")}`);
      if (body.id !== "earth") {
        const gap = length([position[0] - earth[0], position[1] - earth[1], position[2] - earth[2]]);
        parts.push(`${this._number(gap, 3)} ${this._t("au")} ${this._t("fromEarth")}`);
      }
      parts.push(`${this._t("longitude")} ${this._number(longitudeOf(position), 1)}°`);
    }
    if (body.candidate) parts.push(this._t("candidate"));
    const accuracy = accuracyAt(body, yearOf(jd));
    if (accuracy.valid) {
      parts.push(accuracy.verified
        ? fill(this._t("accuracy"), { err: this._number(accuracy.err, 1) })
        : fill(this._t("unverified"), { from: accuracy.valid[0], to: accuracy.valid[1] }));
    }
    const title = body.number ? `(${body.number}) ${nameOf(body, this._language)}` : nameOf(body, this._language);
    return `${escapeHtml(title)} <span>— ${escapeHtml(parts.join(" · "))}</span>`;
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, AlternativeTimeSolarSystemCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: TAG,
    name: "Alternative Time: Solar System",
    description: "The solar system for any date: rotate, zoom, planets, dwarf planets, asteroids and moons.",
    preview: true,
  });
}
