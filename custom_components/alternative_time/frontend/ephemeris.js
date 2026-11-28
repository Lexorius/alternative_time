// Positions in the solar system, pure maths (no DOM, no Home Assistant).
//
// Everything is in the ecliptic frame of J2000 (x toward the equinox, z north).
// Times are Julian Dates; functions that take `jd` expect Terrestrial Time.
//
// Sources
//   Planets and small bodies: NASA JPL, "Approximate Positions of the Planets"
//     (E. M. Standish and J. G. Williams) — the algorithm below is theirs.
//   Earth's Moon: J. Meeus, "Astronomical Algorithms", ch. 47 (leading terms of
//     ELP-2000/82) and ch. 21 (precession of the ecliptic).
//   Calendar: Meeus ch. 7. Delta T: Morrison and Stephenson (2004), long-term parabola.

export const J2000 = 2451545.0;
export const AU_KM = 149597870.7;
const RAD = Math.PI / 180;
const EARTH_MOON_MASS = 82.30057; // (Earth + Moon) / Moon

// --------------------------------------------------------------------------
// Calendar
// --------------------------------------------------------------------------
// Dates before 15 Oct 1582 are Julian calendar dates, later ones Gregorian —
// the convention historians and JPL Horizons use. Years are astronomical:
// year 0 is 1 BC, year -1 is 2 BC.
export function isGregorian(year, month, day) {
  return year > 1582 || (year === 1582 && (month > 10 || (month === 10 && day >= 15)));
}

export function julianDay(year, month, day) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  let b = 0;
  if (isGregorian(year, month, day)) {
    const a = Math.floor(y / 100);
    b = 2 - a + Math.floor(a / 4);
  }
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

export function calendarDate(jd) {
  const z = Math.floor(jd + 0.5);
  const f = jd + 0.5 - z;
  let a = z;
  const gregorian = z >= 2299161;
  if (gregorian) {
    const alpha = Math.floor((z - 1867216.25) / 36524.25);
    a = z + 1 + alpha - Math.floor(alpha / 4);
  }
  const b = a + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const day = b - d - Math.floor(30.6001 * e) + f;
  const month = e < 14 ? e - 1 : e - 13;
  const year = month > 2 ? c - 4716 : c - 4715;
  return { year, month, day, gregorian };
}

export function daysInMonth(year, month) {
  if (month !== 2) return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const leap = isGregorian(year, 3, 1) ? (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 : year % 4 === 0;
  return leap ? 29 : 28;
}

// Terrestrial Time minus Universal Time, in seconds. Good to about a minute
// near the present and to a quarter of an hour a thousand years away, which is
// far below what this model resolves for anything but the fastest moons.
export function deltaT(year) {
  const u = (year - 1820) / 100;
  return -20 + 32 * u * u;
}

export function toTerrestrialTime(jdUT) {
  return jdUT + deltaT(2000 + (jdUT - J2000) / 365.25) / 86400;
}

// --------------------------------------------------------------------------
// Kepler orbits around the Sun
// --------------------------------------------------------------------------
// el = [a, a', e, e', I, I', L, L', peri, peri', node, node'] in au and degrees,
// rates per Julian century from J2000. extra = [b, c, s, f] (Jupiter to Neptune).
function elementsAt(el, T, extra) {
  let M = el[6] + el[7] * T - (el[8] + el[9] * T);
  if (extra) M += extra[0] * T * T + extra[1] * Math.cos(extra[3] * T * RAD) + extra[2] * Math.sin(extra[3] * T * RAD);
  M = ((((M + 180) % 360) + 360) % 360) - 180;
  const peri = el[8] + el[9] * T;
  const node = el[10] + el[11] * T;
  return {
    a: el[0] + el[1] * T,
    e: Math.min(0.99, Math.max(0, el[2] + el[3] * T)),
    M: M * RAD,
    w: (peri - node) * RAD,
    o: node * RAD,
    i: (el[4] + el[5] * T) * RAD,
  };
}

function rotateToEcliptic(k, xp, yp) {
  const cw = Math.cos(k.w), sw = Math.sin(k.w);
  const co = Math.cos(k.o), so = Math.sin(k.o);
  const ci = Math.cos(k.i), si = Math.sin(k.i);
  return [
    (cw * co - sw * so * ci) * xp + (-sw * co - cw * so * ci) * yp,
    (cw * so + sw * co * ci) * xp + (-sw * so + cw * co * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}

export function solveKepler(M, e) {
  let E = M + e * Math.sin(M);
  for (let n = 0; n < 40; n++) {
    const delta = (M - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
    E += delta;
    if (Math.abs(delta) < 1e-12) break;
  }
  return E;
}

export function centuries(jd) {
  return (jd - J2000) / 36525;
}

// Position in au at Julian Date jd.
export function heliocentric(el, jd, extra) {
  const k = elementsAt(el, centuries(jd), extra);
  const E = solveKepler(k.M, k.e);
  return rotateToEcliptic(k, k.a * (Math.cos(E) - k.e), k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E));
}

// The whole ellipse the body is on at jd, as `steps` + 1 points in au.
export function orbitPath(el, jd, extra, steps = 128) {
  const k = elementsAt(el, centuries(jd), extra);
  const minor = k.a * Math.sqrt(1 - k.e * k.e);
  const points = [];
  for (let n = 0; n <= steps; n++) {
    const E = (n / steps) * 2 * Math.PI;
    points.push(rotateToEcliptic(k, k.a * (Math.cos(E) - k.e), minor * Math.sin(E)));
  }
  return points;
}

// --------------------------------------------------------------------------
// Earth's Moon, geocentric, km
// --------------------------------------------------------------------------
// [D, M, M', F, longitude (1e-6 deg), distance (1e-3 km)] — Meeus table 47.A
const MOON_LR = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
];
// [D, M, M', F, latitude (1e-6 deg)] — Meeus table 47.B
const MOON_B = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
];

// Ecliptic coordinates of date (radians) to a unit vector in the J2000 ecliptic.
function eclipticOfDateToJ2000(lon, lat, T) {
  const eta = ((47.0029 * T - 0.03302 * T * T + 0.00006 * T * T * T) / 3600) * RAD;
  const node = (174.876384 + (-869.8089 * T + 0.03536 * T * T) / 3600) * RAD;
  const p = ((5029.0966 * T + 1.11113 * T * T - 0.000006 * T * T * T) / 3600) * RAD;
  const theta = lon - node - p;
  const x = Math.cos(lat) * Math.cos(theta);
  const y = Math.cos(lat) * Math.sin(theta);
  const z = Math.sin(lat);
  const y2 = y * Math.cos(eta) - z * Math.sin(eta);
  const z2 = y * Math.sin(eta) + z * Math.cos(eta);
  return [x * Math.cos(node) - y2 * Math.sin(node), x * Math.sin(node) + y2 * Math.cos(node), z2];
}

export function moonGeocentric(jd) {
  const T = centuries(jd);
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
  const D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000) * RAD;
  const M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000) * RAD;
  const Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000) * RAD;
  const F = (93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000) * RAD;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  let lon = 0, dist = 0, lat = 0;
  for (const [d, m, mp, f, l, r] of MOON_LR) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const weight = m ? Math.pow(E, Math.abs(m)) : 1;
    lon += l * weight * Math.sin(arg);
    dist += r * weight * Math.cos(arg);
  }
  for (const [d, m, mp, f, b] of MOON_B) {
    lat += b * (m ? Math.pow(E, Math.abs(m)) : 1) * Math.sin(d * D + m * M + mp * Mp + f * F);
  }
  const range = 385000.56 + dist / 1000;
  const unit = eclipticOfDateToJ2000((L + lon / 1e6) * RAD, (lat / 1e6) * RAD, T);
  return [unit[0] * range, unit[1] * range, unit[2] * range];
}

