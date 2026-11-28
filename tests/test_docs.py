"""The README is the project's front page: it must list everything that ships."""
from __future__ import annotations

import re

from conftest import REPO_ROOT

# The file is tracked as readme.md; Windows does not care about the case, Linux does.
README = next(p for p in REPO_ROOT.iterdir() if p.name.lower() == "readme.md").read_text(encoding="utf-8")


def _english(value, default: str = "") -> str:
    if isinstance(value, dict):
        return str(value.get("en") or default)
    return str(value or default)


def test_readme_lists_every_time_system(discovered):
    missing = [
        calendar_id for calendar_id, info in discovered.items()
        if f"`sensor.alternative_time_{calendar_id}`" not in README
        or _english(info.get("name"), calendar_id) not in README
    ]
    assert not missing, missing


def test_readme_names_no_time_system_that_does_not_exist(discovered):
    listed = set(re.findall(r"\| `sensor\.alternative_time_([a-z0-9_]+)` \|", README))
    assert listed == set(discovered), listed ^ set(discovered)


def test_readme_counts_the_time_systems_correctly(discovered):
    counts = {int(n) for n in re.findall(r"\b(\d+) (?:alternative calendars|time systems)", README)}
    assert counts == {len(discovered)}, counts


def test_readme_describes_the_card_and_its_sources():
    for needle in (
        "type: custom:alternative-time-solar-system-card",
        "ssd.jpl.nasa.gov/planets/approx_pos.html",
        "ssd.jpl.nasa.gov/horizons",
        "docs/solar-system-card.jpg",
    ):
        assert needle in README, needle
    for picture in re.findall(r"/main/(docs/[\w.-]+)\)", README):
        assert (REPO_ROOT / picture).is_file(), picture
