import {createHash} from 'node:crypto';
export const teamspeakEnabled=()=>!!(process.env.TS_BRIDGE_URL&&process.env.TS_BRIDGE_TOKEN&&process.env.TS_DISCORD_GUILD_ID);
export const teamspeakVisible=session=>teamspeakEnabled()&&session.guildIds.has(process.env.TS_DISCORD_GUILD_ID);
export async function teamspeakRequest(path,user,input){
 const response=await fetch(process.env.TS_BRIDGE_URL+path+(input?'':'?discordId='+encodeURIComponent(user.id)),{method:input?'POST':'GET',headers:{Authorization:'Bearer '+process.env.TS_BRIDGE_TOKEN,...(input?{'Content-Type':'application/json'}:{})},body:input?JSON.stringify({...input,discordId:user.id}):undefined,signal:AbortSignal.timeout(input?45000:2500)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'TeamSpeak command failed.');return result;
}
function track(source,index){
 let thumbnail=null;try{const id=new URL(source.url).searchParams.get('v');if(/^[\w-]{11}$/.test(id||''))thumbnail='https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';}catch{}
 return {id:String(index+1)+':'+createHash('sha256').update(source.url+'\n'+source.title).digest('hex').slice(0,12),kind:source.kind==='radio'?'audio':'youtube',title:source.liveTitle||source.title,url:source.url,artist:source.title.includes(' - ')?source.title.split(' - ')[0].slice(0,100):'Unknown artist',duration:source.durationSec??null,thumbnail,requestedBy:typeof source.requesterName==='string'&&source.requesterName.trim()?source.requesterName.slice(0,100):source.auto?'Auto-DJ':'TeamSpeak'};
}
export async function teamspeakRoom(session){
 const base={id:'teamspeak',provider:'teamspeak',name:process.env.TS_ROOM_NAME||'TeamSpeak',current:null,tracks:[],channel:null,connected:false,online:false,linked:false,paused:false,status:'idle',elapsed:0,lastError:null};
 try{const data=await teamspeakRequest('/state',session.user),audio=data.audio||{};return {...base,online:data.online,connected:data.online&&data.linked,linked:data.linked,linkedName:data.linkedName,channel:data.channel,current:audio.current?track(audio.current,-1):null,tracks:(audio.upcoming||[]).map(track),paused:!!audio.paused,status:audio.paused?'paused':audio.playing?'playing':'idle',elapsed:audio.positionSec||0};}catch{return {...base,lastError:'TeamSpeak bot is currently unavailable.'};}
}