// The Moon's path over one month starting at jd, geocentric, km.
export function moonPath(jd, steps = 96) {
  const points = [];
  for (let n = 0; n <= steps; n++) points.push(moonGeocentric(jd + (n / steps) * 27.321662));
  return points;
}

// Earth itself: the tables give the Earth-Moon barycentre.
export function earthFromBarycentre(barycentre, jd) {
  const moon = moonGeocentric(jd);
  const k = 1 / (EARTH_MOON_MASS * AU_KM);
  return [barycentre[0] - moon[0] * k, barycentre[1] - moon[1] * k, barycentre[2] - moon[2] * k];
}

// --------------------------------------------------------------------------
// Other moons: circular orbit in a fixed plane, km relative to the planet
// --------------------------------------------------------------------------
// m = { a (km), n (deg/day), u0 (deg at J2000), i, node (deg, ecliptic J2000),
//       extra: [b, c, s, f] — optional b·T² + c·cos(f·T) + s·sin(f·T) in degrees }
function onCircle(m, u) {
  const i = m.i * RAD, o = m.node * RAD;
  const c = Math.cos(u), s = Math.sin(u);
  return [
    m.a * (Math.cos(o) * c - Math.sin(o) * Math.cos(i) * s),
    m.a * (Math.sin(o) * c + Math.cos(o) * Math.cos(i) * s),
    m.a * Math.sin(i) * s,
  ];
}

export function satellite(m, jd) {
  let u = m.u0 + m.n * (jd - J2000);
  if (m.extra) {
    const T = centuries(jd);
    const [b, c, s, f] = m.extra;
    u += b * T * T + c * Math.cos(f * T * RAD) + s * Math.sin(f * T * RAD);
  }
  return onCircle(m, (u % 360) * RAD);
}

export function satellitePath(m, steps = 96) {
  const points = [];
  for (let n = 0; n <= steps; n++) points.push(onCircle(m, (n / steps) * 2 * Math.PI));
  return points;
}

// --------------------------------------------------------------------------
// Small helpers
// --------------------------------------------------------------------------
export function length(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

export function angleBetween(u, v) {
  const dot = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (length(u) * length(v));
  return Math.acos(Math.max(-1, Math.min(1, dot))) / RAD;
}

// Heliocentric ecliptic longitude in degrees, 0 to 360.
export function longitudeOf(v) {
  return ((Math.atan2(v[1], v[0]) / RAD) % 360 + 360) % 360;
}
