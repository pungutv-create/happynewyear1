import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync('ui/share.html','utf8').split('<script>')[1].split('</script>')[0];
const controls={}, events={},requests=[];
let tick,reads=0;
const el=id=>controls[id]??=( {
 dataset:{step:'3'},textContent:'',showModal(){this.open=true},close(){this.open=false;this.onclose?.();events.close?.()},
 addEventListener(type,fn){events[type]=fn}
});
const doc={getElementById:el,hidden:false,addEventListener(type,fn){events[type]=fn}};
const ctx={
 navigator:{geolocation:{getCurrentPosition(fn){reads++;fn({coords:{latitude:1,longitude:2,accuracy:3},timestamp:Date.now()})}}},
 document:doc,window:doc,AbortSignal,
 setTimeout(){return 1},clearTimeout(){},setInterval(fn,ms){assert.equal(ms,5000);tick=fn;return 1},clearInterval(){tick=null},
 fetch:async(url,opt)=>{requests.push(opt.method);return Response.json(opt.method==='GET'?{expires:null}:{id:'demo',ends:Date.now()+900000})}
};
runInNewContext(source,ctx);
assert.equal(reads,0);
el('locationBox').showModal();await events.sharingstep();
assert.equal(reads,0);
await el('locate').onclick();
assert.equal(reads,1);
el('beginLive').onclick();
assert.deepEqual(requests,['GET']);
el('beginLive').onclick();
await new Promise(resolve=>setImmediate(resolve));
assert.deepEqual(requests,['GET','POST']);
assert.equal(el('liveNotice').hidden,false);
tick();
await new Promise(resolve=>setImmediate(resolve));
assert.deepEqual(requests,['GET','POST','PATCH']);
doc.hidden=true;events.visibilitychange();
assert.equal(tick,null);
assert.deepEqual(requests,['GET','POST','PATCH','DELETE']);
doc.hidden=false;events.visibilitychange();
assert.equal(tick,null);
console.log('Verified voluntary start, 5000 ms timer, Stop control, automatic stop on hide and no restart.');
