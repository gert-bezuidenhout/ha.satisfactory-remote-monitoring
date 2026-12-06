const slug = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const amount = (hass, value) => {
  const number = value != null && String(value).trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? number.toLocaleString(hass.language) : "—";
};

export function stockRecords(hass, config = {}) {
  const records = [];
  for (const state of Object.values(hass.states || {})) {
    if (!state.entity_id?.startsWith("sensor.")) continue;
    if (config.entity_prefix && !state.entity_id.startsWith(config.entity_prefix)) continue;
    const attrs = state.attributes || {};
    const device = hass.entities?.[state.entity_id]?.device_id;
    if (config.device_id && device !== config.device_id) continue;
    if (Array.isArray(attrs.stock_inventory)) {
      const inventory = new Map();
      for (const stack of attrs.stock_inventory) {
        if (!stack || typeof stack.ClassName !== "string") continue;
        const number = typeof stack.Amount === "number" && Number.isFinite(stack.Amount) ? stack.Amount : NaN;
        const previous = inventory.get(stack.ClassName);
        inventory.set(stack.ClassName, {
          key: stack.ClassName, name: stack.Name || stack.ClassName,
          value: (previous?.value ?? 0) + number,
        });
      }
      for (const item of inventory.values()) records.push({
        ...item, id: state.entity_id, slug: slug(item.name), source: "player",
        server: device || state.entity_id.replace(/_health$/, ""),
        location: "Player · " + (attrs.stock_player || "Unknown") +
          (attrs.stock_player_online === false ? " (offline)" : ""),
      });
    }
    const match = /_(world|depot)_stock$/.exec(state.entity_id);
    const drop = state.entity_id.endsWith("_getdroppod_response_records");
    if (!attrs.stock_source && !match && !drop) continue;
    const source = attrs.stock_source || match?.[1] || "crash";
    const suffix = source === "crash" ? "getdroppod_response_records" : source + "_stock";
    const label = (attrs.friendly_name || state.entity_id.split(".")[1])
      .replace(/^Satisfactory\s*\([^)]*\)\s*/i, "")
      .replace(/ (?:world|depot) stock$/i, "");
    const name = source === "crash" ? "Drop Pods Reported" : attrs.stock_name || label;
    const itemSlug = slug(name);
    const key = attrs.stock_item || itemSlug;
    const server = device || state.entity_id.slice(0, -suffix.length - itemSlug.length - 1);
    const location = attrs.stock_location || (source === "depot" ? "Dimensional Depot" : source === "world" ? "World stock" : "Crash sites");
    const base = state.entity_id.replace(/_stock$/, "");
    records.push({
      id: state.entity_id, key, slug: itemSlug, name, source, location, server,
      value: state.state,
      capacity: source === "depot" ? hass.states[base + "_capacity"]?.state : undefined,
      fill: source === "depot" ? hass.states[base + "_fill"]?.state : undefined,
      low: hass.states[state.entity_id.replace(/^sensor\./, "binary_sensor.") + "_low_stock"]?.state === "on",
    });
  }
  // Container metadata carries the item class. Reuse the item display name where available.
  const names = new Map(records.filter(row => row.source !== "storage").map(row => [row.key, row.name]));
  for (const row of records) if (row.source === "storage" && names.has(row.key)) {
    row.name = names.get(row.key);
    row.slug = slug(row.name);
  }
  return records.sort((a, b) => a.name.localeCompare(b.name) || a.location.localeCompare(b.location));
}

