import { createHmac } from 'node:crypto';
import {project} from './project.mjs';

const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const uuidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export const validId = value => typeof value === 'string' && uuidPattern.test(value);
export function validPoint(point) {
  return point && [point.lat,point.lon,point.accuracy].every(isNumber)
    && Math.abs(point.lat)<=90 && Math.abs(point.lon)<=180
    && point.accuracy>=0 && point.accuracy<=50000000;
}

export function makeStorage(config,transport=fetch) {
  const digest = value => createHmac('sha256',config.NY_RENDER_KEY).update(value).digest('hex');
  const gate = digest('new-year-render/database/v1');
  const table='ny_render_2027';
  const root=project.url;
  const key=project.publishableKey;
  const configured=/^[a-f0-9]{64}$/.test(config.NY_RENDER_KEY||'');
  let checkedUntil=0, latest=false, pending=null, status='unchecked';
  async function query(method,params,body,resource=table) {
    if(!configured) throw new Error('Storage unavailable');
    const url = new URL('/rest/v1/'+resource,root);
    url.search = new URLSearchParams(params);
    const headers = {'apikey':key,'x-ny-gate':gate,'Content-Type':'application/json'};
    if(resource===table && method!=='GET'){
      headers.Prefer=(method==='POST'?'resolution=merge-duplicates,':'')+'return=representation';
    }
    const res=await transport(url.href,{
      method,headers,body:body ? JSON.stringify(body) : undefined,
      signal:AbortSignal.timeout(8000),redirect:'error'
    });
    if(!res.ok){checkedUntil=0;throw new Error('Storage request failed')}
    return res.json();
  }
  async function ready(force=false) {
    if(!configured)return false;
    if(!force && Date.now()<checkedUntil)return latest;
    if(!pending)pending=(async()=>{
      try{
        const allowed=await query('POST',{}, {}, 'rpc/ny_ready_2027');
        latest=allowed===true;
        status=latest?'ready':allowed===false?'rejected':'unavailable';
      }catch{latest=false;status='unavailable'}
      checkedUntil=Date.now()+(latest?30000:5000);
      pending=null;
      return latest;
    })();
    return pending;
  }
  return {
    visitor:id=>digest('visitor:'+id),ready,query,
    get status(){return status}
  };
}
