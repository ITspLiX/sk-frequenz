import {appleMusicUrl,readAppleMusic} from './apple-music.mjs';
import {SpotifySearch} from './spotify-search.mjs';
import {suggestionQuery,selectSuggestions} from './suggestions.mjs';
import {spotifyUrl,readSpotify,spotifyMatch} from './spotify.mjs';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve4} from 'node:dns/promises';
import {isIP} from 'node:net';
import https from 'node:https';
const exec=promisify(execFile);
const ytdlp=process.env.YTDLP_PATH||'yt-dlp';
export function publicIPv4(ip){
 const p=ip.split('.').map(Number);if(p.length!==4||p.some(x=>!Number.isInteger(x)||x<0||x>255))return false;
 const [a,b]=p;
 return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51)||a===203&&b===0);
}
export function parseLink(raw){
 let url;try{url=new URL(raw);}catch{throw Error('Bitte einen vollständigen HTTPS-Musiklink angeben.');}
 if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443'||raw.length>2048)throw Error('Nur öffentliche HTTPS-Links ohne Zugangsdaten sind erlaubt.');
 url.hash='';const host=url.hostname.toLowerCase();
 if(['youtube.com','www.youtube.com','music.youtube.com','youtu.be'].includes(host)){
  const id=host==='youtu.be'?url.pathname.slice(1):url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)$/)?.[1];
  if(!/^[\w-]{11}$/.test(id||''))throw Error('Bitte einen einzelnen YouTube-Titel verlinken.');
  return {kind:'youtube',url:'https://www.youtube.com/watch?v='+id};
 }
 if(['soundcloud.com','www.soundcloud.com'].includes(host)&&/^\/[\w-]+\/[\w-]+\/?$/.test(url.pathname))return {kind:'soundcloud',url:url.href};
 if(host==='music.apple.com')return {kind:'applemusic',url:appleMusicUrl(url)};
 if(host==='open.spotify.com')return {kind:'spotify',url:spotifyUrl(url)};
 if(host==='spotify.link'&&/^\/[A-Za-z0-9]+\/?$/.test(url.pathname))return {kind:'spotify',url:url.href};
 if(!/\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i.test(url.pathname))throw Error('Unterstützt: Spotify-Einzeltitel, YouTube, SoundCloud und direkte Audio-Dateilinks.');
 return {kind:'audio',url:url.href};
}
export async function resolvePublic(host){
 const addresses=isIP(host)?[host]:await resolve4(host);
 if(!addresses.length||addresses.some(ip=>!publicIPv4(ip)))throw Error('Private oder reservierte Netzwerkadressen sind gesperrt.');
 return addresses[0];
}
const common=['--no-cache-dir','--ignore-config','--no-playlist','--no-warnings','--socket-timeout','15','--retries','1','--js-runtimes','node'];
const suggestionCache=new Map();let suggestionSearches=0;
export function searchQuery(value){
 if(typeof value!=='string'||value.trim().length<2||value.trim().length>150||/[\x00-\x1f]/.test(value))throw Error('Enter a title or artist (2–150 characters).');
 return value.trim().replace(/\s+/g,' ');
}
const spotifySearch=new SpotifySearch();
export async function searchTracks(value){
 const query=searchQuery(value);let fallbackReason='not-configured';
 if(spotifySearch.configured){
  try{const tracks=await spotifySearch.search(query);if(tracks.length)return {tracks,source:'spotify'};fallbackReason='empty';}
  catch{fallbackReason='unavailable';}
 }
 return {tracks:selectSuggestions(null,[],await searchEntries(query)),source:'youtube',fallbackReason};
}
export async function suggestTracks(seed,queued=[]){
 const query=suggestionQuery(seed);if(!query)return [];
 return selectSuggestions(seed,queued,await searchEntries(query));
}
async function searchEntries(query){
 let cached=suggestionCache.get(query);
 if(!cached||cached.expires<Date.now()){
  if(suggestionSearches>=2)throw Error('Music search is busy. Please try again shortly.');
  if(suggestionCache.size>=100)suggestionCache.delete(suggestionCache.keys().next().value);
  suggestionSearches++;
  cached={expires:Date.now()+600000};
  // shortcut: artist/title search, use a recommendation provider if cross-artist ranking is needed.
  cached.result=exec(ytdlp,[...common,'--flat-playlist','--dump-single-json','--skip-download','--','ytsearch36:'+query],{timeout:25000,maxBuffer:8*1024*1024}).then(({stdout})=>JSON.parse(stdout).entries||[]).catch(()=>{cached.expires=Date.now()+30000;throw Error('Music search could not be loaded. Please try again.');}).finally(()=>{suggestionSearches--;});
  suggestionCache.set(query,cached);
 }
 return await cached.result;
}
export async function resolveTrack(raw,requestedBy){
 const link=parseLink(raw);
 if(['spotify','applemusic'].includes(link.kind)){
  const spotify=link.kind==='applemusic'?await readAppleMusic(link):await readSpotify(link);
  const {stdout}=await exec(ytdlp,[...common,'--flat-playlist','--dump-single-json','--skip-download','--','ytsearch5:'+spotify.primaryArtist+' '+spotify.title+' audio'],{timeout:25000,maxBuffer:8*1024*1024});
  const match=spotifyMatch(spotify,JSON.parse(stdout).entries||[],link.kind==='applemusic'?'Apple Music':'Spotify');
  return {kind:'youtube',url:'https://www.youtube.com/watch?v='+match.id,title:spotify.title,artist:spotify.artist,duration:match.duration,thumbnail:spotify.thumbnail,requestedBy,...(spotify.appleMusicUrl?{appleMusicUrl:spotify.appleMusicUrl}:{spotifyUrl:spotify.spotifyUrl}),matchedTitle:String(match.title).slice(0,200)};
 }
 if(link.kind==='audio'){
  await resolvePublic(new URL(link.url).hostname);
  return {...link,title:decodeURIComponent(new URL(link.url).pathname.split('/').pop()).slice(0,200),artist:'Audio file',duration:null,thumbnail:null,requestedBy};
 }
 const {stdout}=await exec(ytdlp,[...common,'--dump-single-json','--skip-download','--',link.url],{timeout:45000,maxBuffer:8*1024*1024});
 const data=JSON.parse(stdout);
 if(data.is_live||!Number.isFinite(data.duration)||data.duration<=0||data.duration>7200)throw Error('Bitte einen Titel mit maximal zwei Stunden Länge wählen; Livestreams sind nicht unterstützt.');
 let thumbnail=null;try{const u=new URL(data.thumbnail);if(u.protocol==='https:')thumbnail=u.href;}catch{}
 return {...link,title:String(data.title||'Unknown title').slice(0,200),artist:String(data.uploader||data.artist||'Unknown artist').slice(0,100),duration:data.duration,thumbnail,requestedBy};
}
// DNS is resolved and pinned for every redirect, so audio URLs cannot reach the LAN.
async function openAudio(raw,signal,redirects=0){
 const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443')throw Error('Ungültige Audio-Weiterleitung.');
 const ip=await resolvePublic(url.hostname);
 return new Promise((resolve,reject)=>{
  const req=https.get(url,{signal,headers:{'User-Agent':'sK-Frequenz/1.0 (self-hosted audio player)'},lookup:(_host,options,callback)=>callback(null,options.all?[{address:ip,family:4}]:ip,options.all?undefined:4),timeout:15000},res=>{
   if([301,302,303,307,308].includes(res.statusCode)){
    res.resume();if(redirects>=4||!res.headers.location){reject(Error('Zu viele Audio-Weiterleitungen.'));return;}
    openAudio(new URL(res.headers.location,url).href,signal,redirects+1).then(resolve,reject);return;
   }
   if(res.statusCode!==200||!/^audio\/|^application\/ogg/i.test(res.headers['content-type']||'')){res.resume();reject(Error('Der Link liefert keine unterstützte Audiodatei.'));return;}
   resolve(res);
  });req.on('timeout',()=>req.destroy(Error('Audio-Server antwortet nicht.')));req.on('error',reject);
 });
}
export function audioOutputArgs(bitrate=128000){
 const rate=Number.isFinite(bitrate)?Math.max(8000,Math.min(384000,Math.round(bitrate))):128000;
 return ['-vn','-ar','48000','-ac','2','-c:a','libopus','-b:a',String(rate),'-vbr','on','-compression_level','10','-application','audio','-frame_duration','20','-f','opus','pipe:1'];
}
export function audioPipeline(track,onError,bitrate){
 const ffmpeg=spawn(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-protocol_whitelist','pipe','-i','pipe:0',...audioOutputArgs(bitrate)],{stdio:['pipe','pipe','pipe'],windowsHide:true});
 const controller=new AbortController();let downloader,stream,stopped=false,stderr='';
 const report=error=>{if(!stopped)onError(Error(error.message||'Audio-Verarbeitung fehlgeschlagen.'));};
 ffmpeg.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-2000);});ffmpeg.on('error',report);ffmpeg.stdin.on('error',()=>{});
 ffmpeg.on('close',code=>{if(code!==0&&!stopped)report(Error('Audio-Verarbeitung fehlgeschlagen.'));});
 if(track.kind==='audio')openAudio(track.url,controller.signal).then(input=>{stream=input;input.on('error',report);if(stopped)input.destroy();else input.pipe(ffmpeg.stdin);}).catch(report);
 else{
  downloader=spawn(ytdlp,[...common,'-f','bestaudio','-o','-','--',track.url],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  downloader.on('error',report);downloader.stdout.on('error',report);downloader.stderr.resume();downloader.on('close',code=>{if(code!==0&&!stopped)report(Error('Quelle kann gerade nicht abgespielt werden.'));});downloader.stdout.pipe(ffmpeg.stdin);
 }
 const startup=setTimeout(()=>report(Error('Audiostart hat zu lange gedauert.')),30000);ffmpeg.stdout.once('readable',()=>clearTimeout(startup));
 const maximum=setTimeout(()=>report(Error('Maximale Wiedergabedauer erreicht.')),2*60*60*1000);
 return {stream:ffmpeg.stdout,stop(){stopped=true;clearTimeout(startup);clearTimeout(maximum);controller.abort();stream?.destroy();downloader?.kill('SIGKILL');ffmpeg.kill('SIGKILL');}};
}