export function registerStockCard(sections) {
  const presets = Object.values(sections).flat().map(([key, name, suffix]) =>
    ({ key: slug(name), name, image: key, suffix }));
  class StockCard extends HTMLElement {
    static getStubConfig() { return {}; }
    static getConfigElement() { return document.createElement("satisfactory-stock-editor"); }
    constructor() { super(); this.attachShadow({ mode: "open" }); }
    setConfig(config) {
      if (config.items != null && (!Array.isArray(config.items) || config.items.some(item => typeof item !== "string")))
        throw new Error("items must be a list of item names or class IDs");
      this.config = config;
      this.render();
    }
    set hass(hass) { this.currentHass = hass; this.render(); }
    getCardSize() { return Math.max(2, (this.config?.items?.length || 10) * 0.6); }
    render() {
      if (!this.currentHass || !this.config) return;
      const hass = this.currentHass;
      const records = stockRecords(hass, this.config);
      const selected = this.config.items || presets.map(item => item.key);
      const root = this.shadowRoot;
      root.innerHTML = `<style>
        ha-card{padding:16px}h2{font-size:1.15rem;margin:0 0 14px}
        section{border-top:1px solid var(--divider-color);padding:12px 0}
        header{display:flex;align-items:center;gap:10px;font-weight:600}
        img,ha-icon{width:36px;height:36px;object-fit:contain;--mdc-icon-size:30px}
        .row{display:flex;justify-content:space-between;gap:12px;margin:8px 0 0 46px}
        .location{color:var(--secondary-text-color)}.value{text-align:right;font-variant-numeric:tabular-nums}
        .low{color:var(--warning-color,#ffb74d)}small{display:block;color:var(--secondary-text-color)}
      </style><ha-card><h2></h2><div></div></ha-card>`;
      root.querySelector("h2").textContent = this.config.title || "Satisfactory Stock Levels";
      const body = root.querySelector("ha-card > div");
      for (const selection of selected) {
        const rows = records.filter(row => row.key === selection || row.slug === slug(selection));
        const preset = presets.find(item => item.key === slug(selection) || item.name === selection);
        const section = document.createElement("section");
        const header = document.createElement("header");
        if (preset) {
          const icon = document.createElement("img");
          const url = new URL(`./stock/${preset.image}.${preset.image === "drop-pod" ? "jpeg" : "webp"}`, import.meta.url);
          url.search = new URL(import.meta.url).search;
          icon.src = url.href; icon.alt = "";
          header.append(icon);
        } else {
          const icon = document.createElement("ha-icon"); icon.setAttribute("icon", "mdi:package-variant");
          header.append(icon);
        }
        const name = document.createElement("span");
        name.textContent = rows[0]?.name || preset?.name || selection;
        header.append(name); section.append(header);
        for (const row of rows) {
          const line = document.createElement("div"); line.className = "row";
          const location = document.createElement("span"); location.className = "location";
          const serverName = hass.devices?.[row.server]?.name_by_user || hass.devices?.[row.server]?.name;
          location.textContent = row.location + (!this.config.device_id && serverName ? " · " + serverName : "");
          const value = document.createElement("span"); value.className = row.low ? "value low" : "value";
          value.textContent = amount(hass, row.value) +
            (row.capacity != null ? " / " + amount(hass, row.capacity) : "") +
            (row.fill != null ? " · " + amount(hass, row.fill) + "%" : "");
          if (row.low) { const low = document.createElement("small"); low.textContent = "Low stock"; value.append(low); }
          line.append(location, value); section.append(line);
        }
        if (!rows.length) {
          const empty = document.createElement("small"); empty.textContent = "No monitored stock reading"; section.append(empty);
        }
        body.append(section);
      }
      if (!selected.length) body.textContent = "Choose items in the card configuration.";
    }
  }
  class StockEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); }
    setConfig(config) { this.config = config; this.render(); }
    set hass(hass) { this.currentHass = hass; this.render(); }
    save(change) {
      this.config = { ...this.config, ...change };
      this.dispatchEvent(new CustomEvent("config-changed", {
        detail: { config: this.config }, bubbles: true, composed: true,
      }));
      this.render();
    }
    render() {
      if (!this.config || !this.currentHass) return;
      const signature = JSON.stringify([this.config, stockRecords(this.currentHass)]);
      if (signature === this.signature) return;
      this.signature = signature;
      const root = this.shadowRoot;
      root.innerHTML = `<style>label{display:block;margin:10px 0}select,input{max-width:100%}p{font-size:.85rem;color:var(--secondary-text-color)}</style><label>Server <select></select></label><p>Choose items to show their monitored world, depot, container, and player stock. Enable inventory endpoints and select players in the integration first.</p><div></div>`;
      const servers = root.querySelector("select");
      servers.add(new Option("All servers", ""));
      const all = stockRecords(this.currentHass, {});
      for (const id of new Set(all.map(row => row.server))) {
        if (!this.currentHass.devices?.[id]) continue;
        const device = this.currentHass.devices[id];
        servers.add(new Option(device.name_by_user || device.name || id, id));
      }
      servers.value = this.config.device_id || "";
      servers.addEventListener("change", () => this.save({ device_id: servers.value }));
      const rows = stockRecords(this.currentHass, this.config);
      const choices = new Map(presets.map(item => [item.key, item.name]));
      for (const row of rows) choices.set(row.slug, row.name);
      const selected = this.config.items || presets.map(item => item.key);
      for (const item of selected) if (!choices.has(item) && !rows.some(row => row.key === item)) choices.set(item, item);
      const output = root.querySelector("div");
      for (const [key, name] of [...choices].sort((a,b) => a[1].localeCompare(b[1]))) {
        const aliases = rows.filter(row => row.slug === key).map(row => row.key);
        const label = document.createElement("label"), box = document.createElement("input");
        box.type = "checkbox"; box.checked = selected.includes(key) || aliases.some(id => selected.includes(id));
        box.addEventListener("change", () => this.save({
          items: box.checked ? [...selected, key] : selected.filter(id => id !== key && !aliases.includes(id)),
        }));
        label.append(box, document.createTextNode(name)); output.append(label);
      }
    }
  }
  if (!customElements.get("satisfactory-stock-card")) {
    customElements.define("satisfactory-stock-card", StockCard);
    customElements.define("satisfactory-stock-editor", StockEditor);
    (window.customCards ||= []).push({
      type:"satisfactory-stock-card", name:"Satisfactory Stock Locations",
      description:"Choose items and see their world, Dimensional Depot, monitored container, and player inventory stock.", preview:true,
    });
  }
}
