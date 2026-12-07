// Run with node --test tests/power-card.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('custom_components/satisfactory_remote_monitoring/dashboard/power-card.js','utf8').replaceAll('export ','').replaceAll('import.meta.url','"https://example.test/power-card.js"');
const context={HTMLElement:class{}};
vm.createContext(context);vm.runInContext(code,context);
test('Warnings include maximum demand above capacity and the exact threshold',()=>{
 assert.equal(context.circuitWarning({power_consumed:6464,power_capacity:8802,power_max_consumed:10033},90).length,1);
 assert.equal(context.circuitWarning({power_consumed:90,power_capacity:100},90).length,1);
 assert.equal(context.circuitWarning({power_consumed:89,power_capacity:100},90).length,0);
 assert.equal(context.circuitWarning({power_consumed:0,power_capacity:0,power_max_consumed:0},90).length,0);
});
test('Discovery separates servers, preserves live zeros and excludes unavailable circuits',()=>{
 const states={},entities={};
 for(const [server,group,metric,state]of [['a',0,'power_consumed','0'],['b',0,'power_consumed','10'],['a',1,'power_consumed','unavailable'],['a',1,'fuse_tripped','unknown']]){
 const id=(metric==='fuse_tripped'?'binary_sensor':'sensor')+'.satisfactory_'+server+'_circuit_group_'+group+'_'+metric;
 states[id]={state,attributes:{}};entities[id]={device_id:server};
 }
 const hass={states,entities};
 assert.equal(context.discoverCircuits(hass).length,2);
 const rows=context.discoverCircuits(hass,{device_id:'a'});
 assert.equal(rows.length,1);assert.equal(rows[0].values.power_consumed,0);
});
