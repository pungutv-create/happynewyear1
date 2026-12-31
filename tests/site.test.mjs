import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {project} from '../project.mjs';
import {makeServer} from '../server.mjs';

const token=()=>randomBytes(32).toString('hex');
const credentials={NY_ADMIN_PASSWORD:token(),NY_OWNER_CODE:token(),NY_RENDER_KEY:token()};
const service=credentials;
function fakeStorage(){
  const rows=new Map();
  return async(url,options)=>{
    const target=new URL(url);
    assert.equal(target.origin,project.url);
    assert.equal(options.headers.apikey,project.publishableKey);
    assert.ok(options.headers['x-ny-gate']);
    assert.ok(['/rest/v1/ny_render_2027','/rest/v1/rpc/ny_ready_2027'].includes(target.pathname));
    if(target.pathname.includes('/rpc/'))return Response.json(true);
    const p=target.searchParams;
    const data=options.body?JSON.parse(options.body):{};
    let selected=[...rows.values()].filter(row=>[...p].every(([k,v])=>{
      const [op,...rest]=v.split('.'),value=rest.join('.');
      if(op==='eq')return String(row[k])===value;
      if(op==='gt')return row[k]>Number(value);
      if(op==='lt')return row[k]<Number(value);
      return true;
    }));
    if(options.method==='POST'){rows.set(data.visitor,data);selected=[data]}
    if(options.method==='PATCH')selected.forEach(row=>Object.assign(row,data));
    if(options.method==='DELETE')selected.forEach(row=>rows.delete(row.visitor));
    return Response.json(selected.map(row=>Object.fromEntries(p.get('select').split(',').map(k=>[k,row[k]]))));
  };
}
async function client(t,env={},transport=fakeStorage()){
  const app=makeServer(env,transport);
  app.listen(0,'127.0.0.1');await once(app,'listening');
  t.after(()=>app.close());
  const origin='http://127.0.0.1:'+app.address().port;
  return (path,method='GET',payload,cookie='')=>fetch(origin+path,{
    method,headers:{origin,cookie,'Content-Type':'application/json','X-Greeting-Action':'location'},
    body:payload?JSON.stringify(payload):undefined
  });
}
const getCookie=r=>r.headers.get('set-cookie').split(';')[0];
async function signIn(request){
  const session=await request('/api/admin/login','POST',{id:'happynewyear',password:credentials.NY_ADMIN_PASSWORD,ownerCode:credentials.NY_OWNER_CODE});
  assert.equal(session.status,200);
  assert.match(session.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  return getCookie(session);
}
test('no configuration serves the greeting without any location requests',async t=>{
 const request=await client(t);
 assert.equal((await request('/healthz')).status,200);
 const content=await (await request('/')).text();
 assert.match(content,/Enable sound/);assert.match(content,/Enable fireworks/);
 assert.doesNotMatch(content,/navigator\.geolocation|fetch\(/);
 assert.equal((await request('/admin')).status,503);
 assert.equal((await request('/api/mine')).status,403);
});
test('private admin requires the configured account, password and separate owner code',async t=>{
 const request=await client(t,credentials);
 const page=await (await request('/admin')).text();
 assert.match(page,/Admin sign-in/);
 assert.match(page,/Local owner code/);
 assert.equal((await request('/admin/setup.sql')).status,404);
 const login={id:project.adminId,password:credentials.NY_ADMIN_PASSWORD};
 assert.equal((await request('/api/admin/login','POST',login)).status,401);
 const cookie=await signIn(request);
 assert.match(await (await request('/admin','GET',null,cookie)).text(),/Shared locations/);
 await request('/api/admin/logout','POST',null,cookie);
 assert.equal((await request('/api/admin/shares','GET',null,cookie)).status,401);
});
test('the greeting stays available when the provider is offline',async t=>{
 const request=await client(t,service,async()=>{throw new Error('Offline')});
 assert.doesNotMatch(await (await request('/')).text(),/navigator\.geolocation/);
});
test('consent, live point replacement, owner display, withdrawal and deletion',async t=>{
 const request=await client(t,service);
 const page=await request('/');
 const visitor=getCookie(page),other=getCookie(await request('/'));
 const contents=await page.text();
 assert.match(contents,/Continue without sharing/);
 assert.match(contents,/precise location with the site owner/);
 for(const secret of Object.values(credentials))assert.ok(!contents.includes(secret));
 const owner=await signIn(request);
 const list=async()=> (await (await request('/api/admin/shares','GET',null,owner)).json()).items;
 assert.equal((await request('/api/admin/shares','GET',null,visitor)).status,401);
 assert.match(await (await request('/admin','GET',null,owner)).text(),/Shared locations/);
 const sample={lat:0,lon:0,accuracy:40};
 assert.equal((await request('/api/mine','POST',sample,visitor)).status,400);
 const live={...sample,consent:'live-visible-5s-15m'};
 const saved=await (await request('/api/mine','POST',live,visitor)).json();
 assert.ok(saved.id);
 assert.equal((await (await request('/api/mine','GET',null,other)).json()).expires,null);
 const update={...live,lat:1,id:saved.id,ends:saved.ends};
 await new Promise(done=>setTimeout(done,5));
 assert.equal((await request('/api/mine','PATCH',update,visitor)).status,200);
 const rows=await list();
 assert.equal(rows.length,1);assert.equal(rows[0].lat,1);
 assert.ok(!('visitor' in rows[0]));assert.equal(rows[0].expires_at-rows[0].shared_at,20000);
 await request('/api/mine?session='+saved.id,'DELETE',null,visitor);
 assert.equal((await request('/api/mine','PATCH',update,visitor)).status,410);
 assert.equal((await list()).length,0);
 await request('/api/mine','POST',{...sample,consent:'one-time-24h'},visitor);
 const [single]=await list();
 assert.equal(single.expires_at-single.shared_at,86400000);
 await request('/api/admin/shares/'+single.id,'DELETE',null,owner);
 assert.equal((await list()).length,0);
});
test('owner code and database key remain separate private inputs',async t=>{
 const disabled=await client(t,{...service,NY_OWNER_CODE:service.NY_RENDER_KEY});
 assert.equal((await disabled('/admin')).status,503);
 const request=await client(t,{...service,NY_ADMIN_PASSWORD:''});
 const login={id:project.adminId,password:token(),ownerCode:service.NY_OWNER_CODE};
 assert.equal((await request('/api/admin/login','POST',login)).status,401);
 const page=await (await request('/')).text();
 for(const sensitive of [service.NY_RENDER_KEY,service.NY_OWNER_CODE,project.verifier,project.salt])assert.ok(!page.includes(sensitive));
});

test('local setup notices distinguish missing settings from a failed connection',async t=>{
 const incomplete=await client(t,{NY_OWNER_CODE:token()});
 const local=await (await incomplete('/')).text();
 assert.match(local,/Location sharing is off/);
 assert.match(local,/Check local setup/);
 assert.doesNotMatch(local,/navigator\.geolocation|fetch\(|Preview my location/);
 const help=await (await incomplete('/admin')).text();
 assert.match(help,/NY_RENDER_KEY is missing/);
 assert.doesNotMatch(help,/NY_OWNER_CODE is missing/);
 const offline=await client(t,service,async()=>Response.json(false));
 const notice=await (await offline('/')).text();
 assert.match(notice,/Supabase connection check failed/);
 assert.doesNotMatch(notice,/navigator\.geolocation|fetch\(|Preview my location/);
 const production=await client(t,{RENDER:'true'});
 assert.doesNotMatch(await (await production('/')).text(),/Local preview|Check local setup|Location sharing is off|navigator\.geolocation|fetch\(/);
});

test('connection check only calls readiness and distinguishes failure causes',async()=>{
 const {makeStorage}=await import('../storage.mjs');
 for(const result of ['ready','rejected','unavailable']){
   const calls=[];
   const db=makeStorage(service,async(url,options)=>{
     calls.push([new URL(url).pathname,options.method,options.body]);
     if(result==='unavailable')throw Error('Simulated outage');
     return Response.json(result==='ready');
   });
   assert.equal(await db.ready(true),result==='ready');
   assert.equal(db.status,result);
   assert.deepEqual(calls,[['/rest/v1/rpc/ny_ready_2027','POST','{}']]);
 }
});

test('sound and fireworks lead to the right third step, with no automatic permission request',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {greeting,localSetupGreeting}=await import('../pages.mjs');
 for(const state of ['missing','offline','ready','blocked']){
   const ready=state==='ready'||state==='blocked';
   const page=ready?greeting(true):localSetupGreeting(state==='offline');
   const scripts=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].slice(-2);
   const elements=new Map(),requests=[];
   let reads=0;
   function el(id){
     if(!elements.has(id)){
       const e=Object.assign(new EventTarget(),{
         dataset:{step:'1'},hidden:true,focus(){},click(){this.onclick?.()},
         showModal(){this.open=true},close(){this.open=false;this.onclose?.();this.dispatchEvent(new Event('close'))}
       });
       elements.set(id,e);
     }
     return elements.get(id);
   }
   const document=Object.assign(new EventTarget(),{getElementById:el,body:{classList:{remove(){}}}});
   const context={
     document,window:new EventTarget(),AbortSignal,Event,paint(){},show:el('show'),playing:false,
     sound:{getAttribute(){return 'false'},click(){}},
     navigator:{geolocation:{getCurrentPosition(yes,no){
       reads++;
       if(state==='blocked')return no({code:1});
       yes({coords:{latitude:1,longitude:2,accuracy:5},timestamp:Date.now()});
     }}},
     fetch:async(_,opt)=>{requests.push(opt.method);return Response.json({expires:null})}
   };
   for(const script of scripts)runInNewContext(script[1],context);
   assert.ok(el('locationBox').open);
   el('skipChoice').click();
   assert.equal(el('locationTitle').textContent,'Enable fireworks?');
   el('allowChoice').click();
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(el('locationBox').dataset.step,'3');
   assert.equal(reads,0);
   if(!ready){
     assert.equal(el('locationTitle').textContent,'Location sharing is off');
     assert.equal(el('setupLink').hidden,false);
     el('goAhead').click();
     assert.deepEqual(requests,[]);
   }else{
     assert.match(el('locationTitle').textContent,/precise location/);
     assert.equal(el('locate').hidden,false);
     await el('locate').onclick();
     assert.equal(reads,1);
     if(state==='blocked')assert.match(el('statusText').textContent,/site settings/);
     else assert.equal(el('locationTitle').textContent,'Review your location');
     el('cancelBox').click();
     assert.deepEqual(requests,['GET']);
   }
   assert.equal(el('locationBox').open,false);
 }
});
