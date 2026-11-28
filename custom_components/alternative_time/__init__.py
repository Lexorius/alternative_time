"""The Alternative Time integration."""
from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [Platform.SENSOR]

# The Solar System dashboard card ships with the integration: the files in
# frontend/ are served under this URL and loaded by every dashboard.
FRONTEND_DIR = Path(__file__).parent / "frontend"
FRONTEND_URL = "/alternative_time_frontend"
CARD_FILE = "solar-system-card.js"
_CARD_REGISTERED = f"{DOMAIN}_card_registered"


async def _async_register_card(hass: HomeAssistant) -> None:
    """Serve the dashboard card and tell the frontend to load it (once).

    Skipped when Home Assistant runs without web server or frontend; the
    sensors do not need either.
    """
    if hass.data.get(_CARD_REGISTERED):
        return
    if getattr(hass, "http", None) is None or "frontend" not in hass.config.components:
        return
    from homeassistant.components.frontend import add_extra_js_url
    from homeassistant.components.http import StaticPathConfig
    from homeassistant.loader import async_get_integration

    hass.data[_CARD_REGISTERED] = True
    # No long-lived cache headers: the card imports its sibling files by
    # relative path, and those must be re-checked after an update.
    await hass.http.async_register_static_paths(
        [StaticPathConfig(FRONTEND_URL, str(FRONTEND_DIR), False)]
    )
    version = (await async_get_integration(hass, DOMAIN)).version
    add_extra_js_url(hass, f"{FRONTEND_URL}/{CARD_FILE}?v={version}")
    _LOGGER.debug("Solar System card registered at %s", FRONTEND_URL)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Alternative Time from a config entry."""
    try:
        await _async_register_card(hass)
    except Exception:  # noqa: BLE001 — a missing card must not take the sensors down
        _LOGGER.exception("Could not register the Solar System card")

    # Reload the entry whenever its data/options change (options flow).
    # Without this, edits made under "Configure" only took effect after a
    # Home Assistant restart. The listener is unregistered on unload.
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))

    # Let failures propagate: HA records the error and the entry state.
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Handle config entry updates by reloading the entry."""
    _LOGGER.debug("Config entry %s updated — reloading", entry.title)
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)

    if unload_ok:
        # Drop it from the sensor platform's registries, otherwise removed
        # entries stay referenced for the lifetime of the process.
        from .sensor import forget_config_entry
        forget_config_entry(entry.entry_id)

    return unload_ok
