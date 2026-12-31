import {readFileSync} from 'node:fs';
const ui = file => readFileSync(new URL('./ui/'+file,import.meta.url),'utf8');
const base = ui('greeting.html').replace('<body>','<body class="awaiting">');
const background = base.match(/data:image\/webp;base64,[\w+/=]+/)[0];
const prompt = ui('share.html').replace('<!-- invitation -->',()=>ui('welcome.html'));
const sequence = ui('choices.html');
const dialogOnly = prompt.slice(0,prompt.indexOf('</dialog>')+9);
const shareControls = /<button type="button" id="locate"[\s\S]*?(?=<\/div>)/;
const embed = (content,flow) => base.replace('</body>',()=>content+flow+'\n</body>');

export function greeting(sharing=false) {
  // The static copy includes no data requests or geolocation code.
  const content = sharing ? prompt : dialogOnly
    .replace(shareControls,'')
    .replace('<i></i><i></i><i></i>','<i></i><i></i>');
  const flow = sharing ? sequence : sequence.replace(/  allow.hidden=skip.hidden=true;[\s\S]*?title.focus\(\);/, '  dialog.close();');
  return embed(content,flow);
}

// Local development only. No geolocation, network requests or environment values.
export function localSetupGreeting(configured) {
  const suggestion = configured
    ? 'The Supabase connection check failed. Run npm run check in your VS Code terminal, then reload the greeting.'
    : 'Finish local setup to enable the optional location prompt. The greeting still works.';
  const action = configured ? '<a id="setupLink" class="primary" href="/" hidden>Reload greeting</a>'
    : '<a id="setupLink" class="primary" href="/admin" hidden>Check local setup</a>';
  const content=dialogOnly.replace(shareControls,action+
    '<button id="goAhead" type="button" hidden>Continue without sharing</button>')
    .replace('>Enable sharing</span>','>Local preview</span>');
  const notice=`<script>
  (()=>{
    const el=id=>document.getElementById(id),box=el('locationBox');
    box.addEventListener('sharingstep',()=>{
      el('locationTitle').textContent='Location sharing is off';
      el('info').textContent=${JSON.stringify(suggestion)};
      el('setupLink').hidden=el('goAhead').hidden=false;
      el('goAhead').onclick=()=>box.close();
    });
  })();
  </script>`;
  return embed(content+notice,sequence);
}
export const login = ui('login.html');
export const admin = ui('admin.html').replace('WORLD_PATHS',()=>ui('map.svg')+'<!-- '+ui('map-license.txt')+' -->')
  .replace('ILLUSTRATION',()=>background);
export const setup = ui('setup.html');
