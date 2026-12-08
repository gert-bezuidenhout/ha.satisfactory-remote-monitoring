const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=process.env.POWER_CARD_SOURCE || 'custom_components/satisfactory_remote_monitoring/dashboard/power-card.js';
const code=fs.readFileSync(source,'utf8').replaceAll('export ','').replaceAll('import.meta.url','"https://example.test/power-card.js"');
const context={HTMLElement:class{}};vm.createContext(context);vm.runInContext(code,context);
function fixture(){const states={},entities={},devices={a:{name:'Satisfactory (192.168.8.50:8080)'},b:{name:'Other'}};return {hass:{states,entities,devices},add(group,metric,value,server='a'){const domain=['fuse_tripped','low_power_headroom'].includes(metric)?'binary_sensor':'sensor';const id=`${domain}.satisfactory_${server}_circuit_group_${group}_${metric}`;states[id]={state:String(value),attributes:{}};entities[id]={device_id:server};},generator(type,value,server='a'){const id=`sensor.satisfactory_${server}_${type}_generator_count`;states[id]={state:String(value),attributes:{}};entities[id]={device_id:server};}};}
test('Hide zero-only/unknown circuits; retain idle capacity, demand, and tripped circuits',()=>{const f=fixture();f.add(0,'power_capacity',330);f.add(0,'power_consumed',0);f.add(1,'power_capacity',0);f.add(1,'fuse_tripped','off');f.add(2,'power_consumed','unavailable');f.add(3,'fuse_tripped','on');f.add(4,'power_max_consumed',21);assert.deepEqual(Array.from(context.discoverCircuits(f.hass),r=>r.group),[0,3,4]);});
test('Gauge positions production independently from capacity and preserves unknown readings',()=>{const g=context.powerGauge({power_consumed:600,power_production:800,power_capacity:1200,power_max_consumed:1000});assert.equal(g.produced,800/1040*100);assert.equal(g.capacity,1200);assert.equal(g.load,50);assert.equal(g.spare,600);assert(g.used<g.produced&&g.produced<g.max);const missing=context.powerGauge({power_capacity:330});assert.equal(missing.production,null);assert.equal(missing.produced,null);assert.equal(missing.load,null);const zero=context.powerGauge({power_production:0,power_consumed:0,power_max_consumed:0,power_capacity:0});assert.equal(zero.used,0);assert.equal(zero.load,null);});
test('Counts and circuits stay isolated per server; generator zeros are known values',()=>{const f=fixture();f.add(0,'power_capacity',10);f.add(0,'power_capacity',20,'b');f.generator('coal',72);f.generator('fuel',0);f.generator('nuclear','unavailable');f.generator('coal',3,'b');assert.equal(context.discoverCircuits(f.hass,{device_id:'a'})[0].values.power_capacity,10);const rows=context.discoverGenerators(f.hass,{device_id:'a'});assert.equal(rows.length,1);assert.equal(rows[0].counts.coal,72);assert.equal(rows[0].counts.fuel,0);assert.equal(rows[0].counts.nuclear,null);assert.equal(rows[0].name,'Satisfactory');assert.equal(context.discoverGenerators(f.hass,{entity_prefix:'satisfactory_b'})[0].counts.coal,3);});
test('Battery colours switch at 20 and 50 percent and unknown readings stay unknown',()=>{
 for(const [value,color] of [[100,'#65cf87'],[50.1,'#65cf87'],[50,'#f3a34c'],[20,'#f3a34c'],[19.9,'#ed667a'],[0,'#ed667a']]) assert.equal(context.batteryLevel(value).color,color);
 for(const value of [null,undefined,'unknown','unavailable','']){assert.equal(context.batteryLevel(value).percent,null);assert.equal(context.batteryLevel(value).color,null);}
 assert.equal(context.batteryLevel(-5).percent,0);assert.equal(context.batteryLevel(120).percent,100);
});
test('Longest power segment is painted first for every value ordering',()=>{
 for(const consumed of [100,200,300])for(const production of [100,200,300])for(const demand of [100,200,300]){
   const gauge=context.powerGauge({power_consumed:consumed,power_production:production,power_max_consumed:demand});
   const keys=Array.from(context.powerSegments(gauge));assert.equal(keys.length,3);
   for(let i=1;i<keys.length;i++)assert(gauge[keys[i-1]]>=gauge[keys[i]]);
 }
 assert.deepEqual(Array.from(context.powerSegments(context.powerGauge({power_consumed:15000,power_production:8633.1,power_max_consumed:10365}))),['consumed','demand','production']);
 assert.deepEqual(Array.from(context.powerSegments(context.powerGauge({power_consumed:0}))),['consumed']);
 assert.deepEqual(Array.from(context.powerSegments(context.powerGauge({}))),[]);
});
