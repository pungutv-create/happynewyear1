import {configurationIssues} from '../config.mjs';
import {makeStorage} from '../storage.mjs';

// Only run the readiness check. Never read visitor records or log secrets.
const issues=configurationIssues(process.env);
if(issues.length){
  for(const message of issues)console.error(message);
  console.error('Run npm run setup in the folder containing package.json, then check .env.');
  process.exitCode=1;
}else{
  const db=makeStorage(process.env);
  if(await db.ready(true)){
    console.log('Supabase connection verified. Start or restart the server with npm start.');
    console.log('Open the greeting at http://127.0.0.1:'+(Number(process.env.PORT)||3000)+'/ for sound, fireworks and optional location sharing.');
  }else{
    if(db.status==='rejected')console.error('Supabase rejected the connection key. Copy NY_RENDER_KEY from your happynewyear project in Supabase Vault into .env again.');
    else console.error('Could not verify the connection. Check your internet connection, the happynewyear project status and NY_RENDER_KEY in .env.');
    console.error('Save changes and run npm run check again. No location was requested.');
    process.exitCode=1;
  }
}
