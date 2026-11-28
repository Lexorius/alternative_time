#!/usr/bin/env python3
"""Erzeugt die Bahndaten der Sonnensystem-Karte aus Daten des NASA JPL.

Aufruf (braucht Internet, läuft einige Minuten):

    python scripts/build_solar_system_data.py

Schreibt zwei Dateien:

    custom_components/alternative_time/frontend/bodies-data.js
        Planeten:      JPL "Approximate Positions of the Planets", Tabelle 2a/2b
                       (gültig 3000 v. Chr. bis 3000 n. Chr.), unverändert übernommen.
        Kleinkörper:   mittlere Bahnelemente mit linearen Raten, angepasst an die
                       oskulierenden Elemente aus JPL Horizons.
        Monde:         Kreisbahn in fester Ebene, Phase und Umlaufrate angepasst an
                       JPL Horizons.
    tests_js/reference.json
        Positionen direkt aus JPL Horizons, gegen die tests_js/ die Karte prüft.

Zu jedem angepassten Körper stehen der geprüfte Zeitraum und der größte
Winkelfehler darin in der Ausgabe. Nichts davon ist geschätzt.

Antworten des JPL werden zwischengespeichert (Umgebungsvariable JPL_CACHE,
sonst ein Ordner im Temp-Verzeichnis), ein zweiter Lauf braucht kein Netz.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import os
import re
import sys
import tempfile
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DATA = os.path.join(ROOT, "custom_components", "alternative_time", "frontend", "bodies-data.js")
OUT_REFERENCE = os.path.join(ROOT, "tests_js", "reference.json")

HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api"
APPROX_POS = "https://ssd.jpl.nasa.gov/planets/approx_pos.html"
CACHE = os.environ.get("JPL_CACHE") or os.path.join(tempfile.gettempdir(), "alternative_time_jpl_cache")

J2000 = 2451545.0
AU_KM = 149597870.7
MAX_ERROR_DEG = 3.0  # ein Körper gilt als "geprüft", solange der Fehler darunter bleibt

# Planeten in der Reihenfolge der JPL-Tabelle; Horizons-Nummer des Baryzentrums.
PLANETS = [
    ("mercury", "Mercury", "1"), ("venus", "Venus", "2"), ("earth", "EM Bary", "3"),
    ("mars", "Mars", "4"), ("jupiter", "Jupiter", "5"), ("saturn", "Saturn", "6"),
    ("uranus", "Uranus", "7"), ("neptune", "Neptune", "8"),
]

# Kleinkörper: (id, Horizons-Kommando, erstes Jahr, letztes Jahr, Schritte).
# Asteroiden rechnet Horizons erst ab 1600; Pluto steckt in der Planeten-Ephemeride.
SMALL_BODIES = [
    ("pluto", "9", 0, 3000, 600),
    ("ceres", "1;", 1600, 2200, 600),
    ("haumea", "136108;", 1600, 2200, 600),
    ("makemake", "136472;", 1600, 2200, 600),
    ("eris", "136199;", 1600, 2200, 600),
    ("gonggong", "225088;", 1600, 2200, 600),
    ("quaoar", "50000;", 1600, 2200, 600),
    ("sedna", "90377;", 1600, 2200, 600),
    ("orcus", "90482;", 1600, 2200, 600),
    ("pallas", "2;", 1600, 2200, 600),
    ("juno", "3;", 1600, 2200, 600),
    ("vesta", "4;", 1600, 2200, 600),
    ("hygiea", "10;", 1600, 2200, 600),
    ("psyche", "16;", 1600, 2200, 600),
    ("eros", "433;", 1600, 2200, 600),
    ("ida", "243;", 1600, 2200, 600),
    ("gaspra", "951;", 1600, 2200, 600),
    ("chiron", "2060;", 1600, 2200, 600),
    ("itokawa", "25143;", 1600, 2200, 600),
    ("bennu", "101955;", 1600, 2200, 600),
    ("ryugu", "162173;", 1600, 2200, 600),
    ("apophis", "99942;", 1600, 2200, 600),
]

# Monde: (id, Horizons-Nummer, Zentrum, Planet). Der Erdmond wird in der Karte
# mit einer Reihenentwicklung gerechnet und hier nur für die Prüfwerte geholt.
MOONS = [
    ("phobos", "401", "500@499", "mars"), ("deimos", "402", "500@499", "mars"),
    ("io", "501", "500@599", "jupiter"), ("europa", "502", "500@599", "jupiter"),
    ("ganymede", "503", "500@599", "jupiter"), ("callisto", "504", "500@599", "jupiter"),
    ("mimas", "601", "500@699", "saturn"), ("enceladus", "602", "500@699", "saturn"),
    ("tethys", "603", "500@699", "saturn"), ("dione", "604", "500@699", "saturn"),
    ("rhea", "605", "500@699", "saturn"), ("titan", "606", "500@699", "saturn"),
    ("iapetus", "608", "500@699", "saturn"),
    ("miranda", "705", "500@799", "uranus"), ("ariel", "701", "500@799", "uranus"),
    ("umbriel", "702", "500@799", "uranus"), ("titania", "703", "500@799", "uranus"),
    ("oberon", "704", "500@799", "uranus"),
    ("triton", "801", "500@899", "neptune"),
    ("charon", "901", "500@999", "pluto"),
]
MOON_SPAN = (1900, 2100)
MOON_STEP_DAYS = 29


# --------------------------------------------------------------------------
# Zeit
# --------------------------------------------------------------------------
def julian_day(year: int, month: int, day: float) -> float:
    """JD aus Kalenderdatum; vor dem 15.10.1582 julianischer Kalender (wie Horizons)."""
    y, m = (year - 1, month + 12) if month <= 2 else (year, month)
    b = 0
    if (year, month, day) >= (1582, 10, 15):
        a = y // 100
        b = 2 - a + a // 4
    return math.floor(365.25 * (y + 4716)) + math.floor(30.6001 * (m + 1)) + day + b - 1524.5


def year_of(jd: float) -> float:
    return 2000.0 + (jd - J2000) / 365.25


# --------------------------------------------------------------------------
# JPL abfragen
# --------------------------------------------------------------------------
def fetch(url: str) -> str:
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + ".txt")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    request = urllib.request.Request(url, headers={"User-Agent": "solar-system-data-builder"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                text = response.read().decode("utf-8", "replace")
            break
        except Exception as err:  # noqa: BLE001
            if attempt == 3:
                raise
            print(f"   … erneuter Versuch ({err})", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    time.sleep(0.4)  # Horizons bittet um nacheinander gestellte, nicht gehäufte Anfragen
    return text


def horizons(**params: str) -> list[list[float]]:
    """Zeilen zwischen $$SOE und $$EOE als Zahlenlisten (ohne die Datumsspalte)."""
    query = {"format": "text", "OBJ_DATA": "'NO'", "MAKE_EPHEM": "'YES'", "CSV_FORMAT": "'YES'",
             "REF_PLANE": "'ECLIPTIC'", "REF_SYSTEM": "'ICRF'"}
    query.update({key: f"'{value}'" for key, value in params.items()})
    text = fetch(HORIZONS + "?" + urllib.parse.urlencode(query))
    if "$$SOE" not in text:
        tail = " | ".join(line.strip() for line in text.strip().splitlines()[-4:])
        raise RuntimeError(f"Horizons lieferte keine Daten für {params.get('COMMAND')}: {tail}")
    rows = []
    for line in text.split("$$SOE", 1)[1].split("$$EOE", 1)[0].strip().splitlines():
        cells = [cell.strip() for cell in line.split(",")]
        rows.append([float(cells[0])] + [float(cell) for cell in cells[2:] if cell])
    return rows


def elements(command: str, jd_start: float, jd_stop: float, steps: int) -> list[list[float]]:
    """Oskulierende heliozentrische Elemente: jd, e, q, i, node, argp, tp, n, ma, ta, a, ad, pr."""
    return horizons(COMMAND=command, EPHEM_TYPE="ELEMENTS", CENTER="500@10", OUT_UNITS="AU-D",
                    START_TIME=f"JD{jd_start}", STOP_TIME=f"JD{jd_stop}", STEP_SIZE=str(steps))


def vectors(command: str, center: str, jds: list[float], units: str) -> list[list[float]]:
    """Ortsvektoren an einzelnen Zeitpunkten: jd, x, y, z, vx, vy, vz."""
    return horizons(COMMAND=command, EPHEM_TYPE="VECTORS", CENTER=center, OUT_UNITS=units,
                    VEC_TABLE="2", TLIST=",".join(f"{jd:.6f}" for jd in jds).replace(",", "','"))


def vector_series(command: str, center: str, jd_start: float, jd_stop: float, step_days: int) -> list[list[float]]:
    return horizons(COMMAND=command, EPHEM_TYPE="VECTORS", CENTER=center, OUT_UNITS="KM-D",
                    VEC_TABLE="2", START_TIME=f"JD{jd_start}", STOP_TIME=f"JD{jd_stop}",
                    STEP_SIZE=f"{step_days}d")


# --------------------------------------------------------------------------
# Planeten: JPL-Tabelle 2a/2b
# --------------------------------------------------------------------------
def planet_tables() -> dict[str, dict]:
    html = fetch(APPROX_POS)
    blocks = re.findall(r"<h4>(Table [^<]+)</h4>.*?<pre>(.*?)</pre>", html, re.S)
    tables = {name.strip(): body for name, body in blocks}
    number = r"[-+]?\d+\.\d+"
    out: dict[str, dict] = {}
    lines = tables["Table 2a"].splitlines()
    for key, label, _command in PLANETS:
        index = next(i for i, line in enumerate(lines) if line.startswith(label))
        first = [float(v) for v in re.findall(number, lines[index])]
        second = [float(v) for v in re.findall(number, lines[index + 1])]
        if len(first) != 6 or len(second) != 6:
            raise RuntimeError(f"Tabelle 2a: Zeile für {label} nicht lesbar")
        # [a, a', e, e', I, I', L, L', perihel, perihel', knoten, knoten']
        out[key] = {"el": [v for pair in zip(first, second) for v in pair]}
    for line in tables["Table 2b"].splitlines():
        values = re.findall(number, line)
        for key, label, _command in PLANETS:
            if line.startswith(label) and len(values) == 4:
                out[key]["extra"] = [float(v) for v in values]  # b, c, s, f
    for key in ("jupiter", "saturn", "uranus", "neptune"):
        if "extra" not in out[key]:
            raise RuntimeError(f"Tabelle 2b: Zusatzterme für {key} fehlen")
    return out


# --------------------------------------------------------------------------
# Kepler
# --------------------------------------------------------------------------
def helio_position(el: list[float], T: float, extra: list[float] | None = None) -> tuple[float, float, float]:
    """Heliozentrischer Ort (AU, Ekliptik J2000) nach dem JPL-Verfahren."""
    a, e, inc = el[0] + el[1] * T, el[2] + el[3] * T, el[4] + el[5] * T
    L, peri, node = el[6] + el[7] * T, el[8] + el[9] * T, el[10] + el[11] * T
    M = L - peri
    if extra:
        b, c, s, f = extra
        M += b * T * T + c * math.cos(math.radians(f * T)) + s * math.sin(math.radians(f * T))
    M = math.radians((M + 180.0) % 360.0 - 180.0)
    E = M + e * math.sin(M)
    for _ in range(30):
        delta = (M - (E - e * math.sin(E))) / (1.0 - e * math.cos(E))
        E += delta
        if abs(delta) < 1e-12:
            break
    xp, yp = a * (math.cos(E) - e), a * math.sqrt(1.0 - e * e) * math.sin(E)
    w, o, i = math.radians(peri - node), math.radians(node), math.radians(inc)
    cw, sw, co, so, ci, si = math.cos(w), math.sin(w), math.cos(o), math.sin(o), math.cos(i), math.sin(i)
    return (
        (cw * co - sw * so * ci) * xp + (-sw * co - cw * so * ci) * yp,
        (cw * so + sw * co * ci) * xp + (-sw * so + cw * co * ci) * yp,
        (sw * si) * xp + (cw * si) * yp,
    )


def angle_between(u, v) -> float:
    dot = sum(a * b for a, b in zip(u, v))
    nu, nv = math.sqrt(sum(a * a for a in u)), math.sqrt(sum(b * b for b in v))
    return math.degrees(math.acos(max(-1.0, min(1.0, dot / (nu * nv)))))


def linear_fit(xs: list[float], ys: list[float]) -> tuple[float, float]:
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    return my - slope * mx, slope


def unwrap(values: list[float]) -> list[float]:
    out = [values[0]]
    for value in values[1:]:
        out.append(value + 360.0 * round((out[-1] - value) / 360.0))
    return out


# --------------------------------------------------------------------------
# Kleinkörper anpassen
# --------------------------------------------------------------------------
def solve(matrix: list[list[float]], rhs: list[float]) -> list[float]:
    """Lineares Gleichungssystem (Gauß mit Zeilentausch)."""
    n = len(rhs)
    m = [row[:] + [value] for row, value in zip(matrix, rhs)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(m[r][col]))
        m[col], m[pivot] = m[pivot], m[col]
        for row in range(col + 1, n):
            factor = m[row][col] / m[col][col]
            for k in range(col, n + 1):
                m[row][k] -= factor * m[col][k]
    out = [0.0] * n
    for row in range(n - 1, -1, -1):
        out[row] = (m[row][n] - sum(m[row][k] * out[k] for k in range(row + 1, n))) / m[row][row]
    return out


def least_squares(columns: list[list[float]], ys: list[float]) -> tuple[list[float], float]:
    """Koeffizienten der Spalten und die Summe der Fehlerquadrate."""
    size = len(columns)
    matrix = [[sum(a * b for a, b in zip(columns[i], columns[j])) for j in range(size)] for i in range(size)]
    rhs = [sum(a * y for a, y in zip(columns[i], ys)) for i in range(size)]
    coef = solve(matrix, rhs)
    rest = sum((y - sum(c * column[k] for c, column in zip(coef, columns))) ** 2 for k, y in enumerate(ys))
    return coef, rest


def fit_small_body(rows: list[list[float]], periodic: bool, quadratic: bool
                   ) -> tuple[list[float], list[float] | None, float]:
    """Mittlere Elemente mit linearen Raten, wahlweise mit den Zusatztermen des
    JPL-Verfahrens in der mittleren Länge (b·T² und ein periodischer Term).

    Zurück: Elemente, Zusatzterme [b, c, s, f] oder None, größter Winkelfehler in Grad.
    """
    T = [(row[0] - J2000) / 36525.0 for row in rows]
    node = unwrap([row[4] for row in rows])
    peri = unwrap([row[4] + row[5] for row in rows])
    mean_longitude = [rows[0][4] + rows[0][5] + rows[0][8]]
    for prev, row in zip(rows, rows[1:]):
        predicted = mean_longitude[-1] + 0.5 * (prev[7] + row[7]) * (row[0] - prev[0])
        raw = row[4] + row[5] + row[8]
        mean_longitude.append(raw + 360.0 * round((predicted - raw) / 360.0))
    el: list[float] = []
    for series in ([row[10] for row in rows], [row[1] for row in rows], [row[3] for row in rows],
                   mean_longitude, peri, node):
        el.extend(linear_fit(T, series))

    extra = None
    if periodic or quadratic:
        base = [[1.0] * len(T), T] + ([[t * t for t in T]] if quadratic else [])
        best = None
        if periodic:
            span_years = (T[-1] - T[0]) * 100.0
            step_years = span_years / (len(T) - 1)
            period = max(12.0, 4.0 * step_years)
            while period <= 1.5 * span_years:
                f = 36000.0 / period
                columns = base + [[math.cos(math.radians(f * t)) for t in T],
                                  [math.sin(math.radians(f * t)) for t in T]]
                coef, rest = least_squares(columns, mean_longitude)
                if best is None or rest < best[1]:
                    best = (coef, rest, f)
                period *= 1.01
            coef, _rest, f = best
            b = coef[2] if quadratic else 0.0
            extra = [b, coef[-2], coef[-1], f]
        else:
            coef, _rest = least_squares(base, mean_longitude)
            extra = [coef[2], 0.0, 0.0, 0.0]
        el[6], el[7] = coef[0], coef[1]
    for index in (6, 8, 10):
        el[index] %= 360.0

    worst = 0.0
    for t, row in zip(T, rows):
        osculating = [row[10], 0.0, row[1], 0.0, row[3], 0.0,
                      row[4] + row[5] + row[8], 0.0, row[4] + row[5], 0.0, row[4], 0.0]
        worst = max(worst, angle_between(helio_position(el, t, extra), helio_position(osculating, 0.0)))
    return el, extra, worst


def elements_clipped(command: str, first: int, last: int, steps: int) -> tuple[list[list[float]], int, int]:
    """Wie elements(); kürzt den Zeitraum, wenn Horizons für den Körper weniger hat."""
    for _ in range(4):
        try:
            return elements(command, julian_day(first, 1, 1.0), julian_day(last, 1, 1.0), steps), first, last
        except RuntimeError as err:
            before = re.search(r"prior to A\.D\. (\d{4})", str(err))
            after = re.search(r"after A\.D\. (\d{4})", str(err))
            if before:
                first = int(before.group(1)) + 1
            elif after:
                last = int(after.group(1)) - 1
            else:
                raise
    raise RuntimeError(f"kein nutzbarer Zeitraum für {command}")


def small_body(key: str, command: str, first: int, last: int, steps: int) -> dict:
    rows, first, last = elements_clipped(command, first, last, steps)
    windows = [(first, last)]
    for low, high in ((1800, 2200), (1900, 2100), (1950, 2050), (1980, 2040), (2000, 2029)):
        low, high = max(low, first), min(high, last)
        if (low, high) not in windows and high - low >= 25:
            windows.append((low, high))
    best = None
    for low, high in windows:
        subset = [row for row in rows if low - 0.01 <= year_of(row[0]) <= high + 0.01]
        if len(subset) < 20:
            continue
        el, extra, worst = fit_small_body(subset, periodic=False, quadratic=False)
        if high - low >= 100:
            # Der Zusatzterm lohnt nur, wenn er den Fehler deutlich drückt. Das
            # T²-Glied ist außerhalb des Zeitraums gefährlich und bleibt deshalb
            # langen Zeiträumen vorbehalten (JPL macht es bei den äußeren Planeten so).
            el2, extra2, worst2 = fit_small_body(subset, periodic=True, quadratic=high - low >= 2000)
            if worst2 < 0.75 * worst:
                el, extra, worst = el2, extra2, worst2
        candidate = {"el": el, "extra": extra, "valid": [low, high], "err": worst}
        if best is None or worst < best["err"]:
            best = candidate
        if worst <= MAX_ERROR_DEG:
            best = candidate
            break
    term = ""
    if best["extra"]:
        term = f", Zusatzterm mit Periode {36000.0 / best['extra'][3]:.0f} Jahre" if best["extra"][3] else ", mit T²-Glied"
    print(f"   {key:10s} geprüft {best['valid'][0]}–{best['valid'][1]}, größter Fehler {best['err']:.2f}°{term}")
    return best


# --------------------------------------------------------------------------
# Monde anpassen
# --------------------------------------------------------------------------
def cross(u, v):
    return (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])


def norm(u):
    return math.sqrt(sum(a * a for a in u))


def fit_moon(key: str, command: str, center: str) -> dict:
    rows = vector_series(command, center, julian_day(MOON_SPAN[0], 1, 1.0),
                         julian_day(MOON_SPAN[1], 1, 1.0), MOON_STEP_DAYS)
    normal = [0.0, 0.0, 0.0]
    rates, radii = [], []
    for row in rows:
        r, v = row[1:4], row[4:7]
        h = cross(r, v)
        hn = norm(h)
        for axis in range(3):
            normal[axis] += h[axis] / hn
        rates.append(math.degrees(hn / (norm(r) ** 2)))
        radii.append(norm(r))
    length = norm(normal)
    normal = [c / length for c in normal]
    inc = math.acos(normal[2])
    node = math.atan2(normal[0], -normal[1])
    n_axis = (math.cos(node), math.sin(node), 0.0)
    m_axis = (-math.sin(node) * math.cos(inc), math.cos(node) * math.cos(inc), math.sin(inc))
    prior = sum(rates) / len(rates)
    phase = []
    for index, row in enumerate(rows):
        r = row[1:4]
        raw = math.degrees(math.atan2(sum(a * b for a, b in zip(r, m_axis)), sum(a * b for a, b in zip(r, n_axis))))
        if index:
            predicted = phase[-1] + prior * (row[0] - rows[index - 1][0])
            raw += 360.0 * round((predicted - raw) / 360.0)
        phase.append(raw)
    days = [row[0] - J2000 for row in rows]
    u0, rate = linear_fit(days, phase)
    worst = max(abs(p - (u0 + rate * d)) for p, d in zip(phase, days))
    if worst > 120.0:
        raise RuntimeError(f"{key}: Phasenanpassung misslungen (Rest {worst:.0f}°)")

    # Zwei bekannte Effekte sprengen die gleichförmige Bewegung: Gezeiten
    # beschleunigen Phobos (T²-Glied), und Mimas pendelt in seiner Resonanz mit
    # Tethys um gut 40° (periodischer Term). Beides nur, wenn es deutlich hilft.
    extra = None
    T = [d / 36525.0 for d in days]
    ones = [1.0] * len(T)
    for quadratic, periodic in ((True, False), (False, True), (True, True)):
        columns = [ones, days] + ([[t * t for t in T]] if quadratic else [])
        f = 0.0
        if periodic:
            thin = slice(None, None, 4)
            best = None
            period = 5.0
            while period <= 300.0:
                trial = 36000.0 / period
                trial_columns = [c[thin] for c in columns] + [
                    [math.cos(math.radians(trial * t)) for t in T[thin]],
                    [math.sin(math.radians(trial * t)) for t in T[thin]]]
                _coef, rest = least_squares(trial_columns, phase[thin])
                if best is None or rest < best[0]:
                    best = (rest, trial)
                period *= 1.01
            f = best[1]
            columns = columns + [[math.cos(math.radians(f * t)) for t in T],
                                 [math.sin(math.radians(f * t)) for t in T]]
        coef, _rest = least_squares(columns, phase)
        fitted = [sum(c * column[k] for c, column in zip(coef, columns)) for k in range(len(T))]
        candidate = max(abs(p - q) for p, q in zip(phase, fitted))
        if candidate < 0.75 * worst and worst > 1.0:
            worst, u0, rate = candidate, coef[0], coef[1]
            b = coef[2] if quadratic else 0.0
            extra = [b, coef[-2] if periodic else 0.0, coef[-1] if periodic else 0.0, f]

    tilt = max(angle_between(cross(row[1:4], row[4:7]), normal) for row in rows)
    a_km = sum(radii) / len(radii)
    note = ""
    if extra:
        note = ", mit " + " und ".join(
            part for part, used in (("T²-Glied", extra[0]), (f"Term der Periode {36000.0 / extra[3]:.0f} Jahre"
                                                               if extra[3] else "", extra[3])) if used)
    print(f"   {key:10s} Umlauf {360.0 / abs(rate):9.5f} d, größter Phasenfehler {worst:5.1f}°, "
          f"Bahnebene schwankt {tilt:4.1f}°{note}")
    return {"a": a_km, "n": rate, "u0": u0 % 360.0, "i": math.degrees(inc), "node": math.degrees(node) % 360.0,
            "extra": extra, "valid": list(MOON_SPAN), "err": max(worst, tilt)}


# --------------------------------------------------------------------------
# Ausgabe
# --------------------------------------------------------------------------
def rounded(values: list[float], digits: int = 8) -> list[float]:
    return [round(value, digits) for value in values]


def js_object(entries: dict[str, dict]) -> str:
    lines = []
    for key, value in entries.items():
        lines.append(f"  {key}: {json.dumps(value, separators=(', ', ': '))},")
    return "{\n" + "\n".join(lines) + "\n}"


def main() -> None:
    today = dt.date.today().isoformat()
    print("Planeten (JPL-Tabelle 2a/2b)")
    planets = planet_tables()
    planet_out = {}
    for key, _label, _command in PLANETS:
        entry = {"el": planets[key]["el"]}
        if "extra" in planets[key]:
            entry["extra"] = planets[key]["extra"]
        planet_out[key] = entry

    print("Kleinkörper (Anpassung an JPL Horizons)")
    small_out = {}
    for key, command, first, last, steps in SMALL_BODIES:
        fitted = small_body(key, command, first, last, steps)
        small_out[key] = {"el": rounded(fitted["el"])}
        if fitted["extra"]:
            small_out[key]["extra"] = rounded(fitted["extra"])
        small_out[key].update({"valid": fitted["valid"], "err": round(fitted["err"], 2)})

    print("Monde (Anpassung an JPL Horizons)")
    moon_out = {}
    for key, command, center, parent in MOONS:
        fitted = fit_moon(key, command, center)
        moon_out[key] = {"parent": parent, "a": round(fitted["a"], 1), "n": round(fitted["n"], 9),
                         "u0": round(fitted["u0"], 4), "i": round(fitted["i"], 4),
                         "node": round(fitted["node"], 4)}
        if fitted["extra"]:
            moon_out[key]["extra"] = rounded(fitted["extra"], 6)
        moon_out[key].update({"valid": fitted["valid"], "err": round(fitted["err"], 1)})

    print("Prüfwerte")
    reference = {"generated": today, "source": "NASA JPL Horizons API (ecliptic J2000, TDB)",
                 "heliocentric": [], "moons": [], "luna": []}
    planet_dates = [julian_day(-2000, 1, 1.5), julian_day(1, 1, 1.5), julian_day(1125, 1, 1.5),
                    julian_day(1600, 1, 1.5), julian_day(1900, 1, 1.5), J2000,
                    julian_day(2026, 11, 28.5), julian_day(2200, 1, 1.5), julian_day(2900, 1, 1.5)]
    for key, _label, command in PLANETS:
        for row in vectors(command, "500@10", planet_dates, "AU-D"):
            reference["heliocentric"].append({"id": key, "jd": row[0], "pos": rounded(row[1:4], 9)})
    for key, command, first, last, _steps in SMALL_BODIES:
        low, high = small_out[key]["valid"]
        years = [y for y in (1, 1125, 1600, 1700, 1800, 1900, 1950, 2000, 2050, 2100, 2200, 2900) if low <= y <= high]
        start, stop = julian_day(low, 1, 1.0), julian_day(high, 1, 1.0)
        inside = [start + (stop - start) * k / 5.0 for k in (1, 2, 3, 4)]  # auch bei kurzem Zeitraum genug
        dates = sorted([julian_day(y, 3, 17.25) for y in years] + inside + [julian_day(2026, 11, 28.5)])
        for row in vectors(command, "500@10", dates, "AU-D"):
            reference["heliocentric"].append({"id": key, "jd": row[0], "pos": rounded(row[1:4], 9)})
    moon_dates = [julian_day(y, 6, 9.37) for y in (1900, 1950, 2000, 2050, 2099)] + [julian_day(2026, 11, 28.5)]
    for key, command, center, _parent in MOONS:
        for row in vectors(command, center, moon_dates, "KM-D"):
            reference["moons"].append({"id": key, "jd": row[0], "pos": rounded(row[1:4], 1)})
    luna_dates = [julian_day(-2000, 1, 1.5), julian_day(1125, 1, 1.5), julian_day(1600, 1, 1.5),
                  julian_day(1900, 1, 1.5), J2000, julian_day(2026, 11, 28.5), julian_day(2100, 1, 1.5)]
    for row in vectors("301", "500@399", luna_dates, "KM-D"):
        reference["luna"].append({"jd": row[0], "pos": rounded(row[1:4], 1)})

    header = (
        "// Generated by scripts/build_solar_system_data.py on " + today + " — do not edit by hand.\n"
        "//\n"
        "// PLANETS: NASA JPL, \"Approximate Positions of the Planets\" (Standish and Williams),\n"
        "//   Table 2a/2b, valid 3000 BC to 3000 AD. el = [a, a', e, e', I, I', L, L', peri, peri',\n"
        "//   node, node'] in au and degrees, rates per Julian century from J2000; extra = [b, c, s, f].\n"
        "// SMALL_BODIES: the same numbers (extra where it helps), fitted to osculating elements\n"
        "//   from NASA JPL Horizons.\n"
        "//   valid = years the fit was checked for, err = largest angular error in that span (degrees).\n"
        "// MOONS: circular orbit in a fixed plane, fitted to JPL Horizons. a in km, n in degrees per\n"
        "//   day, u0 = argument of latitude at J2000, i and node of the orbit plane (ecliptic J2000);\n"
        "//   extra = [b, c, s, f] adds b·T² + c·cos(f·T) + s·sin(f·T) degrees, T in centuries.\n"
    )
    os.makedirs(os.path.dirname(OUT_DATA), exist_ok=True)
    with open(OUT_DATA, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(header)
        fh.write(f'export const GENERATED = "{today}";\n\n')
        fh.write("export const PLANETS = " + js_object(planet_out) + ";\n\n")
        fh.write("export const SMALL_BODIES = " + js_object(small_out) + ";\n\n")
        fh.write("export const MOONS = " + js_object(moon_out) + ";\n")
    os.makedirs(os.path.dirname(OUT_REFERENCE), exist_ok=True)
    with open(OUT_REFERENCE, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(reference, fh, indent=1)
        fh.write("\n")
    print(f"geschrieben: {os.path.relpath(OUT_DATA, ROOT)}, {os.path.relpath(OUT_REFERENCE, ROOT)}")


if __name__ == "__main__":
    main()
