import {readSiteConfig,publicSiteConfig,renderSiteHtml} from './site-config.mjs';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {Client,GatewayIntentBits,SlashCommandBuilder,PermissionFlagsBits,MessageFlags,ChannelType} from 'discord.js';
import {joinVoiceChannel,entersState,VoiceConnectionStatus,createAudioPlayer,createAudioResource,AudioPlayerStatus,StreamType,NoSubscriberBehavior} from '@discordjs/voice';
import {translate} from '../public/i18n.js';
import {SocialAuth} from './social-auth.mjs';
import {DiscordAuth} from './auth.mjs';
import {Playlists} from './playlists.mjs';
import {teamspeakVisible,teamspeakRequest,teamspeakRoom} from './teamspeak.mjs';
import {Queue} from './queue.mjs';
import {resolveTrack,audioPipeline,suggestTracks,searchTracks} from './media.mjs';
const data=resolve(process.env.DATA_DIR||'data');mkdirSync(data,{recursive:true});
const port=Number(process.env.PORT||8787),rooms=new Map();
const site=readSiteConfig(),origin=process.env.PUBLIC_URL||'http://localhost:8787';
if(!process.env.DISCORD_CLIENT_ID)throw Error('Set DISCORD_CLIENT_ID to your own Discord application ID.');
const auth=new DiscordAuth({clientId:process.env.DISCORD_CLIENT_ID,origin,secure:process.env.COOKIE_SECURE?process.env.COOKIE_SECURE!=='false':new URL(origin).protocol==='https:'});
const playlists=new Playlists(data),playlistResolving=new Set();
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildVoiceStates]});
const social=new SocialAuth(auth,join(data,'login-links.json'),Object.fromEntries(['github','google'].map(provider=>[provider,{clientId:process.env[provider.toUpperCase()+'_CLIENT_ID'],clientSecret:process.env[provider.toUpperCase()+'_CLIENT_SECRET']}])));
auth.socialGuilds=async session=>{
 if(!session.discordId||!client.isReady())return new Set();
 const ids=[];for(const guild of client.guilds.cache.values()){const member=await guild.members.fetch({user:session.discordId,force:true}).catch(()=>null);if(member)ids.push(guild.id);}return new Set(ids);
};
let connecting=false,loginError=null;
const tokenFile=join(data,'discord-token');
const commands=[
 new SlashCommandBuilder().setName('play').setDescription('Musiklink zur Queue hinzufügen').addStringOption(o=>o.setName('link').setDescription('Spotify, YouTube, SoundCloud oder Audio-Dateilink').setRequired(true)),
 ...[['join','Dem Sprachkanal beitreten'],['queue','Warteschlange anzeigen'],['pause','Wiedergabe pausieren'],['resume','Wiedergabe fortsetzen'],['skip','Aktuellen Titel überspringen'],['stop','Wiedergabe stoppen und Queue leeren'],['leave','Sprachkanal verlassen; Queue behalten'],['shuffle','Warteschlange mischen']].map(([name,description])=>new SlashCommandBuilder().setName(name).setDescription(description)),
 new SlashCommandBuilder().setName('remove').setDescription('Einen Titel aus der Queue entfernen').addIntegerOption(o=>o.setName('position').setDescription('Position in der Warteschlange').setMinValue(1).setRequired(true))
].map(c=>c.setDMPermission(false).toJSON());
const descriptions={play:'Add a music link to the queue',join:'Join your voice channel',queue:'Show the music queue',pause:'Pause playback',resume:'Resume playback',skip:'Skip the current track',stop:'Stop playback and clear the queue',leave:'Leave voice and keep the queue',shuffle:'Shuffle the queue',remove:'Remove a queued track'};
for(const command of commands){
 command.description_localizations={de:command.description};command.description=descriptions[command.name];
 for(const option of command.options||[]){option.description_localizations={de:option.description};option.description=option.name==='link'?'Apple Music, Spotify, YouTube, SoundCloud or direct audio link':'Position in the queue';}
}
function room(id){
 if(!/^\d{17,20}$/.test(id))throw Error('Ungültiger Discord-Server.');
 if(!rooms.has(id))rooms.set(id,{queue:new Queue(data,id),voice:null,channelId:null,channelName:null,pending:Promise.resolve(),resolving:0});
 return rooms.get(id);
}
for(const name of readdirSync(data))if(/^\d{17,20}\.json$/.test(name))room(name.slice(0,-5));
function playerFor(r){return (track,done)=>{
 const player=createAudioPlayer({behaviors:{noSubscriber:NoSubscriberBehavior.Pause}});
 let pipeline,resource;
 pipeline=audioPipeline(track,error=>done(error),client.channels.cache.get(r.channelId)?.bitrate||128000);
 resource=createAudioResource(pipeline.stream,{inputType:StreamType.OggOpus});
 player.on('error',()=>done(Error('Audio-Wiedergabe fehlgeschlagen.')));
 player.on(AudioPlayerStatus.Idle,()=>done());
 const subscription=r.voice.subscribe(player);if(!subscription){pipeline.stop();throw Error('Sprachverbindung nicht bereit.');}
 player.play(resource);
 return {stop(){player.removeAllListeners();player.stop(true);subscription.unsubscribe();pipeline.stop();},pause(){player.pause();},resume(){player.unpause();},position(){return resource.playbackDuration/1000;},status(){return player.state.status===AudioPlayerStatus.Playing?'playing':'buffering';}};
};}
async function joinVoice(r,member){
 const channel=member.voice.channel;if(!channel||channel.type!==ChannelType.GuildVoice)throw Error('Bitte einem normalen Discord-Sprachkanal beitreten.');
 const permissions=channel.permissionsFor(client.user);
 if(!permissions?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect,PermissionFlagsBits.Speak]))throw Error('Dem Bot fehlen Kanal ansehen, Verbinden oder Sprechen.');
 if(r.voice){
  const voice=r.voice;
  if(r.channelId!==channel.id){r.channelId=channel.id;r.channelName=channel.name;voice.rejoin({channelId:channel.id,selfDeaf:true,selfMute:false});}
  try{await entersState(voice,VoiceConnectionStatus.Ready,20000);}catch{if(r.voice===voice)leave(r);throw Error('Discord-Sprachverbindung konnte nicht aufgebaut werden.');}
  return;
 }
 const voice=joinVoiceChannel({channelId:channel.id,guildId:channel.guild.id,adapterCreator:channel.guild.voiceAdapterCreator,selfDeaf:true});
 r.voice=voice;r.channelId=channel.id;r.channelName=channel.name;
 voice.on(VoiceConnectionStatus.Destroyed,()=>{if(r.voice===voice){r.voice=null;r.channelId=null;r.channelName=null;r.queue.detach();}});
 voice.on('error',()=>{r.queue.lastError='Sprachverbindung fehlgeschlagen.';});
 voice.on(VoiceConnectionStatus.Disconnected,async()=>{
  try{await Promise.race([entersState(voice,VoiceConnectionStatus.Signalling,5000),entersState(voice,VoiceConnectionStatus.Connecting,5000)]);}catch{if(r.voice===voice)leave(r);}
 });
 try{await entersState(voice,VoiceConnectionStatus.Ready,20000);if(r.voice!==voice)throw Error('Sprachverbindung wurde beendet.');r.queue.connect=playerFor(r);r.queue.start();}
 catch(error){if(r.voice===voice)leave(r);throw Error('Discord-Sprachverbindung konnte nicht aufgebaut werden.');}
}
function leave(r){r.queue.detach();const voice=r.voice;r.voice=null;r.channelId=null;r.channelName=null;if(voice&&voice.state.status!==VoiceConnectionStatus.Destroyed)voice.destroy();}
function control(r,action,id,direction){
 const q=r.queue;
 if(action==='pause')q.pause(true);else if(action==='resume')q.pause(false);else if(action==='skip')q.skip();else if(action==='stop')q.stop();else if(action==='leave')leave(r);else if(action==='shuffle')q.shuffle();else if(action==='remove')q.remove(id);else if(action==='move')q.move(id,direction);else throw Error('Unbekannte Aktion.');
}
async function enqueue(r,link,by){
 if(r.resolving>=10)throw Error('Zu viele Titel werden gerade geladen. Kurz warten.');
 r.resolving++;
 const work=r.pending.catch(()=>{}).then(async()=>{if(r.queue.pending.length>=100)throw Error('Queue voll.');const track=await resolveTrack(link,by);return r.queue.add(track);});
 r.pending=work;try{return await work;}finally{r.resolving--;}
}
client.on('interactionCreate',async interaction=>{
 if(!interaction.isChatInputCommand()||!interaction.inGuild())return;
 try{
  await interaction.deferReply({flags:MessageFlags.Ephemeral});
  const r=room(interaction.guildId),command=interaction.commandName;
  if(command==='queue'){
   const q=r.queue;await interaction.editReply({content:[q.current?translate('Läuft: '+q.current.title,interaction.locale):translate('Aktuell läuft nichts.',interaction.locale),...q.pending.slice(0,20).map((t,i)=>`${i+1}. ${t.title}`)].join('\n').slice(0,1950),allowedMentions:{parse:[]}});return;
  }
  const member=await interaction.guild.members.fetch(interaction.user.id);
  if(!member.voice.channelId)throw Error('Bitte zuerst einem Sprachkanal beitreten.');
  if(command!=='play'&&command!=='join'&&r.channelId&&member.voice.channelId!==r.channelId)throw Error('Du musst im selben Sprachkanal wie der Bot sein.');
  if(command==='play'||command==='join')await joinVoice(r,member);
  if(command==='play'){
   const track=await enqueue(r,interaction.options.getString('link',true),interaction.user.displayName);
   await interaction.editReply({content:translate('Zur Queue hinzugefügt: '+track.title+(track.appleMusicUrl?' (Apple Music → YouTube)':track.spotifyUrl?' (Spotify → YouTube)':''),interaction.locale),allowedMentions:{parse:[]}});
  }else if(command==='join')await interaction.editReply(translate('Bereit. Mit /play einen Musiklink hinzufügen.',interaction.locale));
  else{control(r,command,command==='remove'?r.queue.pending[interaction.options.getInteger('position',true)-1]?.id:undefined);await interaction.editReply(translate('Erledigt.',interaction.locale));}
 }catch(error){const text=String(error.message).startsWith('Command failed:')?'Die Musikquelle konnte nicht gelesen werden. Bitte einen anderen Link versuchen.':error.message;try{await interaction.editReply({content:translate(String(text),interaction.locale).slice(0,1800),allowedMentions:{parse:[]}});}catch{}}
});
client.on('voiceStateUpdate',old=>{
 const r=rooms.get(old.guild.id);if(!r?.channelId)return;
 const channel=old.guild.channels.cache.get(r.channelId);
 if(!channel?.members.some(m=>!m.user.bot))leave(r);
});
async function register(guild){try{await guild.commands.set(commands);}catch{loginError='Slash-Befehle konnten nicht registriert werden. Bot mit applications.commands einladen.';}}
client.on('clientReady',async()=>{console.log('Discord verbunden.');for(const guild of client.guilds.cache.values())await register(guild);});
client.on('guildCreate',register);client.on('error',()=>{loginError='Discord-Verbindung meldet einen Fehler.';});
async function login(token){
 if(connecting||client.isReady())throw Error('Der Bot ist bereits verbunden oder verbindet sich.');
 if(!token||!/^[A-Za-z0-9._-]{40,200}$/.test(token))throw Error('Ungültiges Bot-Token-Format.');
 connecting=true;loginError=null;
 try{await client.login(token);writeFileSync(tokenFile,token,{mode:0o600});}
 catch{loginError='Discord-Anmeldung fehlgeschlagen. Bot-Token prüfen.';client.destroy();throw Error(loginError);}
 finally{connecting=false;}
}
const assets={'/privacy':['privacy.html','text/html; charset=utf-8'],'/terms':['terms.html','text/html; charset=utf-8'],'/discovery.js':['discovery.js','text/javascript; charset=utf-8'],'/dashboard-state.js':['dashboard-state.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/i18n.js':['i18n.js','text/javascript; charset=utf-8']};
function respond(res,status,body,type='application/json'){if(body?.error)body.error=translate(body.error,res.locale);res.writeHead(status,{'Content-Type':type});res.end(type.startsWith('application/json')?JSON.stringify(body):body);}
async function body(req){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)throw Error('Anfrage zu groß.');}return JSON.parse(raw||'{}');}
async function snapshot(session){const result= {user:session.user,loginProvider:session.provider||'discord',linkedLogins:social.linkedProviders(session.user.id),online:client.isReady(),connecting,error:loginError,inviteUrl:client.user?`https://discord.com/oauth2/authorize?client_id=${client.user.id}&permissions=36701184&scope=bot%20applications.commands`:null,rooms:[...new Set([...rooms.keys(),...client.guilds.cache.keys()])].filter(id=>client.guilds.cache.has(id)&&session.guildIds.has(id)).map(id=>{const r=room(id);return {id,provider:'discord',name:client.guilds.cache.get(id)?.name||'Discord-Server',channel:r.channelName,connected:r.voice?.state.status===VoiceConnectionStatus.Ready,...r.queue.snapshot()};})};if(teamspeakVisible(session))result.rooms.push(await teamspeakRoom(session));return result;}
async function authorizeTarget(session,id){
 if(id==='teamspeak'){
  if(!teamspeakVisible(session)||!(session.provider?await auth.socialGuilds(session):await auth.guilds(session.token)).has(process.env.TS_DISCORD_GUILD_ID))throw Error('Du bist kein Mitglied dieses Discord-Servers.');
  return null;
 }
 if(!client.isReady()||!client.guilds.cache.has(id))throw Error('Bot ist nicht mit diesem Server verbunden.');
 if(!session.guildIds.has(id))throw Error('Du bist kein Mitglied dieses Discord-Servers.');
 const member=await client.guilds.cache.get(id).members.fetch({user:session.user.id,force:true}).catch(()=>null);
 if(!member)throw Error('Du bist kein Mitglied dieses Discord-Servers.');
 return room(id);
}
async function queueSaved(r,tracks,name){
 const work=r.pending.catch(()=>{}).then(()=>r.queue.addMany(tracks.map(track=>({...track,requestedBy:name}))));r.pending=work;return work;
}
const server=createServer(async(req,res)=>{
 res.locale=(req.headers['accept-language']||'en').split(',')[0];
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' https:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 try{
  const url=new URL(req.url,auth.origin),path=url.pathname;
  if(path==='/api/auth/providers'&&req.method==='GET'){respond(res,200,{github:social.enabled('github'),google:social.enabled('google')});return;}
  const socialRoute=path.match(/^\/auth\/(github|google)(\/callback)?$/);
  if(socialRoute&&req.method==='GET'){if(socialRoute[2])await social.callback(socialRoute[1],req,res,url);else await social.start(socialRoute[1],req,res);return;}
  if(path==='/auth/discord'&&req.method==='GET'){auth.start(req,res);return;}
  if(path==='/auth/discord/callback'&&req.method==='GET'){await auth.callback(req,res,url);return;}
  if(path==='/site-config.js'&&req.method==='GET'){respond(res,200,'export const site='+JSON.stringify(publicSiteConfig(site))+';','text/javascript; charset=utf-8');return;}
  if(path==='/site.css'&&req.method==='GET'){respond(res,200,':root{--green:'+site.accent+'}','text/css; charset=utf-8');return;}
  if(req.method==='GET'&&assets[path]){const [file,type]=assets[path],contents=readFileSync(new URL('../public/'+file,import.meta.url));respond(res,200,file.endsWith('.html')?renderSiteHtml(contents.toString('utf8'),site):contents,type);return;}
  if(path==='/healthz'&&req.method==='GET'){respond(res,200,{status:'ok',discord:client.isReady()});return;}
  if(req.method==='POST'){
   const origin=req.headers.origin;
   if(!origin||new URL(origin).host!==req.headers.host||!(req.headers['content-type']||'').startsWith('application/json')){respond(res,403,{error:'Ungültige Anfragequelle.'});return;}
  }
  const session=await auth.session(req);
  if(!session){respond(res,401,{error:'Bitte anmelden.'});return;}
  if(path==='/api/logout'&&req.method==='POST'){auth.logout(req,res);respond(res,200,{ok:true});return;}
  if(path==='/api/state'&&req.method==='GET'){respond(res,200,await snapshot(session));return;}
  if(path==='/api/playlists'&&req.method==='GET'){respond(res,200,{playlists:playlists.list(session.user.id)});return;}
  if(path==='/api/playlists'&&req.method==='POST'){
   const input=await body(req),user=session.user.id;
   if(input.action==='create')playlists.create(user,input.name);
   else if(input.action==='snapshot'){
    const r=await authorizeTarget(session,input.guildId),view=r?r.queue.snapshot():await teamspeakRoom(session);
    const tracks=[view.current,...view.tracks].filter(Boolean);if(!tracks.length)throw Error('The queue is empty.');playlists.create(user,input.name,tracks);
   }else if(input.action==='add'){
    playlists.get(user,input.id);
    if(playlistResolving.has(user)||playlistResolving.size>=2)throw Error('Please wait for the current playlist track to finish loading.');
    playlistResolving.add(user);try{const track=await resolveTrack(String(input.link||''),session.user.name);playlists.change(user,input.id,'add',track);}finally{playlistResolving.delete(user);}
   }else playlists.change(user,input.id,input.action,input.action==='rename'?input.name:input.trackId);
   respond(res,200,{playlists:playlists.list(user)});return;
  }
  if(path==='/api/teamspeak/link'&&req.method==='POST'){
   await authorizeTarget(session,'teamspeak');respond(res,200,await teamspeakRequest('/link',session.user,{}));return;
  }
  if(path==='/api/search'&&req.method==='GET'){
   const id=url.searchParams.get('guildId');
   if(id&&!(id==='teamspeak'&&teamspeakVisible(session))&&!(client.guilds.cache.has(id)&&session.guildIds.has(id))){respond(res,403,{error:'You are not a member of this server.'});return;}
   respond(res,200,await searchTracks(url.searchParams.get('q')));return;
  }
  if(path==='/api/suggestions'&&req.method==='GET'){
   const id=url.searchParams.get('guildId');
   if(id==='teamspeak'&&teamspeakVisible(session)){const view=await teamspeakRoom(session);respond(res,200,{tracks:await suggestTracks(view.current||view.tracks[0],view.tracks)});return;}
   if(!client.guilds.cache.has(id)||!session.guildIds.has(id)){respond(res,403,{error:'Du bist kein Mitglied dieses Discord-Servers.'});return;}
   const q=room(id).queue,seed=q.current||q.pending[0];
   respond(res,200,{tracks:await suggestTracks(seed,q.pending)});return;
  }
  if(path==='/api/action'&&req.method==='POST'){
   const input=await body(req);
   if(!((input.guildId==='teamspeak'&&teamspeakVisible(session))||session.guildIds.has(input.guildId))){respond(res,403,{error:'Du bist kein Mitglied dieses Discord-Servers.'});return;}
   const r=await authorizeTarget(session,input.guildId);
   if(input.guildId==='teamspeak'){
    let tracks;
    if(input.action==='add')tracks=[await resolveTrack(String(input.link||''),session.user.name)];
    if(input.action==='playlist')tracks=playlists.get(session.user.id,input.playlistId).tracks;
    const result=await teamspeakRequest('/command',session.user,tracks?{action:'enqueue',tracks}:{action:input.action,id:input.id});respond(res,200,{ok:true,...result});return;
   }
   if(input.action==='add'){await enqueue(r,String(input.link||''),session.user.name);}
   else if(input.action==='playlist'){const list=playlists.get(session.user.id,input.playlistId);if(!list.tracks.length)throw Error('This playlist is empty.');await queueSaved(r,list.tracks,session.user.name);}
   else control(r,input.action,input.id,input.direction);
   respond(res,200,{ok:true});return;
  }
  respond(res,404,{error:'Nicht gefunden.'});
 }catch(error){respond(res,400,{error:String(error.message).startsWith('Command failed:')?'Musikquelle konnte nicht gelesen werden.':String(error.message).slice(0,300)});}
});
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Music dashboard ready on port '+port));
setInterval(()=>auth.prune(),60000).unref();
const stored=process.env.DISCORD_TOKEN||(existsSync(tokenFile)?readFileSync(tokenFile,'utf8').trim():null);if(stored)login(stored).catch(()=>console.error('Discord-Anmeldung fehlgeschlagen; Bot-Token auf dem Server prüfen.'));
let closing=false;function shutdown(){if(closing)return;closing=true;for(const r of rooms.values())leave(r);client.destroy();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),5000).unref();}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
