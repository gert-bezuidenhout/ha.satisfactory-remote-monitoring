"""Stable server names and in-place registry renames."""
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import slugify

from .coordinator import DOMAIN


def server_name(value):
    """Keep the integration namespace on every server."""
    value = value.strip()
    if not slugify(value):
        raise ValueError("Enter a server name")
    return value if value.casefold() == "satisfactory" or value.casefold().startswith("satisfactory ") else f"Satisfactory {value}"


def rename_plan(hass, entry, name):
    """Validate the whole rename before changing any registry entries."""
    prefix = slugify(name)
    if any(other.entry_id != entry.entry_id
           and slugify(other.data.get("server_name", other.title)) == prefix
           for other in hass.config_entries.async_entries(DOMAIN)):
        raise ValueError("Server name is already used")
    registry = er.async_get(hass)
    devices = dr.async_get(hass)
    prefixes = {slugify(entry.title), slugify(entry.data.get("server_name", entry.title))}
    entities = er.async_entries_for_config_entry(registry, entry.entry_id)
    for entity in entities:
        device = devices.async_get(entity.device_id) if entity.device_id else None
        if device and device.name:
            prefixes.add(slugify(device.name))
    plan = []
    targets = set()
    for entity in entities:
        domain, object_id = entity.entity_id.split(".", 1)
        old_prefix = next((old for old in sorted(prefixes, key=len, reverse=True)
                           if object_id.startswith(old + "_")), None)
        if not old_prefix:
            continue
        target = f"{domain}.{prefix}{object_id[len(old_prefix):]}"
        if target == entity.entity_id:
            continue
        if target in targets or registry.async_get(target) or hass.states.get(target):
            raise ValueError(f"Entity ID already exists: {target}")
        targets.add(target)
        plan.append((entity.entity_id, target))
    return plan


def apply_server_name(hass, entry, name):
    """Rename registered entities without replacing their unique IDs."""
    plan = rename_plan(hass, entry, name)
    registry = er.async_get(hass)
    for old, new in plan:
        registry.async_update_entity(old, new_entity_id=new)
    hass.config_entries.async_update_entry(
        entry, data={**entry.data, "server_name": name}, title=name
    )
