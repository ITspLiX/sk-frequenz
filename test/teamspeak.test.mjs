import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import bridge,{queueId} from '../teamspeak/index.mjs';
const user='123456789012345679';
test('private TS bridge links identities, preserves native permissions and rejects stale queue operations',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'music-ts-')),base='http://127.0.0.1:18793',token='test-bridge-secret-at-least-32-characters';
 await writeFile(join(dir,'frequenz-bridge.json'),JSON.stringify({host:'127.0.0.1',port:18793,token}));
 let allowed=true,cog;const commands=[],queued=[];let upcoming=[{title:'One',url:'https://example.com/one.mp3'}];
 const bot={dataDir:dir,config:{prefix:'!'},adapter:{connected:true,channels:()=>[{id:1n,name:'Music'}],selfChannelId:()=>1n},services:{get:()=>({state:()=>({upcoming,playing:false,paused:false}),queue:async(ctx,items)=>{queued.push({uid:ctx.msg.senderUid,items});await ctx.reply('Queued tracks.');}})},runCommandAs:async(uid,text)=>{
  commands.push({uid,text});if(!allowed)return {ok:false,replies:['You do not have permission.']};
  const [name,...args]=text.slice(1).split(' '),def=cog.commands.find(command=>command.name===name),replies=[];
  if(def)await def.run({args,msg:{senderUid:uid},reply:async text=>{replies.push(text);}});else replies.push('Done.');return {ok:true,replies};
 }};
 const call=(path,input,auth=token)=>fetch(base+path+(input?'':'?discordId='+user),{method:input?'POST':'GET',headers:{Connection:'close',Authorization:'Bearer '+auth,...(input?{'Content-Type':'application/json'}:{})},body:input?JSON.stringify({discordId:user,...input}):undefined});
 try{
  cog=bridge(bot);await cog.onLoad();assert.equal((await call('/state',null,'wrong')).status,401);
  assert.equal((await call('/command',{action:'pause'})).status,403);
  const link=await(await call('/link',{})).json();const reply=[];await cog.commands.find(command=>command.name==='linkdiscord').run({args:[link.code],msg:{senderUid:'ts-owner',senderName:'TS Owner'},reply:async text=>reply.push(text)});
  assert.equal((await(await call('/state')).json()).linked,true);
  const response=await call('/command',{action:'pause'});assert.equal(response.status,200);assert.deepEqual(commands.at(-1),{uid:'ts-owner',text:'!pause'});
  allowed=false;assert.equal((await call('/command',{action:'skip'})).status,403);allowed=true;
  const item={url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',title:'Song',duration:213};assert.equal((await call('/command',{action:'enqueue',tracks:[item]})).status,200);assert.equal(queued[0].uid,'ts-owner');assert.equal(queued[0].items[0].durationSec,213);
  const stale=queueId(upcoming[0],0);upcoming=[{title:'Different',url:'https://example.com/different.mp3'}];assert.equal((await call('/command',{action:'remove',id:stale})).status,409);
  assert.equal((await call('/command',{action:'arbitrary-command'})).status,400);
  await cog.onUnload();cog=bridge(bot);await cog.onLoad();assert.equal((await(await call('/state')).json()).linked,true);
 }finally{if(cog)await cog.onUnload();await rm(dir,{recursive:true,force:true});}
});
