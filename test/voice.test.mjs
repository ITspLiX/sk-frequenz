import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {PassThrough} from 'node:stream';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as discord from 'discord.js';
import * as voice from '@discordjs/voice';
test('/play follows its requesting member; other controls remain restricted',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'music-voice-'));let client,server;const joins=[],moves=[],members=new Map();let suggestionCalls=0;
 const guild={id:'123456789012345678',members:{fetch:async input=>members.get(typeof input==='object'?input.user:input)},channels:{cache:new Map()}};
 const channel=id=>({id,name:id,type:discord.ChannelType.GuildVoice,guild,permissionsFor:()=>({has:()=>true})});
 const a=channel('channel-a'),b=channel('channel-b');
 members.set('123456789012345679',{voice:{channel:b,channelId:b.id}});
 members.set('alice',{voice:{channel:a,channelId:a.id}});members.set('bob',{voice:{channel:b,channelId:b.id}});
 class Client extends EventEmitter{constructor(){super();client=this;this.channels={cache:new Map([[a.id,a],[b.id,b]])};this.user={id:'bot'};this.guilds={cache:new Map([[guild.id,guild],['987654321098765432',{id:'987654321098765432',name:'Private server'}]])};}isReady(){return true;}destroy(){}}
 mock.module('discord.js',{exports:{Client,GatewayIntentBits:discord.GatewayIntentBits,SlashCommandBuilder:discord.SlashCommandBuilder,PermissionFlagsBits:discord.PermissionFlagsBits,MessageFlags:discord.MessageFlags,ChannelType:discord.ChannelType}});
 const connection=new EventEmitter();connection.state={status:voice.VoiceConnectionStatus.Ready};connection.subscribe=()=>({unsubscribe(){}});connection.destroy=()=>{connection.state={status:voice.VoiceConnectionStatus.Destroyed};connection.emit(voice.VoiceConnectionStatus.Destroyed);};connection.rejoin=options=>{moves.push(options.channelId);return true;};
 mock.module('@discordjs/voice',{exports:{joinVoiceChannel:options=>{joins.push(options.channelId);return connection;},entersState:async value=>value,VoiceConnectionStatus:voice.VoiceConnectionStatus,createAudioPlayer:voice.createAudioPlayer,createAudioResource:voice.createAudioResource,AudioPlayerStatus:voice.AudioPlayerStatus,StreamType:voice.StreamType,NoSubscriberBehavior:voice.NoSubscriberBehavior}});
 mock.module('../src/media.mjs',{exports:{searchTracks:async query=>({source:'spotify',tracks:[{title:query,url:'https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8'}]}),suggestTracks:async()=>{suggestionCalls++;return [{title:'Suggested track',url:'https://www.youtube.com/watch?v=ABCDEFGHIJK'}];},parseLink:url=>({kind:'youtube',url}),resolveTrack:async(_url,requestedBy)=>({kind:'youtube',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',title:'Test track',artist:'Test artist',requestedBy}),audioPipeline:()=>{const stream=new PassThrough();return {stream,stop:()=>stream.destroy()};}}});
 mock.module('../src/auth.mjs',{exports:{DiscordAuth:class {constructor(){this.origin='http://localhost';}prune(){}async session(){return {user:{id:'123456789012345679',name:'Bob'},guildIds:new Set([guild.id])};}}}});
 mock.module('node:http',{exports:{createServer:(...args)=>{server=createServer(...args);return server;}}});
 process.env.DISCORD_CLIENT_ID='123456789012345678';process.env.DATA_DIR=dir;process.env.PORT='0';process.env.HOST='127.0.0.1';process.env.DISCORD_TOKEN='';
 try{
  await import('../src/main.mjs');if(!server.listening)await once(server,'listening');
  const command=(name,user)=>new Promise(resolve=>client.emit('interactionCreate',{isChatInputCommand:()=>true,inGuild:()=>true,guildId:guild.id,guild,commandName:name,locale:'en',user:{id:user,displayName:user},deferReply:async()=>{},editReply:async content=>resolve(content),options:{getString:()=> 'https://example.com/song.mp3'}}));
  const first=await command('play','alice');assert.match(first.content,/Added to queue/);assert.deepEqual(joins,[a.id]);
  const second=await command('play','bob');assert.match(second.content,/Added to queue/);assert.deepEqual(moves,[b.id]);
  const denied=await command('skip','alice');assert.match(denied.content,/same voice channel/);
  members.set('stage',{voice:{channel:{...a,type:discord.ChannelType.GuildStageVoice},channelId:a.id}});
  const stage=await command('play','stage');assert.match(stage.content,/regular Discord voice channel/);assert.deepEqual(moves,[b.id]);
  await command('leave','bob');
  const base='http://127.0.0.1:'+server.address().port;
  const state=await(await fetch(base+'/api/state')).json();assert.deepEqual(state.rooms.map(room=>room.id),[guild.id]);
  const browse=await fetch(base+'/api/search?q=artist');assert.equal(browse.status,200);assert.equal((await browse.json()).tracks[0].title,'artist');assert.equal((await fetch(base+'/api/search?guildId=unknown&q=artist')).status,403);
  const suggestions=await fetch(base+'/api/suggestions?guildId='+guild.id);assert.equal(suggestions.status,200);assert.equal((await suggestions.json()).tracks[0].title,'Suggested track');
  const hidden=await fetch(base+'/api/suggestions?guildId=987654321098765432');assert.equal(hidden.status,403);assert.equal(suggestionCalls,1);
  const found=await fetch(base+'/api/search?guildId='+guild.id+'&q=Daft%20Punk');assert.equal(found.status,200);assert.equal((await found.json()).tracks[0].title,'Daft Punk');
  const deniedSearch=await fetch(base+'/api/search?guildId=987654321098765432&q=artist');assert.equal(deniedSearch.status,403);
  const afterSuggestions=await(await fetch(base+'/api/state')).json();assert.deepEqual(afterSuggestions.rooms[0].tracks,state.rooms[0].tracks);
  const post=async(path,input)=>{const response=await fetch(base+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(input)});return {status:response.status,body:await response.json()};};
  const movedTrackId=afterSuggestions.rooms[0].tracks[1].id;
  assert.equal((await post('/api/action',{guildId:guild.id,action:'move',id:movedTrackId,direction:-1})).status,200);
  const moved=await(await fetch(base+'/api/state')).json();assert.equal(moved.rooms[0].tracks[0].id,movedTrackId);
  assert.equal((await post('/api/action',{guildId:guild.id,action:'move',id:movedTrackId,direction:10})).status,400);
  const created=await post('/api/playlists',{action:'snapshot',guildId:guild.id,name:'Saved queue'});assert.equal(created.status,200);assert.equal(created.body.playlists[0].tracks.length,2);const list=created.body.playlists[0];
  const queued=await post('/api/action',{guildId:guild.id,action:'playlist',playlistId:list.id});assert.equal(queued.status,200);const after=await(await fetch(base+'/api/state')).json();assert.equal(after.rooms[0].tracks.length,4);
  const badList=await post('/api/action',{guildId:guild.id,action:'playlist',playlistId:'not-owned'});assert.equal(badList.status,400);
  const forbidden=await fetch(base+'/api/action',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({guildId:'987654321098765432',action:'stop'})});assert.equal(forbidden.status,403);

 }finally{if(server)await new Promise(resolve=>server.close(resolve));mock.restoreAll();await rm(dir,{recursive:true,force:true});}
});
