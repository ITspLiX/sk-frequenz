import {createServer} from 'node:http';
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
export const manifest={name:'frequenz',version:'1.0.0',description:'Private bridge to the sK Frequenz dashboard'};
export const queueId=(track,index)=>String(index+1)+':'+createHash('sha256').update(track.url+'\n'+track.title).digest('hex').slice(0,12);
export default function factory(bot){
 const config=JSON.parse(readFileSync(join(bot.dataDir,'frequenz-bridge.json'),'utf8'));
 const file=join(bot.dataDir,'frequenz-links.json');let links=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};
 const codes=new Map(),jobs=new Map();let server;
 const save=()=>{writeFileSync(file+'.tmp',JSON.stringify(links),{mode:0o600});renameSync(file+'.tmp',file);};
 const audio=()=>bot.services.get('audio');
 const send=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 const fresh=()=>{for(const [code,value] of codes)if(value.expires<Date.now())codes.delete(code);};
 async function handle(req,res){
  const expected=Buffer.from('Bearer '+config.token),supplied=Buffer.from(req.headers.authorization||'');
  if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return send(res,401,{error:'Unauthorized'});
  const url=new URL(req.url,'http://localhost');let body={};
  if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>512*1024)return send(res,413,{error:'Request too large'});}body=JSON.parse(raw||'{}');}
  const discordId=String(req.method==='GET'?url.searchParams.get('discordId'):body.discordId||'');
  if(!/^\d{17,20}$/.test(discordId))return send(res,400,{error:'Invalid Discord user'});
  if(url.pathname==='/state'&&req.method==='GET')return send(res,200,{online:bot.adapter.connected,channel:bot.adapter.channels().find(channel=>channel.id===bot.adapter.selfChannelId())?.name||null,linked:!!links[discordId],linkedName:links[discordId]?.name||null,audio:audio()?.state()||null});
  if(url.pathname==='/link'&&req.method==='POST'){
   fresh();if(codes.size>=1000)return send(res,429,{error:'Please try linking again shortly.'});
   for(const [code,value] of codes)if(value.discordId===discordId)codes.delete(code);
   const code=randomBytes(5).toString('hex').toUpperCase();codes.set(code,{discordId,expires:Date.now()+600000});return send(res,200,{code,command:bot.config.prefix+'linkdiscord '+code});
  }
  if(url.pathname==='/command'&&req.method==='POST'){
   const person=links[discordId];if(!person)return send(res,403,{error:'Connect your TeamSpeak account first.'});
   let command,job;
   if(body.action==='enqueue'){
    const tracks=body.tracks;
    if(!Array.isArray(tracks)||!tracks.length||tracks.length>100)return send(res,400,{error:'Choose 1–100 tracks.'});
    const items=tracks.map(track=>{const target=new URL(track.url);if(target.protocol!=='https:'||target.username||target.password||typeof track.title!=='string')throw Error('Unsupported track.');return {kind:'media',url:target.href,title:track.title.slice(0,200),...(Number.isFinite(track.duration)?{durationSec:track.duration}:{})};});
    job=randomBytes(20).toString('hex');jobs.set(job,{uid:person.uid,items});command='frequenzqueue '+job;
   }else if(body.action==='remove'){
    const upcoming=audio()?.state().upcoming||[],index=upcoming.findIndex((track,i)=>queueId(track,i)===body.id);
    if(index<0)return send(res,409,{error:'The TeamSpeak queue changed. Please refresh and try again.'});command='remove '+(index+1);
   }else if(['pause','resume','skip','stop','leave','shuffle'].includes(body.action))command=body.action;
   else return send(res,400,{error:'Unknown action.'});
   try{const result=await bot.runCommandAs(person.uid,bot.config.prefix+command);return send(res,result.ok?200:403,{message:result.replies.join('\n'),...(!result.ok?{error:result.replies.join('\n')||'TeamSpeak command denied.'}:{})});}finally{if(job)jobs.delete(job);}
  }
  send(res,404,{error:'Not found'});
 }
 return {commands:[
  {name:'linkdiscord',description:'Connect your TeamSpeak identity to your Discord dashboard account',run:async ctx=>{fresh();const code=String(ctx.args[0]||'').toUpperCase(),pending=codes.get(code);if(!pending)return ctx.reply('Invalid or expired link code. Create a new one on the music website.');codes.delete(code);for(const [id,person] of Object.entries(links))if(person.uid===ctx.msg.senderUid)delete links[id];links[pending.discordId]={uid:ctx.msg.senderUid,name:ctx.msg.senderName};save();return ctx.reply('TeamSpeak account linked. Return to the music website.');}},
  {name:'frequenzqueue',description:'Internal dashboard playlist request',run:async ctx=>{const job=jobs.get(ctx.args[0]);if(!job||job.uid!==ctx.msg.senderUid)return ctx.reply('Invalid dashboard request.');jobs.delete(ctx.args[0]);if(!audio())return ctx.reply('The audio service is unavailable.');await audio().queue(ctx,job.items,{label:'Web playlist'});}}
 ],async onLoad(){if(typeof config.token!=='string'||config.token.length<32)throw Error('Invalid bridge token');server=createServer((req,res)=>{handle(req,res).catch(()=>{if(!res.headersSent)send(res,400,{error:'TeamSpeak bridge request failed.'});else res.destroy();});});await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,config.host,resolve);});},async onUnload(){if(server)await new Promise(resolve=>server.close(resolve));}};
}
