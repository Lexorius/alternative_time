// The bodies the Solar System card knows: names, looks, and where each one is.
// The orbital numbers live in bodies-data.js (generated from NASA JPL data).
import { GENERATED, MOONS, PLANETS, SMALL_BODIES } from "./bodies-data.js";
import {
  AU_KM,
  earthFromBarycentre,
  heliocentric,
  moonGeocentric,
  moonPath,
  orbitPath,
  satellite,
  satellitePath,
} from "./ephemeris.js";

export { GENERATED };

// Largest error measured against JPL Horizons (tests_js/), in degrees.
const PLANET_ACCURACY = { valid: [-3000, 3000], err: 0.4 };
const LUNA_ACCURACY = { valid: [-3000, 3000], err: 0.1 };

const KINDS = { planet: PLANETS, dwarf: SMALL_BODIES, asteroid: SMALL_BODIES };

// id, kind, colour, dot size in px, English name, German name (if different), extras
const TABLE = [
  ["sun", "star", "#F5B301", 9, "Sun", "Sonne", { radius: 695700 }],
  ["mercury", "planet", "#8C7853", 3, "Mercury", "Merkur", { radius: 2440 }],
  ["venus", "planet", "#FFC649", 4, "Venus", null, { radius: 6052 }],
  ["earth", "planet", "#4A90E2", 4.5, "Earth", "Erde", { radius: 6371 }],
  ["mars", "planet", "#CD5C5C", 3.5, "Mars", null, { radius: 3390 }],
  ["jupiter", "planet", "#DAA520", 8, "Jupiter", null, { radius: 69911 }],
  ["saturn", "planet", "#F4A460", 7, "Saturn", null, { radius: 58232, ring: [92000, 137000, "tethys"] }],
  ["uranus", "planet", "#4FD0E2", 6, "Uranus", null, { radius: 25362 }],
  ["neptune", "planet", "#4169E1", 6, "Neptune", "Neptun", { radius: 24622 }],

  ["ceres", "dwarf", "#9AA0A6", 2.5, "Ceres", null, { number: 1 }],
  ["pluto", "dwarf", "#B8977E", 3, "Pluto", null, { number: 134340, radius: 1188 }],
  ["haumea", "dwarf", "#A9BCC9", 2.5, "Haumea", null, { number: 136108 }],
  ["makemake", "dwarf", "#C28F6B", 2.5, "Makemake", null, { number: 136472 }],
  ["eris", "dwarf", "#B9B9C6", 2.5, "Eris", null, { number: 136199 }],
  ["gonggong", "dwarf", "#B5654A", 2.5, "Gonggong", null, { number: 225088, candidate: true }],
  ["quaoar", "dwarf", "#A9745B", 2.5, "Quaoar", null, { number: 50000, candidate: true }],
  ["sedna", "dwarf", "#C0442B", 2.5, "Sedna", null, { number: 90377, candidate: true }],
  ["orcus", "dwarf", "#8E9AAF", 2.5, "Orcus", null, { number: 90482, candidate: true }],

  ["vesta", "asteroid", "#B5AC9B", 2, "Vesta", null, { number: 4 }],
  ["pallas", "asteroid", "#8FA3B0", 2, "Pallas", null, { number: 2 }],
  ["juno", "asteroid", "#B7A58B", 2, "Juno", null, { number: 3 }],
  ["hygiea", "asteroid", "#6F7B85", 2, "Hygiea", null, { number: 10 }],
  ["psyche", "asteroid", "#A8A29E", 2, "Psyche", null, { number: 16 }],
  ["eros", "asteroid", "#C2A27C", 2, "Eros", null, { number: 433 }],
  ["ida", "asteroid", "#9C8F86", 2, "Ida", null, { number: 243 }],
  ["gaspra", "asteroid", "#A39382", 2, "Gaspra", null, { number: 951 }],
  ["chiron", "asteroid", "#7FA6A0", 2, "Chiron", null, { number: 2060 }],
  ["itokawa", "asteroid", "#B49B7E", 2, "Itokawa", null, { number: 25143 }],
  ["bennu", "asteroid", "#6B7280", 2, "Bennu", null, { number: 101955 }],
  ["ryugu", "asteroid", "#5F6B6B", 2, "Ryugu", null, { number: 162173 }],
  ["apophis", "asteroid", "#D97757", 2, "Apophis", null, { number: 99942 }],

  ["moon", "moon", "#B9B9B9", 3, "Moon", "Mond", { parent: "earth" }],
  ["phobos", "moon", "#9B8B7A", 2.5, "Phobos", null, {}],
  ["deimos", "moon", "#B5A898", 2.5, "Deimos", null, {}],
  ["io", "moon", "#D9C24F", 3, "Io", null, {}],
  ["europa", "moon", "#C9B79C", 3, "Europa", null, {}],
  ["ganymede", "moon", "#9E9589", 3.5, "Ganymede", "Ganymed", {}],
  ["callisto", "moon", "#6E6259", 3.5, "Callisto", "Kallisto", {}],
  ["mimas", "moon", "#A9AEB3", 2.5, "Mimas", null, {}],
  ["enceladus", "moon", "#B8C7CF", 2.5, "Enceladus", null, {}],
  ["tethys", "moon", "#AEB4B9", 2.5, "Tethys", null, {}],
  ["dione", "moon", "#A3A8AC", 2.5, "Dione", null, {}],
  ["rhea", "moon", "#9A9EA1", 3, "Rhea", null, {}],
  ["titan", "moon", "#E3A857", 3.5, "Titan", null, {}],
  ["iapetus", "moon", "#8A7F72", 3, "Iapetus", "Japetus", {}],
  ["miranda", "moon", "#9FA6AC", 2.5, "Miranda", null, {}],
  ["ariel", "moon", "#AEB5BA", 2.5, "Ariel", null, {}],
  ["umbriel", "moon", "#7C8085", 2.5, "Umbriel", null, {}],
  ["titania", "moon", "#B3A9A0", 3, "Titania", null, {}],
  ["oberon", "moon", "#9A8F87", 3, "Oberon", null, {}],
  ["triton", "moon", "#C4B3AB", 3, "Triton", null, {}],
  ["charon", "moon", "#A69C94", 3, "Charon", null, {}],
];

