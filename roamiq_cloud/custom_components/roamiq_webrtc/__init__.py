from __future__ import annotations

import logging
import time
from datetime import datetime, timedelta, timezone

from homeassistant.components.web_rtc import async_register_ice_servers
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from webrtc_models import RTCIceServer

from .const import DOMAIN
from .relay import RELAY_FILE_NAME, read_relay, servers_now

_LOGGER = logging.getLogger(__name__)

RELOAD_INTERVAL = timedelta(seconds=60)

__all__ = ["DOMAIN"]


def _when(epoch: float | None) -> str:
    if epoch is None:
        return "unknown"
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat(timespec="seconds")


class RelayServers:






    def __init__(self, hass: HomeAssistant, path: str) -> None:
        self._hass = hass
        self._path = path
        self._servers: list[dict] = []
        self._expires_at: float | None = None
        self._key = None
        self._expiry_logged = False

    async def async_reload(self, _now: datetime | None = None) -> None:
        try:
            key, parsed = await self._hass.async_add_executor_job(read_relay, self._path, self._key)
        except OSError as err:
            _LOGGER.warning("Could not read the camera relay file %s: %s", self._path, err)
            self._key, self._servers, self._expires_at = None, [], None
            return
        if parsed is None:
            return
        if key is None:
            if self._key is not None:
                _LOGGER.info("Camera relay file removed; cameras use their usual connection")
            self._key, self._servers, self._expires_at = None, [], None
            return
        self._key = key
        self._servers, self._expires_at = parsed
        self._expiry_logged = False
        if self._servers:
            _LOGGER.info("Camera relay credentials loaded; they expire at %s", _when(self._expires_at))
        else:
            _LOGGER.info("No camera relay credentials for this hub; cameras use their usual connection")

    @callback
    def ice_servers(self) -> list[RTCIceServer]:

        live = servers_now(self._servers, self._expires_at, time.time())
        if not live and self._servers and not self._expiry_logged:
            self._expiry_logged = True
            _LOGGER.warning(
                "Camera relay credentials expired at %s and no new ones arrived from the "
                "ROAMiQ Cloud add-on; cameras fall back to HLS until it refreshes them",
                _when(self._expires_at),
            )
        return [
            RTCIceServer(urls=s["urls"], username=s.get("username"), credential=s.get("credential"))
            for s in live
        ]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    relay = RelayServers(hass, hass.config.path(RELAY_FILE_NAME))
    await relay.async_reload()
    entry.async_on_unload(async_register_ice_servers(hass, relay.ice_servers))
    entry.async_on_unload(async_track_time_interval(hass, relay.async_reload, RELOAD_INTERVAL))
    entry.runtime_data = relay
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return True
