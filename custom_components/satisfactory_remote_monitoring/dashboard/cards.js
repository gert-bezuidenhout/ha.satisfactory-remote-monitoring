// Wait for Home Assistant to initialize its custom element registry.
await customElements.whenDefined("home-assistant");

const playerName = state => (state.attributes.friendly_name || state.entity_id.split(".")[1])
  .replace(/^Satisfactory\s*\([^)]*\)\s*/i, "").replace(/(?:\s+|_)(?:health|online|dead)$/i, "");

function discoverPlayers(states = {}) {
  const players = new Map();
  for (const state of Object.values(states)) {
    const match = /^(sensor|binary_sensor)\.(satisfactory_.+)_(health|online|dead)$/.exec(state.entity_id);
    if (!match) continue;
    const [, domain, base, metric] = match;
    if ((metric === "health") !== (domain === "sensor")) continue;
    const id = `sensor.${base}_health`;
    if (metric === "health" || !players.has(id)) players.set(id, playerName(state));
  }
  return [...players].sort((a, b) => a[1].localeCompare(b[1]));
}

class SatisfactoryPlayerRow extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `
      <style>
        ha-card { padding: 16px; display: grid; gap: 10px; }
        header { display:flex; justify-content:space-between; align-items:center; gap:8px; }
        strong { overflow-wrap:anywhere; }
        #status, #hp { font-size: 0.85rem; }
        #hp { text-align:right; color:var(--secondary-text-color); }
        #bar { display:grid; grid-template-columns:24px repeat(10,minmax(0,1fr));
          gap:4px; align-items:center; padding:7px; background:#191919; }
        .slot { display:grid; grid-template-rows:18px 2px; gap:3px; }
        .slot > i { background:linear-gradient(to right,#fff var(--fill),#656565 var(--fill)); }
        .slot > b { background:#f39a32; }

      </style>
      <ha-card>
        <header><strong></strong><span id="status"></span></header>
        <div id="bar" role="img">
          <ha-icon icon="mdi:heart-pulse" style="--mdc-icon-size:22px"></ha-icon>
          ${'<span class="slot"><i></i><b></b></span>'.repeat(10)}
        </div>
        <div id="hp"></div>

      </ha-card>`;
  }

  setConfig(config) {
    this.config = config;
    this.render();
  }

  set hass(hass) {
    this.currentHass = hass;
    this.render();
  }

  getCardSize() { return 2; }

  render() {
    if (!this.config || !this.currentHass) return;
    const root = this.shadowRoot;
    const id = this.config.entity || "";
    const states = this.currentHass.states;
    const player = states[id];
    const base = id.replace(/^sensor\./, "").replace(/_health$/, "");
    const online = states[`binary_sensor.${base}_online`]?.state;
    const dead = states[`binary_sensor.${base}_dead`]?.state === "on";
    const raw = player?.state;
    const known = Boolean(raw?.trim()) && Number.isFinite(Number(raw));
    const hp = known ? Math.max(0, Math.min(100, Number(raw))) : 0;
    const playerState = player || states[`binary_sensor.${base}_online`] || states[`binary_sensor.${base}_dead`];
    root.querySelector("strong").textContent = playerState ? playerName(playerState)
      : id ? "Player unavailable" : "Select a player";
    const status = root.getElementById("status");
    const presence = online === "on" ? "Online" : online === "off" ? "Offline" : "Status unavailable";
    status.textContent = dead ? `${presence} � Dead` : presence;
    status.style.color = dead ? "#ff4848" : online === "on" ? "#65d98a" : "var(--secondary-text-color)";
    root.querySelector("ha-icon").style.color = dead ? "#ff3131" : "#fff";
    root.getElementById("bar").setAttribute("aria-label", known ? `${Math.ceil(hp)} of 100 HP` : "Health unavailable");
    root.getElementById("hp").textContent = `${known ? Math.ceil(hp) : "-"} / 100 HP`;
    root.querySelectorAll(".slot").forEach((slot, index) => {
      const fill = Math.max(0, Math.min(10, hp - index * 10)) * 10;
      slot.style.setProperty("--fill", `${fill}%`);
    });
  }
}


function selectedPlayers(config) {
  const ids = Array.isArray(config?.entities) ? config.entities : [config?.entity];
  return [...new Set(ids.filter(id => typeof id === "string" && id))];
}

class SatisfactoryPlayerCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("satisfactory-player-editor");
  }

  static getStubConfig(hass) {
    return { entity: discoverPlayers(hass?.states)[0]?.[0] || "" };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML =
      '<style>:host{display:grid;gap:8px;min-width:0}</style><div id="rows" style="display:grid;gap:8px"></div>';
  }

  setConfig(config) {
    const ids = selectedPlayers(config);
    this.size = Math.max(1, ids.length);
    const rows = ids.length ? ids : [""];
    this.shadowRoot.getElementById("rows").replaceChildren(...rows.map(entity => {
      const row = document.createElement("satisfactory-player-row");
      row.setConfig({ entity });
      if (this.currentHass) row.hass = this.currentHass;
      return row;
    }));
  }

  set hass(hass) {
    this.currentHass = hass;
    for (const row of this.shadowRoot.getElementById("rows").children) row.hass = hass;
  }

  getCardSize() { return 2 * (this.size || 1); }
}

class SatisfactoryPlayerEditor extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        #choices { display:grid; gap:8px; margin:6px 0 8px; }
        .choice { display:flex; gap:8px; }
        select { flex:1; min-width:0; padding:10px; color:var(--primary-text-color);
          background:var(--card-background-color); border:1px solid var(--divider-color); }
        button { padding:8px; color:var(--primary-color); background:transparent;
          border:1px solid var(--divider-color); border-radius:4px; cursor:pointer; }
        button:disabled { opacity:.45; cursor:default; }
      </style>
      <div>Players</div><div id="choices"></div><button id="add" type="button">+ Add player</button>`;
    this.add = root.getElementById("add");
    this.add.addEventListener("click", () => {
      const ids = selectedPlayers(this.config);
      const next = discoverPlayers(this.currentHass?.states).find(([id]) => !ids.includes(id));
      if (next) this.save([...ids, next[0]]);
    });
  }

  setConfig(config) {
    this.config = config;
    this.refresh();
  }

  set hass(hass) {
    this.currentHass = hass;
    this.refresh();
  }

  save(ids) {
    const { entity, entities, ...config } = this.config || {};
    this.config = { ...config, entities: ids };
    this.refresh();
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: this.config }, bubbles: true, composed: true,
    }));
  }

  refresh() {
    const ids = selectedPlayers(this.config);
    const players = discoverPlayers(this.currentHass?.states);
    const signature = JSON.stringify([ids, players]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.add.disabled = !players.some(([id]) => !ids.includes(id));
    const choices = this.shadowRoot.getElementById("choices");
    choices.replaceChildren();
    for (const [index, selected] of (ids.length ? ids : [""]).entries()) {
      const row = document.createElement("div");
      row.className = "choice";
      const select = document.createElement("select");
      select.setAttribute("aria-label", `Player ${index + 1}`);
      if (!selected) select.add(new Option("Select a player", ""));
      for (const [id, name] of players)
        if (id === selected || !ids.includes(id)) select.add(new Option(name, id));
      if (selected && !players.some(([id]) => id === selected))
        select.add(new Option(`${selected} (unavailable)`, selected));
      select.value = selected;
      select.addEventListener("change", () => {
        const updated = [...ids];
        updated[index] = select.value;
        this.save(updated.filter(Boolean));
      });
      row.append(select);
      if (selected) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", `Remove player ${index + 1}`);
        remove.addEventListener("click", () => this.save(ids.filter(id => id !== selected)));
        row.append(remove);
      }
      choices.append(row);
    }
  }
}

if (!customElements.get("satisfactory-player-card")) {
customElements.define("satisfactory-player-row", SatisfactoryPlayerRow);
customElements.define("satisfactory-player-card", SatisfactoryPlayerCard);
customElements.define("satisfactory-player-editor", SatisfactoryPlayerEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "satisfactory-player-card",
  name: "Satisfactory Player Health (Selected)",
  description: "Choose one or more players to see their health bars and online status.",
  preview: true,
});
}

class SatisfactorySummaryCard extends HTMLElement {
  constructor() { super(); this.attachShadow({mode:"open"}); }
  setConfig(config) { this.config=config; this.render(); }
  set hass(hass) { this.currentHass=hass; this.render(); }
  getCardSize() { return 3; }
  render() {
    if(!this.config || !this.currentHass) return;
    const id=this.config.entity || Object.keys(this.currentHass.states).sort().find(id =>
      /^sensor\\.satisfactory(?:_.+)?_sink_coupons$/.test(id));
    const value=this.currentHass.states[id]?.state;
    this.shadowRoot.innerHTML=`<style>
      ha-card{padding:16px;text-align:center}
      .ticket{position:relative;aspect-ratio:444/224;max-width:444px;margin:auto;container-type:inline-size}
      img{display:block;width:100%}
      output{position:absolute;top:59.5%;left:50%;transform:translate(-50%,-50%);color:white;font:700 clamp(14px,13cqw,57px)/1 Roboto,Arial,sans-serif}
      </style><ha-card><div class="ticket"><img alt="FICSIT Printable Coupons"><output></output></div></ha-card>`;
    const image=new URL("./coupon-popup.png",import.meta.url);image.search=new URL(import.meta.url).search;
    this.shadowRoot.querySelector("img").src=image.href;
    this.shadowRoot.querySelector("output").textContent=/^\\d+(?:\\.0+)?$/.test(value || "")?value.split(".")[0]:"—";
  }
}

for (const [type, name, description] of [
  ["satisfactory-coupons-card", "Satisfactory Printable Coupons",
    "Display the current printable coupon count on a FICSIT ticket."],
]) {
  if (!customElements.get(type)) {
    customElements.define(type, class extends SatisfactorySummaryCard {
      static getStubConfig() { return {}; }
    });
    (window.customCards ||= []).push({ type, name, description, preview: true });
  }
}

class SatisfactoryPlayersCard extends HTMLElement {
  static getStubConfig() { return {}; }

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `
      <style>
        ha-card { padding: 12px; }
        h2 { margin: 0 0 8px; font-size: 1rem; }
        #players { display: grid; gap: 8px; }
        p { margin: 0; color: var(--secondary-text-color); }
        p[hidden] { display: none; }
        satisfactory-player-card {
          display: block;
          --ha-card-border-width: 0px;
          --ha-card-box-shadow: none;
        }
      </style>
      <ha-card><h2>Satisfactory Players</h2><div id="players"></div>
        <p hidden>No Satisfactory players found.</p></ha-card>`;
  }

  setConfig() {}

  set hass(hass) {
    const players = discoverPlayers(hass.states);
    const list = this.shadowRoot.getElementById("players");
    const ids = players.map(([id]) => id);
    const signature = JSON.stringify(ids);
    if (signature !== this.playerSignature) {
      list.replaceChildren(...ids.map(entity => {
        const card = document.createElement("satisfactory-player-card");
        card.setConfig({ entity });
        return card;
      }));
      this.playerSignature = signature;
    }
    for (const card of list.children) card.hass = hass;
    this.shadowRoot.querySelector("p").hidden = ids.length > 0;
  }

  getCardSize() {
    return 1 + 2 * this.shadowRoot.getElementById("players").childElementCount;
  }
}

if (!customElements.get("satisfactory-players-card")) {
  customElements.define("satisfactory-players-card", SatisfactoryPlayersCard);
  (window.customCards ||= []).push({
    type: "satisfactory-players-card",
    name: "Satisfactory Player Health (All)",
    description: "Automatically show health bars and online status for all detected players.",
    preview: true,
  });
}

const stockSections = {
  "Alien materials": [
    [
      "stinger-remains",
      "Stinger Remains"
    ],
    [
      "spitter-remains",
      "Spitter Remains"
    ],
    [
      "hog-remains",
      "Hog Remains"
    ],
    [
      "hatcher-remains",
      "Hatcher Remains"
    ],
    [
      "alien-protein",
      "Alien Protein"
    ],
    [
      "alien-dna-capsule",
      "Alien DNA Capsule"
    ]
  ],
  "Crash sites": [
    [
      "drop-pod",
      "Drop Pods Reported",
      "getdroppod_response_records"
    ],
    [
      "hard-drive",
      "Hard Drive"
    ]
  ],
  "Alien artifacts": [
    [
      "somersloop",
      "Somersloop"
    ],
    [
      "mercer-sphere",
      "Mercer Sphere"
    ]
  ]
};

const stockModuleUrl = new URL("./stock-card.js", import.meta.url);
stockModuleUrl.search = new URL(import.meta.url).search;
const { registerStockCard } = await import(stockModuleUrl.href);
registerStockCard(stockSections);

const powerModuleUrl = new URL("./power-card.js", import.meta.url);
powerModuleUrl.search = new URL(import.meta.url).search;
const { registerPowerCard } = await import(powerModuleUrl.href);
registerPowerCard();
