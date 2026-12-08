const numeric = value => value != null && String(value).trim() && Number.isFinite(Number(value)) ? Number(value) : null;
const cleanName = name => (name || 'Satisfactory').replace(/\s*\([^)]*\)\s*$/, '').trim();
const metrics = 'power_consumed|power_max_consumed|power_capacity|power_production|spare_capacity|circuit_load|battery_charge|fuse_tripped|low_power_headroom';
const pattern = new RegExp(`^(sensor|binary_sensor)\\.(satisfactory(?:_.+)?)_circuit_group_(\\d+)_(${metrics})$`);
export const generatorTypes = [
  ['biomass', 'Biomass Burner', 'biomass.webp'], ['coal', 'Coal Generator', 'coal.webp'],
  ['fuel', 'Fuel Generator', 'fuel.webp'], ['geothermal', 'Geothermal Generator', 'geothermal.webp'],
  ['nuclear', 'Nuclear Power Plant', 'nuclear.webp'],
];
function serverFor(hass, id, prefix, state, config) {
  const device = hass.entities?.[id]?.device_id;
  const selected = config.device_id || hass.entities?.[config.entity]?.device_id;
  if (selected && device !== selected) return null;
  if (config.entity_prefix && prefix !== config.entity_prefix.replace(/^(sensor|binary_sensor)\./, '')) return null;
  return {server:device || prefix, prefix, device,
    name:cleanName(hass.devices?.[device]?.name_by_user || hass.devices?.[device]?.name ||
      state.attributes?.friendly_name?.replace(/\s+(?:Circuit group.*|(?:Coal|Geothermal|Biomass|Fuel|Nuclear) generator count)$/i, ''))};
}
export function discoverCircuits(hass, config = {}) {
  const groups = new Map();
  for (const [id, state] of Object.entries(hass.states || {})) {
    const match = pattern.exec(id);
    if (!match) continue;
    const [, domain, prefix, group, metric] = match;
    const binary = metric === 'fuse_tripped' || metric === 'low_power_headroom';
    if ((domain === 'binary_sensor') !== binary) continue;
    const server = serverFor(hass, id, prefix, state, config);
    if (!server) continue;
    const key = `${server.server}:${group}`;
    const row = groups.get(key) || {...server, group:Number(group), values:{}};
    const value = binary ? (['on', 'off'].includes(state.state) ? state.state === 'on' : null) : numeric(state.state);
    if (value !== null) row.values[metric] = value;
    groups.set(key, row);
  }
  // Keep faults visible, but omit circuits with only a healthy fuse and zero/unknown power.
  return [...groups.values()].filter(({values:v}) => v.fuse_tripped === true ||
    ['power_consumed','power_max_consumed','power_capacity','power_production','battery_charge'].some(key => v[key] > 0))
    .sort((a,b) => a.name.localeCompare(b.name) || a.server.localeCompare(b.server) || a.group-b.group);
}
export function discoverGenerators(hass, config = {}) {
  const servers = new Map();
  for (const [id,state] of Object.entries(hass.states || {})) {
    const match = /^sensor\.(satisfactory(?:_.+)?)_(coal|geothermal|biomass|fuel|nuclear)_generator_count$/.exec(id);
    if (!match) continue;
    const server = serverFor(hass,id,match[1],state,config);
    if (!server) continue;
    const row = servers.get(server.server) || {...server,counts:{}};
    const value = numeric(state.state);
    row.counts[match[2]] = value != null && value >= 0 ? value : null;
    servers.set(row.server,row);
  }
  return [...servers.values()];
}
export function powerGauge(v) {
  const consumed = v.power_consumed ?? null, production = v.power_production ?? null, capacity = v.power_capacity ?? null, demand = v.power_max_consumed ?? null;
  const ceiling = Math.max(0, consumed ?? 0, production ?? 0, demand ?? 0);
  const scale = ceiling > 0 ? ceiling * 1.04 : 1;
  const position = value => value == null ? null : Math.max(0,Math.min(100,value/scale*100));
  return {consumed,production,capacity,demand,used:position(consumed),produced:position(production),max:position(demand),
    load:v.circuit_load ?? (capacity > 0 && consumed != null ? consumed/capacity*100 : null),
    spare:v.spare_capacity ?? (capacity != null && consumed != null ? capacity-consumed : null)};
}
export function powerSegments(gauge) {
  return ['consumed','production','demand'].filter(key => gauge[key] != null)
    .sort((a,b) => Math.max(0,gauge[b]) - Math.max(0,gauge[a]));
}
export function batteryLevel(value) {
  const level = numeric(value);
  const percent = level == null ? null : Math.max(0, Math.min(100, level));
  return {percent, color:percent == null ? null : percent > 50 ? '#65cf87' : percent >= 20 ? '#f3a34c' : '#ed667a'};
}
const asset = file => {const url = new URL(file,import.meta.url);url.search = new URL(import.meta.url).search;return url.href;};
const make = (tag, className, text) => {const el=document.createElement(tag);if(className)el.className=className;if(text!=null)el.textContent=text;return el;};
const format = value => value == null ? '-' : value.toLocaleString(undefined,{maximumFractionDigits:1});
const css = `
  :host{display:block;min-width:0;container-type:inline-size}
  ha-card{display:block;padding:16px;color:var(--primary-text-color);overflow:hidden}
  .logo{display:block;width:54%;max-width:270px;height:auto;margin:0 auto 12px}h2{font-size:14px;text-align:center;margin:0 0 14px}
  h3{font-size:12px;font-weight:400;color:var(--secondary-text-color);text-align:center;margin:12px 0 18px}
  .generators{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin:0 0 16px;gap:0}
  .generator{text-align:center;min-width:0;padding:0 4px;border-right:1px solid var(--divider-color,#353535)}.generator:last-child{border:0}
  .generator img{width:100%;height:56px;object-fit:contain;display:block;margin:0 auto 6px}.generator span{font-size:10px;color:var(--secondary-text-color);display:block;overflow-wrap:anywhere;line-height:1.35;min-height:4.05em}.generator output{font-size:19px;font-weight:600;display:block;line-height:1.6;font-variant-numeric:tabular-nums}
  article{display:grid;grid-template-columns:64px minmax(0,1fr);gap:14px;align-items:center;padding:16px 0;border-top:1px solid var(--divider-color,#353535)}
  .breaker{align-self:center;min-width:0}.breaker-window{width:100%;aspect-ratio:480/558;overflow:hidden;border-radius:3px}.breaker img{display:block;width:100%;height:auto}.breaker .missing{text-align:center;font-size:20px}.content{min-width:0}
  header{font-size:12px;font-weight:600;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between}.fault{font-size:10px;color:var(--error-color,#f36c77);font-weight:400}
  .readings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 17px}.reading{min-width:0}.reading:nth-child(2){text-align:center}.reading:last-child{text-align:right}dt{color:var(--secondary-text-color);font-size:10px;line-height:1.4}dd{margin:3px 0 0;font-size:12px;font-variant-numeric:tabular-nums;font-weight:500;overflow-wrap:anywhere}
  .reading.used dt,.reading.used dd,.reading.capacity dt,.reading.capacity dd{color:var(--key)}
  .reading dt:before{content:'';display:inline-block;width:5px;height:5px;border-radius:50%;margin-right:4px;background:var(--key)}
  .used{--key:#f3a34c}.capacity{--key:#65cf87}.demand{--key:#ed667a}
  .gauge{height:10px;width:100%;box-sizing:border-box;position:relative;background:var(--divider-color,#393f42);border-radius:5px;isolation:isolate;margin:0}
  .segment{position:absolute;inset:0 auto 0 0;width:0;border-radius:5px;transition:width .7s ease;background:var(--key)}.segment.used{background:linear-gradient(90deg,#ce782d,#f3ac59)}
  .marker{position:absolute;top:-3px;width:2px;height:16px;background:var(--key);transform:translateX(-50%);z-index:4;transition:left .7s ease;box-shadow:0 0 0 1px var(--ha-card-background,var(--card-background-color,#1c1c1c))}.marker:after{content:'';position:absolute;width:6px;height:6px;left:-2px;top:5px;border-radius:50%;background:var(--key)}
  .circuit-status{display:flex;gap:10px;align-items:center}.load{font-size:11px;font-weight:400;color:var(--secondary-text-color);white-space:nowrap}.load output{color:#65cf87;font-weight:600;margin-left:4px}
  .footer{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 16px;align-items:center;margin-top:16px}.footer dl{margin:0;min-width:0}.footer>dl:nth-child(2){text-align:right}
  .storage-divider{grid-column:1/-1;border-top:1px solid var(--divider-color,#353535);height:0}
  .storage-image{display:block;justify-self:center;align-self:center;width:100%;height:56px;object-fit:contain}.battery-data{min-width:0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 10px;align-items:center;margin:0}.battery-data dd{font-size:12px;margin:0;color:var(--battery-color,var(--primary-text-color))}
  .charge{grid-column:1/-1;height:10px;box-sizing:border-box;border-radius:6px;background:var(--divider-color,#393f42);overflow:hidden;width:100%}.charge i{display:block;background:var(--battery-color,#65cf87);height:100%;width:0;transition:width .7s ease,background-color .3s ease}
  .missing{color:var(--disabled-text-color,#666)!important}.empty{text-align:center;font-size:12px;color:var(--secondary-text-color);margin:16px 0}.attention .gauge{outline:1px solid #e8b35355}
  @container(max-width:470px){ha-card{padding:12px}article{grid-template-columns:52px minmax(0,1fr);gap:10px}.generator img{height:43px}.generator output{font-size:17px}}
  @container(max-width:340px){ha-card{padding:10px}article{grid-template-columns:42px minmax(0,1fr);gap:8px}.generator span{font-size:9px}.generator img{height:35px}.generator{padding:0 2px}dd{font-size:11px}.readings{gap:5px}.load{font-size:10px}.circuit-status{gap:5px}dt{font-size:9px}}
  @media(prefers-reduced-motion:reduce){.segment,.marker,.charge i{transition:none}}
`;
class PowerCard extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'}).innerHTML=`<style>${css}</style><ha-card><img class="logo" alt="Satisfactory"><h2></h2><div id="servers"></div></ha-card>`;this.shadowRoot.querySelector('.logo').src=asset('./satisfactory-logo.png');}
  static getStubConfig(){return {};}
  static getConfigElement(){return document.createElement('satisfactory-power-editor');}
  setConfig(config){const threshold=Number(config.warning_threshold??90);if(!Number.isFinite(threshold)||threshold<=0||threshold>100)throw new Error('Warning threshold must be greater than 0 and at most 100.');this.config={...config,warning_threshold:threshold};this.render();}
  set hass(hass){this.currentHass=hass;this.render();}
  getCardSize(){return 3+(this.rows?.length||1)*2;}
  render(){
    if(!this.config||!this.currentHass)return;
    this.rows=discoverCircuits(this.currentHass,this.config);
    const servers=new Map(discoverGenerators(this.currentHass,this.config).map(row=>[row.server,{...row,circuits:[]}]));
    for(const row of this.rows){if(!servers.has(row.server))servers.set(row.server,{...row,counts:{},circuits:[]});servers.get(row.server).circuits.push(row);}
    const sorted=[...servers.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.server.localeCompare(b.server));
    const signature=JSON.stringify(sorted.map(s=>[s.server,s.name,s.circuits.map(c=>c.group)]));
    this.shadowRoot.querySelector('h2').textContent=this.config.title||'Circuit Power';
    if(signature!==this.signature){this.signature=signature;this.build(sorted);}
    for(const server of sorted){const refs=this.serverRefs.get(server.server);for(const [type] of generatorTypes)this.setValue(refs.generators.get(type),server.counts[type]);for(const row of server.circuits)this.updateCircuit(refs.circuits.get(row.group),row);}
  }
  setValue(node,value,unit=''){node.textContent=value==null?'-':`${format(value)}${unit?' '+unit:''}`;node.classList.toggle('missing',value==null);}
  build(servers){
    this.serverRefs=new Map();const list=this.shadowRoot.querySelector('#servers');list.replaceChildren();
    if(!servers.length){list.append(make('p','empty','No current circuit data. Enable power monitoring in the integration.'));return;}
    for(const server of servers){const section=make('section'),heading=make('h3','',server.name),generators=make('div','generators');section.append(heading,generators);const refs={generators:new Map(),circuits:new Map()};this.serverRefs.set(server.server,refs);
      for(const [type,name,file]of generatorTypes){const cell=make('div','generator'),img=make('img'),label=make('span','',name),value=make('output');img.src=asset(`./power/${file}`);img.alt=name;cell.append(img,label,value);generators.append(cell);refs.generators.set(type,value);}
      for(const row of server.circuits){const ref=this.buildCircuit(row);section.append(ref.article);refs.circuits.set(row.group,ref);}
      if(!server.circuits.length)section.append(make('p','empty','No active circuits reported.'));
      list.append(section);
    }
  }
  buildCircuit(row){
    const article=make('article'),breaker=make('div','breaker'),frame=make('div','breaker-window'),img=make('img'),unknown=make('div','missing','-'),content=make('div','content'),header=make('header'),fault=make('span','fault');frame.append(img);breaker.append(frame,unknown);header.append(make('span','',`Circuit Group ${row.group}`));content.append(header);article.append(breaker,content);
    const readings=make('dl','readings'),gauge=make('div','gauge');gauge.setAttribute('role','meter');gauge.setAttribute('aria-label',`Circuit Group ${row.group} power load`);const refs={article,frame,img,unknown,fault,gauge,values:{},segments:{},markers:{}};
    const status=make('div','circuit-status'),load=make('div','load'),loadValue=make('output');load.append(make('span','','Load'),loadValue);status.append(fault,load);header.append(status);refs.values.load=loadValue;
    for(const [key,label,cls]of [['consumed','Consumption','used'],['production','Production','capacity'],['demand','Max demand','demand']]){const pair=make('div',`reading ${cls}`),dd=make('dd');pair.append(make('dt','',label),dd);readings.append(pair);refs.values[key]=dd;const segment=make('div',`segment ${cls}`),marker=make('span',`marker ${cls}`);gauge.append(segment,marker);refs.segments[key]=segment;refs.markers[key]=marker;}
    content.append(readings);const footer=make('div','footer');
    for(const [key,label,cls]of [['capacity','Capacity',''],['spare','Spare capacity','']]){const dl=make('dl',cls),dd=make('dd');dl.append(make('dt','',label),dd);footer.append(dl);refs.values[key]=dd;}
    const batteryImg=make('img','storage-image'),data=make('dl','battery-data'),charge=make('div','charge'),fill=make('i'),dd=make('dd');batteryImg.src=asset('./power/battery.webp');batteryImg.alt='Power Storage';charge.append(fill);data.append(make('dt','','Power Storage'),dd,charge);article.append(make('div','storage-divider'),batteryImg,data);refs.values.battery=dd;refs.charge=charge;refs.fill=fill;refs.batteryData=data;content.append(gauge,footer);return refs;
  }
  updateCircuit(ref,row){
    const v=row.values,g=powerGauge(v),tripped=v.fuse_tripped;
    ref.frame.hidden=tripped==null;ref.unknown.hidden=tripped!=null;
    if(tripped!=null){const src=asset(tripped?'./fuse-off.webp':'./fuse-on.webp');if(ref.img.src!==src)ref.img.src=src;ref.img.alt=tripped?'Breaker Off - fuse tripped':'Breaker On';}
    ref.fault.textContent=tripped?'Tripped':'';
    for(const key of ['consumed','production','demand']){this.setValue(ref.values[key],g[key],'MW');const percent=g[{consumed:'used',production:'produced',demand:'max'}[key]];ref.markers[key].hidden=percent==null;ref.segments[key].hidden=percent==null;ref.markers[key].style.left=`${percent??0}%`;ref.segments[key].style.width=`${percent??0}%`;ref.markers[key].title=`${{consumed:'Consumption',production:'Production',demand:'Max demand'}[key]}: ${format(g[key])} MW`;}
    powerSegments(g).forEach((key,index) => {ref.segments[key].style.zIndex=String(index+1);});
    this.setValue(ref.values.load,g.load,'%');this.setValue(ref.values.capacity,g.capacity,'MW');this.setValue(ref.values.spare,g.spare,'MW');this.setValue(ref.values.battery,v.battery_charge,'%');
    const battery=batteryLevel(v.battery_charge);
    ref.fill.style.width=`${battery.percent??0}%`;ref.batteryData.style.setProperty('--battery-color',battery.color||'var(--disabled-text-color,#666)');
    ref.charge.setAttribute('role','meter');ref.charge.setAttribute('aria-label',`Circuit Group ${row.group} power storage charge`);ref.charge.setAttribute('aria-valuemin','0');ref.charge.setAttribute('aria-valuemax','100');
    if(battery.percent==null){ref.charge.removeAttribute('aria-valuenow');ref.charge.setAttribute('aria-valuetext','Power storage charge unavailable');}
    else{ref.charge.setAttribute('aria-valuenow',String(battery.percent));ref.charge.setAttribute('aria-valuetext',`${format(battery.percent)} percent`);}
    const attention=(g.load??0)>=this.config.warning_threshold || (g.capacity>0 && g.demand!=null && g.demand/g.capacity*100>=this.config.warning_threshold);
    ref.article.classList.toggle('attention',attention);
    if(g.load==null){ref.gauge.removeAttribute('aria-valuenow');ref.gauge.setAttribute('aria-valuetext','Load unavailable');}else{ref.gauge.setAttribute('aria-valuemin','0');ref.gauge.setAttribute('aria-valuemax',String(Math.max(100,g.load)));ref.gauge.setAttribute('aria-valuenow',String(g.load));ref.gauge.setAttribute('aria-valuetext',`Load ${format(g.load)} percent. Consumption ${format(g.consumed)} MW; production ${format(g.production)} MW; maximum demand ${format(g.demand)} MW.`);}
  }
}
class PowerEditor extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'});}
  setConfig(config){this.config=config;this.render();}
  set hass(hass){this.currentHass=hass;this.render();}
  render(){
    if(!this.config)return;
    const servers=new Map([...discoverGenerators(this.currentHass||{}),...discoverCircuits(this.currentHass||{})].map(row=>[row.server,row]));
    const signature=JSON.stringify([this.config,[...servers].map(([id,row])=>[id,row.name])]);if(signature===this.signature)return;this.signature=signature;
    this.shadowRoot.innerHTML='<style>label{display:grid;gap:6px;margin-bottom:16px}input,select{padding:10px;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color)}</style><label>Title<input id="title"></label><label>Server<select></select></label><label>Capacity accent threshold (%)<input id="threshold" type="number" min="1" max="100"></label>';
    const title=this.shadowRoot.querySelector('#title');title.value=this.config.title||'Circuit Power';const threshold=this.shadowRoot.querySelector('#threshold');threshold.value=this.config.warning_threshold??90;
    const select=this.shadowRoot.querySelector('select');select.add(new Option('All servers',''));for(const [id,row]of servers)select.add(new Option(row.name,id));
    const selected=this.config.device_id||this.config.entity_prefix||'';if(selected&&!servers.has(selected))select.add(new Option(selected,selected));select.value=selected;
    const save=patch=>{this.config={...this.config,...patch};this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:this.config},bubbles:true,composed:true}));};
    title.onchange=()=>save({title:title.value});threshold.onchange=()=>{if(threshold.reportValidity())save({warning_threshold:Number(threshold.value)});};
    select.onchange=()=>{const row=servers.get(select.value);save({device_id:row?.device,entity_prefix:row&&!row.device?row.prefix:undefined,entity:undefined});};
  }
}
export function registerPowerCard(){if(customElements.get('satisfactory-power-card'))return;customElements.define('satisfactory-power-card',PowerCard);customElements.define('satisfactory-power-editor',PowerEditor);(window.customCards||=[]).push({type:'satisfactory-power-card',name:'Satisfactory Power Circuits',description:'Generator counts, live power gauges, circuit breakers, and power storage charge.',preview:true});}

