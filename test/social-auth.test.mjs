import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DiscordAuth} from '../src/auth.mjs';
import {SocialAuth} from '../src/social-auth.mjs';
const res=()=>({headers:{},writeHead(status,headers){this.status=status;this.headers=headers;},end(){}});
function setup(){const dir=mkdtempSync(join(tmpdir(),'music-social-'));const auth=new DiscordAuth({clientId:'123456789012345678',origin:'https://music.example'});auth.socialGuilds=async()=>new Set();const social=new SocialAuth(auth,join(dir,'links.json'),{github:{clientId:'gh-client',clientSecret:'gh-secret'},google:{clientId:'g-client',clientSecret:'g-secret'}});return {dir,auth,social};}
async function begin(social,provider,cookie=''){const r=res();await social.start(provider,{headers:{cookie}},r);const url=new URL(r.headers.Location);return {url,state:url.searchParams.get('state'),cookie:r.headers['Set-Cookie'].split(';')[0]};}
const callback=(provider,state,extra='')=>new URL('https://music.example/auth/'+provider+'/callback?code=code&state='+state+extra);
test('GitHub and Google PKCE logins keep secrets server-side, isolate identities and refresh linked memberships',async()=>{
 const s=setup(),original=globalThis.fetch;
 try{for(const provider of ['github','google']){
 const flow=await begin(s.social,provider);assert.equal(flow.url.searchParams.get('code_challenge_method'),'S256');assert.ok(!flow.url.href.includes('secret'));let tokenCalls=0;
 globalThis.fetch=async(url,options)=>{if(String(url).includes('token')){tokenCalls++;assert.equal(options.body.get('code_verifier'),s.auth.pending.get(flow.state)?.verifier||verifier);assert.equal(options.redirect,'error');return Response.json({access_token:'private-token'});}return Response.json(provider==='github'?{id:123,name:'Alice'}:{sub:'123',name:'Alice'});};
 const verifier=s.auth.pending.get(flow.state).verifier,r=res();await s.social.callback(provider,{headers:{cookie:flow.cookie}},r,callback(provider,flow.state,'&iss='+encodeURIComponent(provider==='github'?'https://github.com/login/oauth':'https://accounts.google.com')));assert.equal(r.headers.Location,'/');const cookie=r.headers['Set-Cookie'][1].split(';')[0];const session=await s.auth.session({headers:{cookie}});assert.match(session.user.id,new RegExp('^'+provider+'_[a-f0-9]{64}$'));assert.equal(session.token,undefined);assert.equal(session.guildIds.size,0);
 const replay=res();await s.social.callback(provider,{headers:{cookie:flow.cookie}},replay,callback(provider,flow.state));assert.equal(replay.headers.Location,'/?auth=expired');assert.equal(tokenCalls,1);
 }}finally{globalThis.fetch=original;rmSync(s.dir,{recursive:true,force:true});}
});
test('social login rejects wrong browsers, provider mixups, expired requests and mismatched issuers',async()=>{
 const s=setup(),original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('must not fetch');};
 try{for(const kind of ['cookie','provider','expired','issuer','denied']){const f=await begin(s.social,'google'),r=res();if(kind==='expired')s.auth.pending.get(f.state).expires=0;await s.social.callback(kind==='provider'?'github':'google',{headers:{cookie:kind==='cookie'?'':f.cookie}},r,callback('google',f.state,kind==='issuer'?'&iss=https://evil.example':kind==='denied'?'&error=access_denied':''));assert.notEqual(r.headers.Location,'/');}assert.equal(calls,0);
 const f=await begin(s.social,'google'),r=res();await s.auth.callback({headers:{cookie:f.cookie}},r,callback('discord',f.state));assert.equal(r.headers.Location,'/?auth=expired');assert.equal(calls,0);
 const unavailable=new SocialAuth(s.auth,join(s.dir,'missing.json'));const missing=res();await unavailable.start('google',{headers:{}},missing);assert.equal(missing.headers.Location,'/?auth=unavailable');
 }finally{globalThis.fetch=original;rmSync(s.dir,{recursive:true,force:true});}
});
test('explicit linking requires the original live Discord session and persists verified provider identities',async()=>{
 const s=setup(),original=globalThis.fetch,discordId='123456789012345679';
 const cookie='__Host-music_session=discord-session';s.auth.sessions.set('discord-session',{user:{id:discordId,name:'Discord user'},guildIds:new Set(),guildsAt:Date.now(),expires:Date.now()+60000});
 globalThis.fetch=async url=>Response.json(String(url).includes('token')?{access_token:'private'}:{id:321,login:'alice'});
 try{const f=await begin(s.social,'github',cookie),r=res();await s.social.callback('github',{headers:{cookie:f.cookie+'; '+cookie}},r,callback('github',f.state));assert.equal(r.headers.Location,'/');assert.equal(s.social.links['github:321'],discordId);assert.deepEqual(s.social.linkedProviders(discordId),{github:true,google:false});assert.deepEqual(s.social.linkedProviders('another-user'),{github:false,google:false});assert.equal(new SocialAuth(s.auth,join(s.dir,'links.json')).links['github:321'],discordId);
 const login=await begin(s.social,'github'),done=res();await s.social.callback('github',{headers:{cookie:login.cookie}},done,callback('github',login.state));s.auth.socialGuilds=async session=>{assert.equal(session.discordId,discordId);return new Set(['987654321098765432']);};const session=await s.auth.session({headers:{cookie:done.headers['Set-Cookie'][1].split(';')[0]}});assert.equal(session.user.id,discordId);assert.ok(session.guildIds.has('987654321098765432'));
 const lost=await begin(s.social,'github',cookie),bad=res();await s.social.callback('github',{headers:{cookie:lost.cookie}},bad,callback('github',lost.state));assert.equal(bad.headers.Location,'/?auth=failed');
 }finally{globalThis.fetch=original;rmSync(s.dir,{recursive:true,force:true});}
});
