import { createServer } from 'node:http';
import { randomBytes, randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { configurationIssues,setupPage } from './config.mjs';
import { verifyAdmin } from './auth.mjs';
import { makeStorage,validId,validPoint } from './storage.mjs';
import { greeting,localSetupGreeting,login,admin,setup } from './pages.mjs';

const staticPage = greeting(false), webPage = greeting(true);
const ttl = 30*60*1000;
const defaultHeaders = {
  'Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Permissions-Policy':'geolocation=(), camera=(), microphone=()',
  'Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
const secret=()=>randomBytes(32).toString('hex');
const equal=(a,b)=>a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b));

async function bodyOf(req){
  if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return null;
  const parts=[];
  let bytes=0;
  for await (const part of req){
    bytes+=part.length;
    if(bytes>4096)return null;
    parts.push(part);
  }
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{return null}
}

export function makeServer(env=process.env,transport=fetch){
  const production = env.NODE_ENV==='production' || !!env.RENDER;
  const issues=configurationIssues(env);
  const configured=issues.length===0;
  const storage=configured ? makeStorage(env,transport) : null;
  const fallback=production ? staticPage : localSetupGreeting(configured);
  const adminSessions=new Map(),limits=new Map();
  const sign = input=>createHmac('sha256',env.NY_RENDER_KEY).update(input).digest('hex');
  const now=()=>Date.now();
  const prefix=production?'__Host-':'';
  function limit(id,max,duration){
    const t=now();
    if(limits.size>2000)for(const [k,v] of limits)if(v.ends<=t)limits.delete(k);
    const saved=limits.get(id);
    if(saved&&saved.ends>t)return ++saved.n>max;
    if(limits.size>=6000)return true;
    limits.set(id,{ends:t+duration,n:1});
    return false;
  }
  async function handle(req,res){
    const method=req.method, host=req.headers.host;
    const send=(status,type,content,extra={})=>{
      res.writeHead(status,{...defaultHeaders,'Content-Type':type,...extra});
      res.end(method==='HEAD'?undefined:content);
    };
    const json=(data,status=200,extra={})=>send(status,'application/json; charset=utf-8',JSON.stringify(data),extra);
    const html=(page,extra={})=>send(200,'text/html; charset=utf-8',page,extra);
    const error=(status,text)=>json({error:text},status);
    const invalid=()=>error(400,'Invalid request.');
    if(!host||!/^[a-zA-Z0-9.\-\[\]:]+$/.test(host))return invalid();
    const url=new URL(req.url,'http://localhost');
    const path=url.pathname;
    const read=method==='GET'||method==='HEAD';
    if(read&&path==='/healthz')return json({ok:true});
    if(!read){
      const origin=(production?'https://':'http://')+host;
      if(req.headers.origin!==origin||req.headers['x-greeting-action']!=='location')return error(403,'Use this site to perform that action.');
      if(Number(req.headers['content-length'])>4096)return error(413,'Request too large.');
    }
    const cookies=new Map((req.headers.cookie||'').split(';').map(c=>c.trim().split('=')));
    const cookie=(name,value,age)=>prefix+name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(production?'; Secure':'');
    const get=name=>cookies.get(prefix+name)||'';
    const visit=get('nyvisitor');
    const validVisit=/^[0-9a-f]{64}\.[0-9a-f]{64}$/.test(visit) && configured &&
      equal(visit.slice(65),sign('visitor-session:'+visit.slice(0,64)));
    if(read&&(path==='/'||path==='/index.html')){
      if(!storage||!await storage.ready())return html(fallback);
      const id=validVisit?visit.slice(0,64):secret();
      return html(webPage,{'Permissions-Policy':'geolocation=(self), camera=(), microphone=()',
        'Set-Cookie':cookie('nyvisitor',id+'.'+sign('visitor-session:'+id),172800)});
    }
    const panel=path==='/admin'||path==='/admin/';
    if(panel||path.startsWith('/api/admin/')){
      if(!configured){
        if(!production&&panel&&read)return send(503,'text/html; charset=utf-8',setupPage(issues));
        return error(503,'Admin configuration is incomplete. Check server settings.');
      }
      const sid=get('nyadmin');
      const active=(adminSessions.get(sid)||0)>now();
      if(path==='/api/admin/login'&&method==='POST'){
        if(limit('login',12,60000))return error(429,'Try again in a minute.');
        const d=await bodyOf(req);
        if(!await verifyAdmin(d,env))
          return error(401,'Check your admin ID, password and owner code.');
        for(const [key,exp] of adminSessions)if(exp<=now())adminSessions.delete(key);
        adminSessions.delete(sid);
        const fresh=secret();adminSessions.set(fresh,now()+ttl);
        return json({ok:true},200,{'Set-Cookie':cookie('nyadmin',fresh,ttl/1000)});
      }
      if(path==='/api/admin/logout'&&method==='POST'){
        adminSessions.delete(sid);
        return json({ok:true},200,{'Set-Cookie':cookie('nyadmin','',0)});
      }
      if(!active)return panel&&read?html(production ? login : login.replace('Render owner code','Local owner code').replace('Find NY_OWNER_CODE under Environment in your Render service.', 'Use NY_OWNER_CODE from the .env file next to package.json.')):error(401,'Sign in to continue.');
      if(panel&&read){
        if(await storage.ready(true))return html(admin);
        return html(production ? setup : setup.replace('in the Render service','in .env').replace('Save any corrections in Render and redeploy.','Save .env, run npm run check and restart with npm start.'));
      }
      if(path==='/api/admin/shares'&&read){
        const time=now();
        const items=await storage.query('GET',{select:'id,mode,lat,lon,accuracy,shared_at,expires_at,ends_at',
          expires_at:'gt.'+time,order:'shared_at.desc'});
        return json({items,now:time});
      }
      const id=path.split('/').pop();
      if(method==='DELETE'&&path==='/api/admin/shares/'+id&&validId(id)){
        await storage.query('DELETE',{id:'eq.'+id,select:'id'});
        return json({deleted:true});
      }
      return error(404,'Not found.');
    }
    if(path!=='/api/mine')return error(404,'Not found.');
    if(!validVisit||!storage)return error(403,'This browser session is unavailable.');
    const visitor=storage.visitor(visit.slice(0,64)),mine={visitor:'eq.'+visitor};
    if(method!=='DELETE'&&limit(visitor,45,60000))return error(429,'Too many requests.');
    const time=now();
    if(read){
      const [row]=await storage.query('GET',{...mine,select:'mode,expires_at',expires_at:'gt.'+time});
      return json({expires:row?.expires_at||null,mode:row?.mode||'once'});
    }
    if(method==='DELETE'){
      const id=url.searchParams.get('session');
      if(id!==null&&!validId(id))return invalid();
      await storage.query('DELETE',{...mine,...(id?{id:'eq.'+id,mode:'eq.live'}:{}),select:'id'});
      return json({deleted:true});
    }
    if(method!=='POST'&&method!=='PATCH')return invalid();
    const data=await bodyOf(req);
    const live=data?.consent==='live-visible-5s-15m';
    if((!live && data?.consent!=='one-time-24h')||!validPoint(data))return invalid();
    const point={lat:data.lat,lon:data.lon,accuracy:data.accuracy,shared_at:time};
    if(method==='PATCH'){
      if(!live||!validId(data.id)||!Number.isSafeInteger(data.ends)||data.ends<=time||data.ends>time+900000)return invalid();
      const [row]=await storage.query('PATCH',{...mine,id:'eq.'+data.id,mode:'eq.live',
        ends_at:'eq.'+data.ends,expires_at:'gt.'+time,shared_at:'lt.'+time,select:'expires_at'},
        {...point,expires_at:Math.min(time+20000,data.ends)});
      return row?json({expires:row.expires_at}):error(410,'Sharing has stopped.');
    }
    const ends=time+(live?900000:86400000), id=randomUUID();
    const [row]=await storage.query('POST',{on_conflict:'visitor',select:'id,expires_at,ends_at'},
      {visitor,id,mode:live?'live':'once',...point,expires_at:live?time+20000:ends,ends_at:ends});
    if(!row)return error(503,'Location unavailable.');
    return json({id,expires:row.expires_at,ends},201);
  }
  return createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>{
    handle(req,res).catch(()=>{
      if(!res.headersSent)res.writeHead(503,{...defaultHeaders,'Content-Type':'application/json'});
      res.end(JSON.stringify({error:'Service unavailable. Please retry.'}));
    });
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const option=process.argv.indexOf('--port');
  const port=Number(process.env.PORT||(option>=0?process.argv[option+1]:3000));
  const host=process.env.RENDER||process.env.NODE_ENV==='production'?'0.0.0.0':'127.0.0.1';
  if(host==='127.0.0.1'){
    const problems=configurationIssues(process.env);
    if(problems.length){
      console.warn('Local admin setup needed. Run npm run setup in the project directory.');
      for(const msg of problems)console.warn(msg);
    }
  }
  const server=makeServer();
  server.listen(port,host,()=>console.log('Happy New Year 2027 is listening on '+host+':'+port));
  process.on('SIGTERM',()=>server.close());
}
