import {existsSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {configurationIssues} from '../config.mjs';
const owner=()=>randomBytes(32).toString('hex');
const variables=['NY_RENDER_KEY','NY_OWNER_CODE','NY_ADMIN_PASSWORD'];

function setup(){
 if(process.env.RENDER) {
   console.log('Use the Environment settings for your Render web service. This setup command is for local use only.');
   return;
 }
 const file='.env';
 if(!existsSync(file)){
   if(existsSync('.env.txt')) {
     console.log('Found .env.txt. Rename it to .env, then run npm run setup again. No files changed.');
     process.exitCode=1;return;
   }
   writeFileSync(file,[
    '# Local secrets. Do not upload or share this file.',
    'PORT=3000',
    '# Paste the 64-character NY_RENDER_KEY value from Supabase Vault after the equals sign.',
    'NY_RENDER_KEY=',
    '# Use the value below as the owner code on the local admin sign-in screen.',
    'NY_OWNER_CODE='+owner(),
    '# Leave blank to keep the admin password supplied for this project.',
    'NY_ADMIN_PASSWORD=',''
   ].join('\n'),{flag:'wx',mode:0o600});
   console.log('Created .env and a private local owner code.');
 }else{
   const stat=lstatSync(file);
   if(!stat.isFile()){console.log('Expected .env to be a regular file. No changes made.');process.exitCode=1;return}
   let source=readFileSync(file,'utf8');
   const settings=parseEnv(source);
   const lines=source.split(/\r?\n/);
   const eol=source.includes('\r\n')?'\r\n':'\n';
   const matches=key=>lines.map((line,i)=>new RegExp('^\\s*(?:export\\s+)?'+key+'\\s*=').test(line)?i:-1).filter(i=>i>=0);
   for(const key of variables){
     if(matches(key).length>1){
       console.log('Found duplicate '+key+' settings. Keep only one in .env and run setup again.');
       process.exitCode=1;return;
     }
   }
   let changed=false;
   if(!matches('NY_RENDER_KEY').length){lines.push('NY_RENDER_KEY=');changed=true}
   if(!settings.NY_OWNER_CODE||settings.NY_OWNER_CODE==='YOUR_PRIVATE_RANDOM_CODE'){
     const i=matches('NY_OWNER_CODE')[0];
     if(i===undefined)lines.push('NY_OWNER_CODE='+owner());
     else lines[i]='NY_OWNER_CODE='+owner();
     changed=true;
     console.log('Generated a private local owner code.');
   }
   if(changed)writeFileSync(file,lines.join(eol),{mode:0o600});
   else console.log('Existing .env kept unchanged.');
 }
 const values=parseEnv(readFileSync(file,'utf8'));
 const issues=configurationIssues(values);
 for(const key of variables){
   if(process.env[key]!==undefined&&process.env[key]!==values[key])
    console.log('Your terminal already sets '+key+'. It overrides .env. Clear it in this terminal before starting the app.');
 }
 if(issues.length)for(const msg of issues)console.log(msg);
 else console.log('Local setting formats look valid. Run npm run check to verify the connection.');
 console.log('Use the NY_OWNER_CODE value in .env for local sign-in. Never share your .env file.');
 console.log('After saving .env, run npm run check, then npm start. Open the greeting at http://127.0.0.1:'+(Number(values.PORT)||3000)+'/');
}
try{setup()}catch{console.error('Unable to set up .env. Check file permissions and use Node.js 24.');process.exitCode=1}
