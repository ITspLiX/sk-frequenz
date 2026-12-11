import {site} from '/site-config.js';
import {discoveryQueries,discoverySelection} from '/discovery.js';
import {queueSummary,controlState} from '/dashboard-state.js';
import {copy,translate} from '/i18n.js';
function stored(key,fallback=''){try{return localStorage.getItem(key)||fallback;}catch{return fallback;}}
function remember(key,value){try{localStorage.setItem(key,value);}catch{}}
let language=stored('music-language',site.defaultLanguage);
const t=key=>copy[key]?.[language==='de'?1:0]||key;
const $=id=>document.getElementById(id);
let state=null,selected=stored('music-guild'),listKey='',coverKey='',busy=false;
let suggestionSeed='',suggestionData=[],suggestionStatus='idle',suggestionRenderKey='',suggestionRequest=0;
let searchSource='',searchFallback='',searchData=[],searchStatus='',searchRequest=0;
let currentPage='home',libraryCardsKey='';
let stale=false,refreshPromise=null,sessionExpired=false;
let discoveryKey='',discoveryData=[],discoveryStatus='idle',discoveryRequest=0;
const discoveryHistory=new Map();
let playlistUser='',playlistData=[],playlistSelected='',playlistBusy=false,playlistKey='';
const time=seconds=>Number.isFinite(seconds)?`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`:'–:––';
async function api(path,body){
 const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','Accept-Language':language}:{'Accept-Language':language},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(60000)});
 const result=await response.json();if(!response.ok){if(response.status===401){sessionExpired=true;state=null;$('app').hidden=true;$('login-view').hidden=false;}throw Error(result.error||t('failed'));}return result;
}
function text(id,value){$(id).textContent=value;}
function active(){return state?.rooms.find(r=>r.id===selected)||null;}
function node(tag,className,value){const el=document.createElement(tag);if(className)el.className=className;if(value!==undefined)el.textContent=value;return el;}
function art(track,className){if(track.thumbnail){const image=node('img',className);image.src=track.thumbnail;image.alt='';image.referrerPolicy='no-referrer';image.loading='lazy';image.decoding='async';
 if(/^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/hq720\.jpg$/.test(track.thumbnail)){
  const fallback=()=>{image.onerror=null;image.onload=null;image.src=track.thumbnail.replace('/hq720.jpg','/hqdefault.jpg');};
  image.onerror=fallback;image.onload=()=>{if(image.naturalWidth<=120)fallback();};
 }
 return image;}return node('div',className,'♫');}
