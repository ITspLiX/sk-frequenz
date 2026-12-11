import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
test('HTTP Discord login, logout, CSRF and removal of shared-code and bot setup endpoints',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'music-http-')),base='http://127.0.0.1:18789';
 const provider=`const realFetch=globalThis.fetch;globalThis.fetch=(url,options)=>{const target=String(url);if(target==='https://discord.com/api/oauth2/token')return Promise.resolve(Response.json({access_token:'test-provider-token',expires_in:3600,scope:'identify guilds'}));if(target.startsWith('https://discord.com/api/v10/users/@me/guilds'))return Promise.resolve(Response.json([{id:'123456789012345678'}]));if(target==='https://discord.com/api/v10/users/@me')return Promise.resolve(Response.json({id:'123456789012345679',username:'alice'}));return realFetch(url,options);};`;
 const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(provider),'src/main.mjs'],{env:{...process.env,PORT:'18789',HOST:'127.0.0.1',PUBLIC_URL:base,COOKIE_SECURE:'false',DATA_DIR:dir,DISCORD_TOKEN:'',DISCORD_CLIENT_ID:'123456789012345678',APP_NAME:'Test Music',OPERATOR_EMAIL:'operator@example.com',GITHUB_CLIENT_SECRET:'server-only-fixture'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 try{
  let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch(base+'/healthz')).ok;if(ready)break;}catch{}await wait(100);}assert.ok(ready,output);
  const html=await(await fetch(base+'/')).text();assert.match(html,/Sign in with Discord/);assert.ok(!html.includes('id="password"'));
  assert.equal((await fetch(base+'/dashboard-state.js')).status,200);const branding=await(await fetch(base+'/site-config.js')).text();assert.match(branding,/Test Music/);assert.ok(!branding.includes('server-only-fixture'));assert.ok(!branding.includes('operator@example.com'));assert.equal((await fetch(base+'/site.css')).status,200);for(const page of ['/privacy','/terms']){const info=await fetch(base+page);assert.equal(info.status,200);assert.match(info.headers.get('content-type'),/text\/html/);}
  assert.equal((await fetch(base+'/api/state')).status,401);const providers=await fetch(base+'/api/auth/providers');assert.deepEqual(await providers.json(),{github:false,google:false});for(const name of ['github','google']){const unavailable=await fetch(base+'/auth/'+name,{redirect:'manual'});assert.equal(unavailable.headers.get('location'),'/?auth=unavailable');}assert.equal((await fetch(base+'/api/suggestions?guildId=123456789012345678')).status,401);
  const post=(path,input,cookie='',origin=base)=>fetch(base+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(input)});
  assert.equal((await post('/api/login',{password:'old-code'},'','https://other.invalid')).status,403);
  assert.equal((await post('/api/login',{password:'old-code'})).status,401);
  const login=await fetch(base+'/auth/discord',{redirect:'manual'}),target=new URL(login.headers.get('location')),state=target.searchParams.get('state'),stateCookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal(target.origin,'https://discord.com');assert.equal(target.searchParams.get('redirect_uri'),base+'/auth/discord/callback');
  const done=await fetch(base+'/auth/discord/callback?code=test-code&state='+state,{redirect:'manual',headers:{Cookie:stateCookie}});assert.equal(done.headers.get('location'),'/');
  const cookie=done.headers.getSetCookie().find(value=>value.startsWith('music_session=')).split(';')[0];
  const response=await fetch(base+'/api/state',{headers:{Cookie:cookie}}),userState=await response.json();assert.equal(response.status,200);assert.equal(userState.user.name,'alice');assert.deepEqual(userState.rooms,[]);assert.ok(!JSON.stringify(userState).includes('test-provider-token'));
  assert.equal((await post('/api/login',{password:'old-code'},cookie)).status,404);assert.equal((await post('/api/setup',{token:'bad'},cookie)).status,404);
  assert.equal((await fetch(base+'/.env',{headers:{Cookie:cookie}})).status,404);
  assert.equal((await post('/api/action',{guildId:'../../secret',action:'stop'},cookie)).status,403);
  assert.equal((await post('/api/logout',{},cookie)).status,200);assert.equal((await fetch(base+'/api/state',{headers:{Cookie:cookie}})).status,401);
 }finally{child.kill('SIGTERM');await new Promise(resolve=>child.once('exit',resolve));await rm(dir,{recursive:true,force:true});}
});
