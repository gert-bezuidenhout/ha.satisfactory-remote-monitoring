const number = value => typeof value === 'string' && value.trim() && Number.isFinite(Number(value)) ? Number(value) : null;
const cleanName = name => (name || 'Satisfactory').replace(/\s*\([^)]*\)\s*$/, '').trim();
const metrics = 'power_consumed|power_max_consumed|power_capacity|power_production|spare_capacity|circuit_load|battery_charge|fuse_tripped|low_power_headroom';
const pattern = new RegExp(`^(sensor|binary_sensor)\\.(satisfactory(?:_.+)?)_circuit_group_(\\d+)_(${metrics})$`);
export function discoverCircuits(hass, config = {}) {
  const groups = new Map();
  const selectedDevice = config.device_id || hass.entities?.[config.entity]?.device_id;
  for (const [id, state] of Object.entries(hass.states || {})) {
    const match = pattern.exec(id);
    if (!match) continue;
    const [, domain, prefix, group, metric] = match;
    const binary = metric === 'fuse_tripped' || metric === 'low_power_headroom';
    if ((domain === 'binary_sensor') !== binary) continue;
    const device = hass.entities?.[id]?.device_id;
    if (selectedDevice && device !== selectedDevice) continue;
    if (config.entity_prefix && prefix !== config.entity_prefix.replace(/^sensor\./, '')) continue;
    const key = `${device || prefix}:${group}`;
    const row = groups.get(key) || { group: Number(group), server: device || prefix, prefix,
      name: cleanName(hass.devices?.[device]?.name_by_user || hass.devices?.[device]?.name ||
        state.attributes?.friendly_name?.replace(/\s+Circuit group.*$/i, '')), values: {} };
    const value = binary ? (['on', 'off'].includes(state.state) ? state.state === 'on' : null) : number(state.state);
    if (value !== null) row.values[metric] = value;
    groups.set(key, row);
  }
  return [...groups.values()].filter(row => Object.keys(row.values).length).sort((a,b) =>
    a.name.localeCompare(b.name) || a.server.localeCompare(b.server) || a.group-b.group);
}
export function circuitWarning(values, threshold = 90) {
  const reasons = [];
  const used = values.power_consumed, max = values.power_max_consumed, cap = values.power_capacity;
  if ((values.circuit_load ?? (cap > 0 && used != null ? used / cap * 100 : 0)) >= threshold)
    reasons.push('Consumption is close to or above capacity');
  if (max > 0 && used != null && used / max * 100 >= threshold)
    reasons.push('Consumption is close to or above maximum demand');
  if (cap > 0 && max != null && max / cap * 100 >= threshold)
    reasons.push('Maximum demand is close to or above capacity');
  if (values.low_power_headroom) reasons.push('Low power headroom');
  return reasons;
}
const asset = file => { const url = new URL(file, import.meta.url); url.search = new URL(import.meta.url).search; return url.href; };
const format = value => value == null ? '-' : value.toLocaleString(undefined, { maximumFractionDigits: 1 });
class PowerCard extends HTMLElement {
  constructor() { super(); this.attachShadow({mode:'open'}); }
  static getStubConfig() { return {}; }
  static getConfigElement() { return document.createElement('satisfactory-power-editor'); }
  setConfig(config) {
    const threshold = Number(config.warning_threshold ?? 90);
    if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100) throw new Error('Warning threshold must be greater than 0 and at most 100.');
    this.config = {...config, warning_threshold:threshold}; this.render();
  }
  set hass(hass) { this.currentHass = hass; this.render(); }
  getCardSize() { return 2 + (this.rows?.length || 1) * 2; }
  render() {
    if (!this.config || !this.currentHass) return;
    this.rows = discoverCircuits(this.currentHass, this.config);
    const root = this.shadowRoot;
    root.innerHTML = `<style>
      :host{display:block;min-width:0}ha-card{display:block;padding:12px;color:var(--primary-text-color);overflow:hidden}
      .logo{display:block;width:54%;max-width:270px;height:auto;margin:2px auto 12px}h2{font-size:14px;text-align:center;margin:0 0 14px}
      h3{font-size:12px;font-weight:400;color:var(--secondary-text-color);text-align:center;margin:12px 0}
      article{display:grid;grid-template-columns:64px minmax(0,1fr);gap:12px;padding:12px 0;border-top:1px solid var(--divider-color,#383838)}
      .breaker img{display:block;width:60px;height:100px;object-fit:contain}.breaker{text-align:center;font-size:11px}.state{display:block;margin-top:3px}.on{color:#81ce6a}.off{color:var(--error-color,#ef5350)}
      header{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;min-height:22px}
      dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 8px;margin:10px 0}dt{font-size:10px;color:var(--secondary-text-color)}dd{font-size:12px;margin:3px 0 0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.missing{color:var(--disabled-text-color,#666)}
      .load{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--secondary-text-color)}progress{width:100%;min-width:0;height:5px;accent-color:#a7b5bc}.load span{white-space:nowrap}
      .warning{display:inline-grid;place-items:center;width:24px;height:23px;background:#ffe000;color:#111;clip-path:polygon(50% 0,100% 100%,0 100%);font:bold 17px Arial;animation:flash 1s infinite;padding-top:3px;box-sizing:border-box;flex-shrink:0}
      .reason{font-size:10px;color:var(--secondary-text-color);margin-top:6px}p{text-align:center;font-size:12px;color:var(--secondary-text-color)}
      @keyframes flash{50%{opacity:.25}}@media(prefers-reduced-motion:reduce){.warning{animation:none}}@media(max-width:350px){article{gap:8px;grid-template-columns:50px minmax(0,1fr)}.breaker img{width:48px;height:80px}dl{grid-template-columns:repeat(2,minmax(0,1fr))}}
    </style><ha-card><img class="logo" alt="Satisfactory"><h2></h2><div id="circuits"></div></ha-card>`;
    root.querySelector('.logo').src = asset('./satisfactory-logo.png');
    root.querySelector('h2').textContent = this.config.title || 'Circuit Power';
    const list = root.querySelector('#circuits'); let server;
    for (const row of this.rows) {
      if (server !== row.server) { server = row.server; const heading=document.createElement('h3');heading.textContent=row.name;list.append(heading); }
      const v = row.values, tripped = v.fuse_tripped;
      const reasons = circuitWarning(v, this.config.warning_threshold);
      const article = document.createElement('article');
      article.innerHTML = '<div class="breaker"></div><div><header><strong></strong></header><dl></dl><div class="load"></div></div>';
      article.querySelector('strong').textContent=`Circuit Group ${row.group}`;
      const breaker = article.querySelector('.breaker');
      if (tripped != null) { const img=document.createElement('img');img.src=asset(tripped?'./fuse-off.webp':'./fuse-on.webp');img.alt=tripped?'Breaker Off - fuse tripped':'Breaker On';breaker.append(img); }
      const state=document.createElement('span');state.className=`state ${tripped == null ? 'missing' : tripped ? 'off' : 'on'}`;state.textContent=tripped == null ? '-' : tripped ? 'Off' : 'On';state.title=tripped == null ? 'Fuse status unavailable' : tripped ? 'Fuse tripped' : 'Fuse operational';breaker.append(state);
      if (reasons.length) { const warning=document.createElement('span');warning.className='warning';warning.textContent='?';warning.setAttribute('role','img');warning.setAttribute('aria-label',reasons.join('. '));warning.title=reasons.join('\n');article.querySelector('header').append(warning); }
      const spare = v.spare_capacity ?? (v.power_capacity != null && v.power_consumed != null ? v.power_capacity-v.power_consumed : null);
      for (const [label,value,unit] of [['Consumption',v.power_consumed,'MW'],['Max demand',v.power_max_consumed,'MW'],['Capacity',v.power_capacity,'MW'],['Production',v.power_production,'MW'],['Spare capacity',spare,'MW'],['Battery',v.battery_charge,'%']]) {
        const pair=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value == null ? '-' : `${format(value)} ${unit}`;if(value==null)dd.className='missing';pair.append(dt,dd);article.querySelector('dl').append(pair);
      }
      const load=v.circuit_load ?? (v.power_capacity > 0 && v.power_consumed != null ? v.power_consumed/v.power_capacity*100 : null);
      const label=document.createElement('span');label.textContent=`Load ${load==null?'-':format(load)+'%'}`;article.querySelector('.load').append(label);
      if(load!=null){const bar=document.createElement('progress');bar.max=100;bar.value=Math.max(0,Math.min(100,load));bar.setAttribute('aria-label',`Circuit Group ${row.group} load`);article.querySelector('.load').append(bar);}
      if (reasons.length) {const hint=document.createElement('div');hint.className='reason';hint.textContent=reasons[0];article.lastElementChild.append(hint);}
      list.append(article);
    }
    if(!this.rows.length){const empty=document.createElement('p');empty.textContent='No current circuit data. Enable power monitoring in the integration.';list.append(empty);}
  }
}
class PowerEditor extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'});}
  setConfig(config){this.config=config;this.render();}
  set hass(hass){this.currentHass=hass;this.render();}
  render(){
    if(!this.config)return;
    this.shadowRoot.innerHTML='<style>label{display:grid;gap:6px;margin-bottom:16px}input,select{padding:10px;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color)}</style><label>Title<input id="title"></label><label>Server<select></select></label><label>Warning threshold (%)<input id="threshold" type="number" min="1" max="100"></label>';
    const title=this.shadowRoot.querySelector('#title');title.value=this.config.title||'Circuit Power';
    const threshold=this.shadowRoot.querySelector('#threshold');threshold.value=this.config.warning_threshold??90;
    const select=this.shadowRoot.querySelector('select');select.add(new Option('All servers',''));
    const servers=new Map(discoverCircuits(this.currentHass||{}).map(row=>[row.server,row]));
    for(const [id,row]of servers)select.add(new Option(row.name,id));
    const selected=this.config.device_id||this.config.entity_prefix||'';if(selected&&!servers.has(selected))select.add(new Option(selected,selected));select.value=selected;
    const save=patch=>{this.config={...this.config,...patch};this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:this.config},bubbles:true,composed:true}));};
    title.onchange=()=>save({title:title.value});threshold.onchange=()=>{if(threshold.reportValidity())save({warning_threshold:Number(threshold.value)});};
    select.onchange=()=>save({device_id:this.currentHass?.devices?.[select.value]?select.value:undefined,entity_prefix:this.currentHass?.devices?.[select.value]?undefined:select.value||undefined,entity:undefined});
  }
}
export function registerPowerCard(){
  if(customElements.get('satisfactory-power-card'))return;
  customElements.define('satisfactory-power-card',PowerCard);customElements.define('satisfactory-power-editor',PowerEditor);
  (window.customCards||=[]).push({type:'satisfactory-power-card',name:'Satisfactory Power Circuits',description:'Live circuit breakers, consumption, demand, capacity, batteries, and overload warnings.',preview:true});
}

