import {scrypt,createHmac,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {project} from './project.mjs';
const derive=promisify(scrypt);
const mac=(key,msg)=>createHmac('sha256', key).update(msg).digest();
export async function verifyAdmin(input,env) {
  if(input?.id!==project.adminId || typeof input.password!=='string' || input.password.length>256 ||
     typeof input.ownerCode!=='string' || input.ownerCode.length>256 || !env.NY_OWNER_CODE) return false;
  const key=env.NY_RENDER_KEY;
  const codeOk=timingSafeEqual(mac(key,'owner:'+env.NY_OWNER_CODE),mac(key,'owner:'+input.ownerCode));
  if(!codeOk) return false;
  if(env.NY_ADMIN_PASSWORD){
    return env.NY_ADMIN_PASSWORD.trim().length>=16 &&
      timingSafeEqual(mac(key,'override:'+env.NY_ADMIN_PASSWORD),mac(key,'override:'+input.password));
  }
  const derived=await derive(input.password,project.salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
  return timingSafeEqual(mac(key,'admin-password:'+derived.toString('hex')),Buffer.from(project.verifier,'hex'));
}
