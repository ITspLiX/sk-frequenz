import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DiscordAuth} from '../src/auth.mjs';
const origin='https://music.example',clientId='123456789012345678';
const response=()=>({status:null,headers:{},setHeader(name,value){this.headers[name]=value;},writeHead(status,headers){this.status=status;this.headers=headers||{};},end(){}});
function begin(auth){const res=response();auth.start({headers:{}},res);const url=new URL(res.headers.Location);return {state:url.searchParams.get('state'),cookie:res.headers['Set-Cookie'].split(';')[0],url};}
const callback=(flow,extra='')=>new URL(origin+'/auth/discord/callback?code=test-code&state='+flow.state+extra);
test('PKCE login creates a personal secure session without exposing provider tokens',async()=>{
 const auth=new DiscordAuth({clientId,origin}),flow=begin(auth),verifier=auth.pending.get(flow.state).verifier;
 assert.equal(flow.url.searchParams.get('code_challenge'),createHash('sha256').update(verifier).digest('base64url'));assert.equal(flow.url.searchParams.get('scope'),'identify guilds');assert.equal(flow.url.searchParams.get('code_challenge_method'),'S256');
 const calls=[];const network=mock.method(globalThis,'fetch',async(url,options)=>{
  calls.push(String(url));
  if(String(url).endsWith('/oauth2/token')){assert.equal(options.body.get('code_verifier'),verifier);assert.equal(options.body.get('client_secret'),null);return Response.json({access_token:'provider-token',expires_in:3600,scope:'identify guilds'});}
  if(String(url).includes('/guilds'))return Response.json([{id:'123456789012345678'}]);
  return Response.json({id:'123456789012345679',username:'alice',global_name:'Alice'});
 });
 try{
  const res=response();await auth.callback({headers:{cookie:flow.cookie}},res,callback(flow,'&iss=https%3A%2F%2Fdiscord.com'));assert.equal(res.headers.Location,'/');
  const cookie=res.headers['Set-Cookie'].find(value=>value.startsWith('__Host-music_session='));assert.match(cookie,/HttpOnly; SameSite=Lax; Path=\/; Max-Age=3600; Secure/);assert.ok(!cookie.includes('provider-token'));
  const req={headers:{cookie:cookie.split(';')[0]}},session=await auth.session(req);assert.equal(session.user.name,'Alice');assert.ok(session.guildIds.has('123456789012345678'));
  session.guildsAt=0;await auth.session(req);assert.equal(calls.filter(url=>url.includes('/guilds')).length,2);
  const replay=response();await auth.callback({headers:{cookie:flow.cookie}},replay,callback(flow));assert.equal(replay.headers.Location,'/?auth=expired');assert.equal(calls.filter(url=>url.endsWith('/oauth2/token')).length,1);
  auth.logout(req,response());assert.equal(await auth.session(req),null);
 }finally{network.mock.restore();}
});
test('OAuth rejects missing browser state, invalid issuer, expired and cancelled flows',async()=>{
 const auth=new DiscordAuth({clientId,origin});let calls=0;const network=mock.method(globalThis,'fetch',async()=>{calls++;throw Error('must not fetch');});
 try{
  for(const kind of ['missing','unicode','expired','issuer','cancelled']){
   const flow=begin(auth),res=response();if(kind==='expired')auth.pending.get(flow.state).expires=0;
   const cookie=kind==='missing'?'':kind==='unicode'?'__Host-music_oauth='+'é'.repeat(43):flow.cookie;
   await auth.callback({headers:{cookie}},res,callback(flow,kind==='issuer'?'&iss=https://evil.example':kind==='cancelled'?'&error=access_denied':''));
   assert.equal(res.headers.Location,kind==='issuer'?'/?auth=failed':kind==='cancelled'?'/?auth=denied':'/?auth=expired');
  }
  assert.equal(calls,0);assert.throws(()=>new DiscordAuth({clientId,origin:'http://public.example'}));
 }finally{network.mock.restore();}
});
