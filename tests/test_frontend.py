"""The Solar System dashboard card that ships with the integration.

Packaging only: the files are complete, name their sources, and the card is
not registered where there is no web server. The maths is tested against
NASA JPL positions in tests_js/, the registration in a real Home Assistant
in tests_ha/.
"""
from __future__ import annotations

import importlib
import json
import re

from conftest import INTEGRATION, REPO_ROOT, FakeHass, run

FRONTEND = REPO_ROOT / "custom_components" / "alternative_time" / "frontend"


def test_every_file_the_card_imports_is_shipped():
    module = importlib.import_module(INTEGRATION)
    seen: set[str] = set()
    todo = [module.CARD_FILE]
    while todo:
        name = todo.pop()
        if name in seen:
            continue
        seen.add(name)
        assert (FRONTEND / name).is_file(), f"{name} is imported but missing"
        todo += re.findall(r'from\s+"\./([^"]+)"', (FRONTEND / name).read_text(encoding="utf-8"))
    # ... and nothing is shipped that the card does not load
    assert seen == {path.name for path in FRONTEND.iterdir()}


def test_every_body_has_orbit_data():
    table = (FRONTEND / "bodies.js").read_text(encoding="utf-8")
    data = (FRONTEND / "bodies-data.js").read_text(encoding="utf-8")
    bodies = re.findall(r'^\s*\["([a-z0-9]+)", "(planet|dwarf|asteroid|moon)"', table, re.M)
    assert len(bodies) > 40
    missing = [body for body, _kind in bodies if body != "moon" and not re.search(rf"^  {body}: \{{", data, re.M)]
    assert not missing, missing


def test_card_and_data_name_their_sources():
    card = (FRONTEND / "solar-system-card.js").read_text(encoding="utf-8")
    for needle in ("NASA JPL", "ssd.jpl.nasa.gov/planets/approx_pos.html", "ssd.jpl.nasa.gov/horizons", "Meeus"):
        assert needle in card, needle
    data = (FRONTEND / "bodies-data.js").read_text(encoding="utf-8")
    assert "NASA JPL" in data and "Standish" in data and re.search(r'GENERATED = "\d{4}-\d{2}-\d{2}"', data)


def test_reference_positions_come_from_jpl():
    reference = json.loads((REPO_ROOT / "tests_js" / "reference.json").read_text(encoding="utf-8"))
    assert "JPL Horizons" in reference["source"]
    assert len(reference["heliocentric"]) > 300 and len(reference["moons"]) > 100 and len(reference["luna"]) >= 5


def test_card_is_not_registered_without_a_web_server():
    module = importlib.import_module(INTEGRATION)
    hass = FakeHass()
    hass.data = {}
    run(module._async_register_card(hass))
    assert module._CARD_REGISTERED not in hass.data


def test_manifest_declares_what_the_card_uses():
    manifest = json.loads((FRONTEND.parent / "manifest.json").read_text(encoding="utf-8"))
    assert set(manifest["after_dependencies"]) == {"frontend", "http"}