function render(){
 if(!state||sessionExpired)return;
 $('login-view').hidden=true;$('app').hidden=false;
 text('connection',state.online?t('online'):state.connecting?t('connecting'):t('offline'));
 $('account-logins').dataset.provider=state.loginProvider||'discord';
 const providerNames={discord:'Discord',github:'GitHub',google:'Google'};
 text('account-login-status',t('login-via')+' '+providerNames[state.loginProvider||'discord']);
 const linked=Object.entries(state.linkedLogins||{}).filter(([,enabled])=>enabled).map(([provider])=>providerNames[provider]).filter(Boolean);
 text('account-linked-status',linked.length?t('linked-logins')+' '+linked.join(' · '):'');
 text('account-link-help',t(linked.length?'link-help-connected':'link-help'));
 text('account-discord-login',t(linked.length?'login-discord-instead':'connect-discord'));
 text('account-name',state.user?.name||'');text('account-avatar',(state.user?.name||'♫').slice(0,1).toUpperCase());
 $('invite-wrap').hidden=!state.online||state.rooms.length>0||state.loginProvider!=='discord';if(state.inviteUrl)$('invite').href=state.inviteUrl;
 const options=state.rooms.map(r=>r.id+':'+r.name).join('|');
 if($('guild').dataset.options!==options){$('guild').replaceChildren();for(const r of state.rooms){const option=node('option','',r.provider==='discord'?'Discord · '+r.name:r.name);option.value=r.id;$('guild').append(option);}if(!state.rooms.length)$('guild').append(node('option','',t('noserver')));$('guild').dataset.options=options;}
 if(!state.rooms.some(r=>r.id===selected)){selected=state.rooms[0]?.id||'';searchRequest++;searchData=[];searchStatus='';searchSource='';searchFallback='';}$('guild').value=selected;
 const room=active(),current=room?.current,controls=controlState(state,room,{busy,stale}),summary=queueSummary(room);
 $('room-onboarding').hidden=!!room;
 text('room-onboarding-help',t(state.loginProvider==='discord'?'onboarding-discord':'onboarding-social'));
 $('onboarding-discord').hidden=state.loginProvider==='discord';
 $('app').dataset.hasRoom=String(!!room);$('app').dataset.playing=String(!!current);
 text('empty-help',t(room?.provider==='teamspeak'?'empty-help-ts':'empty-help'));
 $('link').disabled=!controls.add;
 $('sync-banner').hidden=!stale;
 text('room-name',room?.name||t('room-none'));text('room-queue-count',String(summary.count));
 text('room-queue-duration',t('queue-length')+' · '+time(summary.seconds)+(summary.unknown?' +':''));
 text('room-help',t(!room?'room-none':(room.provider==='teamspeak'?!room.online:!state.online)?'room-offline':room.paused?'room-paused':current?'room-playing':room.tracks.length&&!room.connected?'room-waiting':'room-ready'));

 $('teamspeak-link').hidden=room?.provider!=='teamspeak'||room.linked;
 $('teamspeak-link-start').disabled=!room?.online;
 text('title',current?.title||t('next-great'));text('artist',current?(current.artist+(current.appleMusicUrl?' · '+t('apple-audio'):current.spotifyUrl?' · '+t('spotify-audio'):'')):t(room?.provider==='teamspeak'?'start-help-ts':room?.tracks.length&&!room.connected?'queued-waiting':'start-help'));
 text('channel',room?.channel?t('voice-channel')+' · '+room.channel:t('nochannel'));
 text('mini-title',current?.title||t('nothing'));text('mini-artist',current?.artist||t('ready-room'));
 text('player-status',room?.status==='playing'?t('playing'):room?.paused?t('paused'):current?t('loading'):t('ready'));
 $('toggle').dataset.paused=String(!current||room?.paused);
 if(room?.provider==='teamspeak')text('connection',room.online?t('ts-online'):t('ts-offline'));
 $('connection').dataset.online=String(room?.provider==='teamspeak'?room.online:state.online);$('add').setAttribute('aria-busy',String(busy));
 for(const [id,key] of [['toggle','pause'],['skip','skip'],['stop','stop'],['shuffle','shuffle'],['leave','leave']])$(id).disabled=!controls[key];
 $('add').querySelector('button').disabled=!controls.add;
 text('elapsed',time(room?.elapsed||0));text('duration',time(current?.duration||0));$('progress').max=current?.duration||1;$('progress').value=Math.min(room?.elapsed||0,current?.duration||0);
 const cover=current?.thumbnail||'';if(cover!==coverKey){coverKey=cover;if(current?.thumbnail){$('cover').replaceChildren(art(current,''));$('mini-cover').replaceChildren(art(current,''));}else{const symbol=node('div','cover-symbol',site.shortName);symbol.append(node('span','',site.name));$('cover').replaceChildren(symbol);$('mini-cover').textContent='♫';}}
 const tracks=room?.tracks||[];text('queue-count',tracks.length+' '+t('tracks'));$('empty').hidden=tracks.length>0;
 const key=language+selected+busy+stale+controls.add+JSON.stringify(tracks);if(key!==listKey){listKey=key;$('tracks').replaceChildren();tracks.forEach((track,index)=>{
  const row=node('div','track');row.append(node('span','track-number',String(index+1)));const main=node('div','track-main');main.append(art(track,'track-art'));const meta=node('div');meta.title=track.title;meta.append(node('strong','track-title',track.title),node('span','track-artist',track.artist+(track.appleMusicUrl?' · '+t('apple-audio'):track.spotifyUrl?' · '+t('spotify-audio'):'')));main.append(meta);row.append(main,node('span','track-by',track.requestedBy),node('span','track-time',time(track.duration)));const remove=node('button','remove','×');remove.type='button';remove.title=t('remove');remove.setAttribute('aria-label',t('remove')+': '+track.title);remove.disabled=!controls.add;remove.addEventListener('click',()=>action('remove',{id:track.id}));
  const actions=node('div','queue-actions');
  if(room.provider!=='teamspeak')for(const [direction,label,symbol] of [[-1,'move-up','↑'],[1,'move-down','↓']]){const move=node('button','queue-move',symbol);move.type='button';move.title=t(label);move.setAttribute('aria-label',t(label)+': '+track.title);move.disabled=!controls.move||(direction===-1?index===0:index===tracks.length-1);move.addEventListener('click',()=>action('move',{id:track.id,direction}));actions.append(move);}
  actions.append(remove);row.append(actions);$('tracks').append(row);
 });}
 renderPlaylists();
 renderSearch();
 updateSuggestions(room);
 updateDiscovery(room);
 if(state.error||room?.lastError)text('notice',translate(state.error||room.lastError,language));
}
async function refresh(force=false){
 if(refreshPromise){if(!force)return refreshPromise;await refreshPromise;}
 if(sessionExpired)return;
 refreshPromise=(async()=>{try{const next=await api('state');if(sessionExpired)return;state=next;stale=false;render();}catch(error){if(!sessionExpired&&state){stale=true;render();}else if(!sessionExpired)text('login-error',t('disconnected'));}})();
 try{await refreshPromise;}finally{refreshPromise=null;}
}
$('sync-retry').addEventListener('click',()=>refresh());
async function action(action,extra={}){
 if(!selected||busy||stale)return;
 if(action==='stop'&&!confirm(t('stop-confirm')))return;if(action==='leave'&&!confirm(t('leave-confirm')))return;
 const guildId=selected;busy=true;render();
 try{const result=await api('action',{guildId,action,...extra});await refresh(true);if(selected===guildId)text('notice',result.message||'');}catch(error){if(selected===guildId)text('notice',error.message);}finally{busy=false;render();}
}
$('logout').addEventListener('click',async()=>{try{await api('logout',{});location.assign('/');}catch(error){text('notice',error.message);}});
async function addLink(link){
 if(busy||stale||!selected)return false;
 const guildId=selected;busy=true;text('notice',t('loading-track'));render();
 try{const result=await api('action',{guildId,action:'add',link});await refresh(true);if(selected===guildId)text('notice',result.message||t(active()?.connected?'added':'queued-waiting'));return true;}
 catch(error){if(selected===guildId)text('notice',error.message);return false;}
 finally{busy=false;render();}
}
$('add').addEventListener('submit',async event=>{event.preventDefault();const link=$('link').value;if(await addLink(link)&&$('link').value===link)$('link').value='';});
function renderSuggestions(room){
 if(!state||sessionExpired)return;
 const queued=new Set([room?.current,...(room?.tracks||[])].filter(Boolean).map(track=>track.url));
 const tracks=suggestionData.filter(track=>!queued.has(track.url));
 const key=language+suggestionSeed+suggestionStatus+busy+stale+state.online+room?.online+room?.linked+JSON.stringify(tracks);if(key===suggestionRenderKey)return;suggestionRenderKey=key;
 $('suggestions').setAttribute('aria-busy',String(suggestionStatus==='loading'));
 $('suggestions-retry').hidden=suggestionStatus!=='error';
 text('suggestions-status',t(suggestionStatus==='loading'?'suggestions-loading':suggestionStatus==='error'?'suggestions-error':!suggestionSeed?'suggestions-hint':tracks.length?'suggestions-based':'suggestions-empty'));
 renderTrackCards($('suggestion-tracks'),tracks,room);
}
function renderTrackCards(container,tracks,room){
 const allowed=controlState(state,room,{busy,stale}).add,key=JSON.stringify([language,room?.id,allowed,tracks]);
 if(container.dataset.renderKey===key)return;container.dataset.renderKey=key;
 container.replaceChildren();
 for(const track of tracks){
  const card=node('div','suggestion-card');card.append(art(track,'suggestion-art'));
  const meta=node('div','suggestion-meta');meta.title=track.title;meta.append(node('strong','track-title',track.title),node('span','track-artist',track.artist),node('span','suggestion-time',time(track.duration)));
  if(track.kind==='spotify'){const source=node('a','search-source','Spotify ↗');source.href=track.spotifyUrl;source.target='_blank';source.rel='noopener noreferrer';meta.append(source);}
  const add=node('button','suggestion-add','+');add.type='button';add.title=t(room?'add':'connect-to-queue');add.setAttribute('aria-label',t('add')+': '+track.title);add.disabled=!controlState(state,room,{busy,stale}).add;
  add.addEventListener('click',()=>addLink(track.url));card.append(meta,add);container.append(card);
 }
}
function updateSuggestions(room){
 const seed=room?.current||room?.tracks[0],key=seed?room.id+':'+(seed.spotifyUrl||seed.url||seed.title):'';
 if(key!==suggestionSeed){
  const request=++suggestionRequest;suggestionSeed=key;suggestionData=[];suggestionStatus=key?'loading':'idle';
  if(key)api('suggestions?guildId='+encodeURIComponent(room.id)).then(result=>{if(suggestionSeed!==key||request!==suggestionRequest)return;suggestionData=result.tracks;suggestionStatus='ready';renderSuggestions(active());}).catch(()=>{if(suggestionSeed!==key||request!==suggestionRequest)return;suggestionStatus='error';renderSuggestions(active());});
 }
 renderSuggestions(room);
}
function renderDiscovery(room){
 if(!state||sessionExpired)return;
 const queued=new Set([room?.current,...(room?.tracks||[])].filter(Boolean).flatMap(track=>[track.url,track.spotifyUrl].filter(Boolean)));
 const tracks=discoveryData.filter(track=>!queued.has(track.url)&&!queued.has(track.spotifyUrl));
 $('discovery').setAttribute('aria-busy',String(discoveryStatus==='loading'));
 text('discovery-status',t(discoveryStatus==='loading'?'discover-loading':discoveryStatus==='error'?'discover-error':tracks.length?'discover-results':'discover-empty'));
 $('discovery-retry').hidden=discoveryStatus!=='error'&&discoveryStatus!=='ready';
 $('discovery-retry').disabled=discoveryStatus==='loading';text('discovery-retry',t(discoveryStatus==='ready'?'discover-refresh':'retry'));
 renderTrackCards($('discovery-tracks'),tracks,room);
}
function discoveryMemory(key){
 if(!discoveryHistory.has(key)){let value;try{value=JSON.parse(localStorage.getItem(key));}catch{}
 discoveryHistory.set(key,{queries:Array.isArray(value?.queries)?value.queries.filter(q=>typeof q==='string').slice(-2):[],seen:Array.isArray(value?.seen)?value.seen.filter(url=>typeof url==='string').slice(-144):[]});}
 return discoveryHistory.get(key);
}
function updateDiscovery(room){
 if(currentPage!=='home')return;
 const genre=$('discovery-genre').value,key=(room?.id||'browse')+':'+genre;
 if(key!==discoveryKey){
  const request=++discoveryRequest;discoveryKey=key;discoveryData=[];discoveryStatus=key?'loading':'idle';
  if(key){
   const memoryKey='music-discovery:'+state.user.id+':'+genre,memory=discoveryMemory(memoryKey),queries=discoveryQueries(genre,memory.queries);
   (async()=>{
    const candidates=[];let completed=false;
    for(const query of queries){
     if(request!==discoveryRequest||key!==discoveryKey||sessionExpired)return;
     try{const result=await api('search?'+(room?'guildId='+encodeURIComponent(room.id)+'&':'')+'q='+encodeURIComponent(query));candidates.push(...result.tracks);completed=true;}catch{}
    }
    if(request!==discoveryRequest||key!==discoveryKey||sessionExpired)return;
    const current=active(),excluded=[current?.current,...(current?.tracks||[])].filter(Boolean).flatMap(track=>[track.url,track.spotifyUrl].filter(Boolean));
    discoveryData=discoverySelection(candidates,memory.seen,excluded);discoveryStatus=completed?'ready':'error';
    if(discoveryData.length){const shown=new Set(discoveryData.map(track=>track.url)),seen=[...memory.seen.filter(url=>!shown.has(url)),...shown].slice(-144);discoveryHistory.set(memoryKey,{queries,seen});try{localStorage.setItem(memoryKey,JSON.stringify({queries,seen}));}catch{}}
    renderDiscovery(current);
   })();
  }
 }
 renderDiscovery(room);
}
$('discovery-genre').addEventListener('change',()=>{discoveryKey='';updateDiscovery(active());});
$('discovery-retry').addEventListener('click',()=>{discoveryKey='';updateDiscovery(active());});
function renderSearch(){
 text('search-status',searchStatus?t(searchStatus)+(searchStatus==='search-results'?' · '+t(searchSource==='spotify'?'search-spotify':searchFallback==='not-configured'?'search-youtube-config':'search-youtube-fallback'):''): '');
 $('search-submit').disabled=searchStatus==='search-loading'||stale;
 $('search-results').setAttribute('aria-busy',String(searchStatus==='search-loading'));
 renderTrackCards($('search-results'),searchData,active());
}
$('music-search').addEventListener('submit',async event=>{
 event.preventDefault();if(stale||sessionExpired)return;
 const request=++searchRequest,guildId=selected;searchStatus='search-loading';searchData=[];renderSearch();
 try{const result=await api('search?'+(guildId?'guildId='+encodeURIComponent(guildId)+'&':'')+'q='+encodeURIComponent($('search-query').value));if(request!==searchRequest||selected!==guildId)return;searchData=result.tracks;searchSource=result.source;searchFallback=result.fallbackReason||'';searchStatus=searchData.length?'search-results':'search-empty';}
 catch(error){if(request!==searchRequest||selected!==guildId)return;searchStatus='';text('notice',error.message);}
 finally{if(request===searchRequest&&selected===guildId)renderSearch();}
});
$('suggestions-retry').addEventListener('click',()=>{suggestionSeed='';updateSuggestions(active());});
$('guild').addEventListener('change',()=>{selected=$('guild').value;remember('music-guild',selected);searchRequest++;searchData=[];searchStatus='';searchSource='';searchFallback='';text('notice','');render();});
$('toggle').addEventListener('click',()=>action(active()?.paused?'resume':'pause'));
for(const name of ['skip','stop','shuffle','leave'])$(name).addEventListener('click',()=>action(name));
$('teamspeak-link-start').addEventListener('click',async()=>{try{const result=await api('teamspeak/link',{});text('teamspeak-link-command',t('ts-link-instruction')+' '+result.command);}catch(error){text('notice',error.message);}});
function activePlaylist(){return playlistData.find(list=>list.id===playlistSelected);}
async function loadPlaylists(){const user=state.user.id;playlistBusy=true;renderPlaylists();try{const result=await api('playlists');if(state?.user?.id!==user)return;playlistData=result.playlists;}catch(error){text('notice',error.message);}finally{if(state?.user?.id===user){playlistBusy=false;renderPlaylists();}}}
function renderPlaylists(){
 if(!state||sessionExpired)return;
 if(playlistUser!==state.user.id){playlistUser=state.user.id;playlistData=[];playlistSelected='';loadPlaylists();}
 if(!playlistData.some(list=>list.id===playlistSelected))playlistSelected=playlistData[0]?.id||'';
 renderLibraryCards();
 const list=activePlaylist(),room=active(),key=language+playlistSelected+playlistBusy+JSON.stringify(playlistData);
 $('playlist-create').querySelector('button').disabled=playlistBusy;
 $('playlist-save-queue').disabled=playlistBusy||!(room?.current||room?.tracks.length);
 $('playlist-enqueue').disabled=playlistBusy||!list?.tracks.length||!controlState(state,room,{busy,stale}).add;
 $('playlist-save-current').disabled=playlistBusy||!list||!room?.current;
 for(const id of ['playlist-rename','playlist-delete'])$(id).disabled=playlistBusy||!list;
 $('playlist-add').querySelector('button').disabled=playlistBusy||!list;
 $('playlist-select').disabled=playlistBusy||!playlistData.length;
 if(key===playlistKey)return;playlistKey=key;
 $('playlist-select').replaceChildren();for(const item of playlistData){const option=node('option','',item.name+' · '+item.tracks.length);option.value=item.id;$('playlist-select').append(option);}$('playlist-select').value=playlistSelected;
 $('playlist-tracks').replaceChildren();
 for(const [index,track] of (list?.tracks||[]).entries()){
  const row=node('div','track playlist-track');row.append(node('span','track-number',String(index+1)));const main=node('div','track-main');main.append(art(track,'track-art'));const meta=node('div');meta.title=track.title;meta.append(node('strong','track-title',track.title),node('span','track-artist',track.artist));main.append(meta);row.append(main,node('span','track-time',time(track.duration)));const remove=node('button','remove','×');remove.type='button';remove.disabled=playlistBusy;remove.setAttribute('aria-label',t('remove')+': '+track.title);remove.addEventListener('click',()=>playlistOperation('remove',{trackId:track.id}));row.append(remove);$('playlist-tracks').append(row);
 }
 text('playlist-status',t(playlistBusy?'playlist-working':!list?'playlist-none':!list.tracks.length?'playlist-empty':'playlist-saved'));
}
async function playlistOperation(action,input={}){
 if(playlistBusy)return false;playlistBusy=true;renderPlaylists();
 try{const result=await api('playlists',{action,id:playlistSelected,...input});playlistData=result.playlists;if(action==='create'||action==='snapshot')playlistSelected=playlistData.at(-1)?.id||'';return true;}
 catch(error){text('notice',error.message);return false;}
 finally{playlistBusy=false;renderPlaylists();}
}
$('playlist-create').addEventListener('submit',async event=>{event.preventDefault();if(await playlistOperation('create',{name:$('playlist-name').value}))$('playlist-name').value='';});
$('playlist-save-queue').addEventListener('click',async()=>{if(!$('playlist-create').reportValidity())return;if(await playlistOperation('snapshot',{name:$('playlist-name').value,guildId:selected}))$('playlist-name').value='';});
$('playlist-select').addEventListener('change',()=>{playlistSelected=$('playlist-select').value;renderPlaylists();});
$('playlist-rename').addEventListener('click',()=>{const name=prompt(t('playlist-name'),activePlaylist()?.name||'');if(name!==null)playlistOperation('rename',{name});});
$('playlist-delete').addEventListener('click',()=>{if(confirm(t('playlist-delete-confirm')))playlistOperation('delete');});
$('playlist-add').addEventListener('submit',async event=>{event.preventDefault();const link=$('playlist-link').value;if(await playlistOperation('add',{link})&&$('playlist-link').value===link)$('playlist-link').value='';});
$('playlist-save-current').addEventListener('click',()=>{const track=active()?.current;if(track)playlistOperation('add',{link:track.appleMusicUrl||track.spotifyUrl||track.url});});
$('playlist-enqueue').addEventListener('click',async()=>{if(busy||stale||!playlistSelected)return;const guildId=selected;busy=true;render();try{const result=await api('action',{guildId,action:'playlist',playlistId:playlistSelected});await refresh(true);if(selected===guildId)text('notice',result.message||t(active()?.connected?'added':'queued-waiting'));}catch(error){if(selected===guildId)text('notice',error.message);}finally{busy=false;render();}});
function showPage(page){
 if(!['home','queue','library'].includes(page))return;
 const changed=page!==currentPage;currentPage=page;$('app').dataset.view=page;
 for(const button of document.querySelectorAll('.nav-button[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===page));
 for(const section of document.querySelectorAll('[data-pages]'))section.hidden=!section.dataset.pages.split(' ').includes(page);
 text('page-title',t(page==='home'?'home-title':page==='library'?'library':'queue'));
 text('page-description',t(page==='home'?'home-description':page==='library'?'playlist-help':'queue-subtitle'));
 if(changed)document.querySelector('main').scrollTo({top:0,behavior:'auto'});
 if(state){renderLibraryCards();updateDiscovery(active());}
}
for(const button of document.querySelectorAll('.nav-button[data-view]'))button.addEventListener('click',()=>showPage(button.dataset.view));
$('open-library').addEventListener('click',()=>{showPage('library');document.querySelector('.playlist-create-panel').open=true;$('playlist-name').focus();});
function renderLibraryCards(){
 const key=language+currentPage+playlistSelected+playlistBusy+JSON.stringify(playlistData);if(key===libraryCardsKey)return;libraryCardsKey=key;
 $('library-shortcuts').replaceChildren();$('playlist-cards').replaceChildren();
 for(const list of playlistData){
  const open=()=>{playlistSelected=list.id;showPage('library');renderPlaylists();};
  const shortcut=node('button','library-item');shortcut.type='button';shortcut.disabled=playlistBusy;shortcut.setAttribute('aria-pressed',String(list.id===playlistSelected&&currentPage==='library'));shortcut.append(art(list.tracks[0]||{},'library-art'));const meta=node('div','library-item-meta');meta.append(node('strong','',list.name),node('span','',list.tracks.length+' '+t('tracks')));shortcut.append(meta);shortcut.addEventListener('click',open);$('library-shortcuts').append(shortcut);
  const card=node('button','playlist-card');card.type='button';card.disabled=playlistBusy;card.setAttribute('aria-pressed',String(list.id===playlistSelected));card.append(art(list.tracks[0]||{},'playlist-art'),node('strong','track-title',list.name),node('span','track-artist',list.tracks.length+' '+t('tracks')));card.addEventListener('click',open);$('playlist-cards').append(card);
 }
}
function setLanguage(){
 document.documentElement.lang=language;$('language').value=language;
 $('language').title=language==='de'?'Switch to English':'Zu Deutsch wechseln';$('language').setAttribute('aria-label',$('language').title);
 for(const el of document.querySelectorAll('[data-i18n]'))el.textContent=t(el.dataset.i18n);
 for(const attr of ['title','aria-label','placeholder'])for(const el of document.querySelectorAll('[data-i18n-'+attr+']'))el.setAttribute(attr,t(el.getAttribute('data-i18n-'+attr)));
 if(state)render();showPage(currentPage);
}
$('language').addEventListener('click',()=>{language=language==='de'?'en':'de';remember('music-language',language);setLanguage();});
setLanguage();
const authError=new URLSearchParams(location.search).get('auth');
if(['expired','denied','failed','unavailable'].includes(authError)){text('login-error',t('auth-'+authError));history.replaceState(null,'','/');}
refresh();setInterval(()=>{if(!document.hidden&&!$('app').hidden)refresh();},2000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});

fetch('/api/auth/providers').then(response=>{if(!response.ok)throw Error();return response.json();}).then(providers=>{
 for(const el of document.querySelectorAll('[data-auth-provider]')){const provider=el.dataset.authProvider;if(providers[provider]){el.href='/auth/'+provider;el.removeAttribute('aria-disabled');}}
 $('provider-note').hidden=providers.github&&providers.google;
}).catch(()=>{});
