// Checks the Solar System card's maths against positions from NASA JPL Horizons
// (tests_js/reference.json, written by scripts/build_solar_system_data.py).
//
// Runs in Node (tests_js/run.mjs, used by CI) and in a browser (tests_js/index.html).
import {
  BODIES,
  accuracyAt,
  bodyById,
  heliocentricPath,
  heliocentricPosition,
  moonsOf,
  relativePath,
  relativePosition,
} from "../custom_components/alternative_time/frontend/bodies.js";
import {
  J2000,
  angleBetween,
  calendarDate,
  daysInMonth,
  deltaT,
  julianDay,
  length,
  moonGeocentric,
  toTerrestrialTime,
} from "../custom_components/alternative_time/frontend/ephemeris.js";

// Largest error each group may show, in degrees. The measured values are in the
// report this function returns; the limits sit a little above them.
const PLANET_LIMIT = 0.4; // measured: 0.33° (Uranus, 2001 BC); inner planets 0.04°
const LUNA_LIMIT = 0.15; // measured: 0.06°
const SLACK = 0.3; // on top of the error the fit itself reported

const yearOf = (jd) => 2000 + (jd - J2000) / 365.25;
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

export function run(reference) {
  const failures = [];
  const report = [];
  const check = (ok, message) => {
    if (!ok) failures.push(message);
  };

  // ---------------------------------------------------------------- calendar
  // Worked examples from Meeus, "Astronomical Algorithms", chapter 7.
  for (const [y, m, d, jd] of [
    [2000, 1, 1.5, 2451545.0], [1987, 1, 27.0, 2446822.5], [1957, 10, 4.81, 2436116.31],
    [1900, 1, 1.0, 2415020.5], [1600, 1, 1.0, 2305447.5], [837, 4, 10.3, 2026871.8],
    [333, 1, 27.5, 1842713.0], [-584, 5, 28.63, 1507900.13], [-1000, 7, 12.5, 1356001.0],
    [-4712, 1, 1.5, 0.0],
  ]) {
    check(near(julianDay(y, m, d), jd, 1e-6), `julianDay(${y}, ${m}, ${d}) = ${julianDay(y, m, d)}, expected ${jd}`);
    const back = calendarDate(jd);
    check(back.year === y && back.month === m && near(back.day, d, 1e-6), `calendarDate(${jd}) = ${JSON.stringify(back)}`);
  }
  // The day after Thursday 4 October 1582 (Julian) was Friday 15 October 1582 (Gregorian).
  check(julianDay(1582, 10, 15) - julianDay(1582, 10, 4) === 1, "calendar reform: 4 Oct 1582 is followed by 15 Oct 1582");
  check(calendarDate(julianDay(1582, 10, 4)).gregorian === false, "4 Oct 1582 is a Julian calendar date");
  check(calendarDate(julianDay(1582, 10, 15)).gregorian === true, "15 Oct 1582 is a Gregorian calendar date");
  check(julianDay(1125, 1, 1.5) === 2131965.0, `1 Jan 1125 noon = JD ${julianDay(1125, 1, 1.5)}`);
  check(daysInMonth(1900, 2) === 28 && daysInMonth(2000, 2) === 29, "Gregorian leap years");
  check(daysInMonth(1500, 2) === 29 && daysInMonth(1125, 2) === 28, "Julian leap years");
  for (let jd = -100000.5; jd < 2900000; jd += 9973.37) {
    const date = calendarDate(jd);
    check(near(julianDay(date.year, date.month, date.day), jd, 1e-6), `calendar round trip at JD ${jd}`);
  }
  // Delta T: about a minute today, several hours in antiquity.
  check(deltaT(2020) > 30 && deltaT(2020) < 200, `deltaT(2020) = ${deltaT(2020)}`);
  check(deltaT(-2000) > 30000 && deltaT(-2000) < 60000, `deltaT(-2000) = ${deltaT(-2000)}`);
  check(toTerrestrialTime(J2000) > J2000, "terrestrial time runs ahead of universal time");

  // ------------------------------------------------- around the Sun (au)
  const worst = new Map();
  for (const sample of reference.heliocentric) {
    const body = bodyById(sample.id);
    check(Boolean(body), `reference has unknown body ${sample.id}`);
    if (!body) continue;
    const position = heliocentricPosition(body, sample.jd);
    const angle = angleBetween(position, sample.pos);
    const range = Math.abs(length(position) - length(sample.pos)) / length(sample.pos);
    const accuracy = accuracyAt(body, yearOf(sample.jd));
    const limit = body.kind === "planet" ? PLANET_LIMIT : accuracy.err + SLACK;
    if (accuracy.verified) {
      check(angle <= limit, `${sample.id} at ${yearOf(sample.jd).toFixed(1)}: ${angle.toFixed(3)}° off (limit ${limit.toFixed(2)}°)`);
      check(range <= 0.03, `${sample.id} at ${yearOf(sample.jd).toFixed(1)}: distance ${(range * 100).toFixed(2)} % off`);
      const entry = worst.get(sample.id) || { angle: 0, samples: 0 };
      worst.set(sample.id, { angle: Math.max(entry.angle, angle), samples: entry.samples + 1 });
    }
  }
  for (const body of BODIES.filter((b) => b.el)) {
    const entry = worst.get(body.id);
    check(Boolean(entry) && entry.samples >= 3, `${body.id}: fewer than three reference positions`);
    if (entry) report.push(`${body.id.padEnd(10)} ${entry.samples} positions, worst ${entry.angle.toFixed(3)}°`);
  }

  // ------------------------------------------------- around a planet (km)
  const worstMoon = new Map();
  for (const sample of reference.moons) {
    const body = bodyById(sample.id);
    check(Boolean(body) && Boolean(body.orbit), `reference has unknown moon ${sample.id}`);
    if (!body || !body.orbit) continue;
    const position = relativePosition(body, sample.jd);
    const angle = angleBetween(position, sample.pos);
    const range = Math.abs(length(position) - length(sample.pos)) / length(sample.pos);
    const limit = body.accuracy.err + 2;
    check(angle <= limit, `${sample.id} at ${yearOf(sample.jd).toFixed(1)}: ${angle.toFixed(2)}° off (limit ${limit.toFixed(1)}°)`);
    check(range <= 0.1, `${sample.id}: distance ${(range * 100).toFixed(1)} % off`);
    worstMoon.set(sample.id, Math.max(worstMoon.get(sample.id) || 0, angle));
  }
  for (const body of BODIES.filter((b) => b.orbit)) {
    check(worstMoon.has(body.id), `${body.id}: no reference position`);
    report.push(`${body.id.padEnd(10)} worst ${(worstMoon.get(body.id) || 0).toFixed(2)}° (fit reported ${body.accuracy.err}°)`);
  }

  // ------------------------------------------------------- Earth's Moon (km)
  let worstLuna = 0;
  for (const sample of reference.luna) {
    const position = moonGeocentric(sample.jd);
    const angle = angleBetween(position, sample.pos);
    const range = Math.abs(length(position) - length(sample.pos)) / length(sample.pos);
    check(angle <= LUNA_LIMIT, `Moon at ${yearOf(sample.jd).toFixed(1)}: ${angle.toFixed(3)}° off (limit ${LUNA_LIMIT}°)`);
    check(range <= 0.01, `Moon at ${yearOf(sample.jd).toFixed(1)}: distance ${(range * 100).toFixed(2)} % off`);
    worstLuna = Math.max(worstLuna, angle);
  }
  check(reference.luna.length >= 5, "fewer than five reference positions for the Moon");
  report.push(`${"moon".padEnd(10)} ${reference.luna.length} positions, worst ${worstLuna.toFixed(3)}°`);

  // ------------------------------------------------------------------ sanity
  const finite = (v) => v.length === 3 && v.every(Number.isFinite);
  for (const jd of [julianDay(-3000, 1, 1), julianDay(1125, 1, 1.5), J2000, julianDay(3000, 12, 31)]) {
    for (const body of BODIES) {
      check(finite(heliocentricPosition(body, jd)), `${body.id}: no position at JD ${jd}`);
      if (body.el) check(heliocentricPath(body, jd).every(finite), `${body.id}: broken orbit path at JD ${jd}`);
      if (body.kind === "moon") {
        check(finite(relativePosition(body, jd)), `${body.id}: no position around its planet at JD ${jd}`);
        check(relativePath(body, jd).every(finite), `${body.id}: broken orbit path at JD ${jd}`);
        check(Boolean(bodyById(body.parent)), `${body.id}: unknown parent ${body.parent}`);
      }
    }
  }
  check(new Set(BODIES.map((b) => b.id)).size === BODIES.length, "body ids are unique");
  check(moonsOf("jupiter").length === 4 && moonsOf("earth").length === 1, "moons are attached to their planets");
  check(accuracyAt(bodyById("ceres"), 1125).verified === false, "Ceres in 1125 is outside the checked years");
  check(accuracyAt(bodyById("mars"), 1125).verified === true, "Mars in 1125 is inside the checked years");
  // Earth is one astronomical unit from the Sun, the Moon about 60 Earth radii from Earth.
  const earth = length(heliocentricPosition(bodyById("earth"), J2000));
  check(earth > 0.98 && earth < 1.02, `Earth is ${earth} au from the Sun`);
  const moon = length(moonGeocentric(J2000));
  check(moon > 356000 && moon < 407000, `the Moon is ${moon} km from Earth`);

  return { failures, report };
}
