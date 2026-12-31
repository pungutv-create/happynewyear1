// Diagnostics are fixed strings. Never include submitted credentials or environment values.
export function configurationIssues(env) {
  const issues=[];
  const key=env.NY_RENDER_KEY,code=env.NY_OWNER_CODE,password=env.NY_ADMIN_PASSWORD;
  if (!key || key==='YOUR_SUPABASE_VAULT_KEY') {
    issues.push('NY_RENDER_KEY is missing. Copy the value of NY_RENDER_KEY from the happynewyear project in Supabase Vault.');
  } else if (!/^[a-f0-9]{64}$/.test(key)) {
    issues.push('NY_RENDER_KEY must have exactly 64 lowercase hexadecimal characters. Use the Vault secret value, not its ID, a project URL or an API key.');
  }
  if(!code||code==='YOUR_PRIVATE_RANDOM_CODE') {
    issues.push('NY_OWNER_CODE is missing. Run npm run setup to generate it locally.');
  } else if(code.trim().length<32||code.length>256||code!==code.trim()) {
    issues.push('NY_OWNER_CODE must be 32 to 256 characters with no spaces at the ends. To generate a new code, clear this value, save and run npm run setup.');
  } else if(code===key){
    issues.push('NY_OWNER_CODE must differ from NY_RENDER_KEY. Clear only the owner code, save and run npm run setup.');
  }
  if(password&&(password.trim().length<16||password.length>256)){
    issues.push('NY_ADMIN_PASSWORD is an optional override. Leave it empty to keep your original password, or use 16 to 256 characters.');
  }
  return issues;
}
export function setupPage(issues) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Local admin setup · New Year 2027</title>
<style>
*{box-sizing:border-box}body{margin:0;background:linear-gradient(140deg,#112952,#06112a);color:#fff8e9;font:1rem/1.55 system-ui,sans-serif;display:grid;min-height:100svh;place-items:center;padding:20px}
main{max-width:570px;padding:clamp(22px,5vw,36px);background:#081b3e;border:1px solid #ffdd8444;border-radius:22px}
small{letter-spacing:.09em;color:#ffdb8c}h1{font:normal 2.1rem/1.12 Georgia,serif;margin:16px 0}
p{color:#d0dff5}ul{padding-left:21px}li{margin-bottom:10px;overflow-wrap:anywhere}code{color:#ffe39e;font-size:1rem}
a{color:#ffe19c}button{padding:12px 20px;border:0;border-radius:30px;background:#ffdb8c;font:600 1rem system-ui;color:#16203f;cursor:pointer}
nav{display:flex;align-items:center;gap:1rem;flex-wrap:wrap;margin-top:20px}
</style></head>
<body><main><small>✦ 2027 · LOCAL SETUP</small><h1>Finish admin setup</h1>
<p>In VS Code, open the folder containing <code>package.json</code>. Run <code>npm run setup</code> and open <code>.env</code> in that folder.</p>
<ul>${issues.map(text=>'<li>'+text+'</li>').join('')}</ul>
<p>Save the file. Stop the server with Ctrl+C and run <code>npm start</code> again. Keep your keys private.</p>
<nav><button onclick="location.reload()">Check again</button><a href="/">View greeting</a></nav>
</main></body></html>`;
}