export const BODIES = TABLE.map(([id, kind, color, size, en, de, more]) => {
  const body = { id, kind, color, size, name: de ? { en, de } : { en }, ...more };
  if (KINDS[kind]) {
    const data = KINDS[kind][id];
    body.el = data.el;
    body.extra = data.extra;
    body.accuracy = kind === "planet" ? PLANET_ACCURACY : { valid: data.valid, err: data.err };
  } else if (kind === "moon" && id !== "moon") {
    body.orbit = MOONS[id];
    body.parent = MOONS[id].parent;
    body.accuracy = { valid: MOONS[id].valid, err: MOONS[id].err };
  } else if (id === "moon") {
    body.accuracy = LUNA_ACCURACY;
  }
  return body;
});

const BY_ID = new Map(BODIES.map((body) => [body.id, body]));

export function bodyById(id) {
  return BY_ID.get(id);
}

export function moonsOf(id) {
  return BODIES.filter((body) => body.parent === id);
}

export function nameOf(body, language) {
  return body.name[language] || body.name.en;
}

// Kilometres from the parent planet (moons only).
export function relativePosition(body, jd) {
  return body.id === "moon" ? moonGeocentric(jd) : satellite(body.orbit, jd);
}

export function relativePath(body, jd) {
  return body.id === "moon" ? moonPath(jd) : satellitePath(body.orbit);
}

// Astronomical units from the Sun.
export function heliocentricPosition(body, jd) {
  if (body.kind === "star") return [0, 0, 0];
  if (body.kind === "moon") {
    const parent = heliocentricPosition(BY_ID.get(body.parent), jd);
    const offset = relativePosition(body, jd);
    return [parent[0] + offset[0] / AU_KM, parent[1] + offset[1] / AU_KM, parent[2] + offset[2] / AU_KM];
  }
  const position = heliocentric(body.el, jd, body.extra);
  return body.id === "earth" ? earthFromBarycentre(position, jd) : position;
}

export function heliocentricPath(body, jd) {
  return orbitPath(body.el, jd, body.extra);
}

// Is the model checked against JPL for this year, and how far off can it be?
export function accuracyAt(body, year) {
  const accuracy = body.accuracy;
  if (!accuracy) return { verified: true, err: 0, valid: null };
  return {
    verified: year >= accuracy.valid[0] && year <= accuracy.valid[1],
    err: accuracy.err,
    valid: accuracy.valid,
  };
}
