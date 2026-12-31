import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {greeting,localSetupGreeting,admin,login,setup} from '../pages.mjs';
const offline=greeting();
for (const page of [offline,greeting(true),localSetupGreeting(true),localSetupGreeting(false),admin,login,setup]){
  assert.ok(page.includes('</html>'));
  for(const script of page.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script[1]);
}
assert.doesNotMatch(offline,/navigator\.geolocation|fetch\(|\/api\/mine|sharingstep/);
assert.match(offline,/dialog\.close\(\)/);
assert.match(greeting(true),/Continue without sharing/);
writeFileSync(new URL('../index.html',import.meta.url),offline);
console.log('Wrote standalone index.html and checked the hosted pages.');
