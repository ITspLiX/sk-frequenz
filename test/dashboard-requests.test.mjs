import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('Home discovery rotates query pools without input and ignores superseded responses',async()=>{
 const calls=[],genre={value:'mix'},storage=new Map(),context={state:{user:{id:'user'}},sessionExpired:false,discoveryHistory:new Map(),localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},currentPage:'home',discoveryKey:'',discoveryData:[],discoveryStatus:'idle',discoveryRequest:0,$:()=>genre,active:()=>({id:'room',tracks:[]}),renderDiscovery(){},discoveryQueries:(genre)=>[genre+' first',genre+' second'],discoverySelection:tracks=>tracks,api:path=>{const job=deferred();calls.push({path,...job});return job.promise;}};
 runInNewContext(source.slice(source.indexOf('function discoveryMemory('),source.indexOf("$('discovery-genre').addEventListener")),context);
 context.updateDiscovery({id:'room',current:null,tracks:[]});assert.equal(calls.length,1);
 context.updateDiscovery({id:'room'});assert.equal(calls.length,1);
 calls[0].resolve({tracks:[{url:'one',title:'One'}]});await tick();assert.equal(calls.length,2);
 calls[1].resolve({tracks:[{url:'two',title:'Two'}]});await tick();assert.equal(context.discoveryData.length,2);assert.equal(context.discoveryStatus,'ready');assert.ok(storage.has('music-discovery:user:mix'));
 genre.value='rock';context.updateDiscovery({id:'room'});genre.value='lofi';context.updateDiscovery({id:'room'});assert.equal(calls.length,4);
 calls[2].resolve({tracks:[{url:'stale'}]});await tick();assert.equal(calls.length,4);
 calls[3].resolve({tracks:[{url:'lofi-one'}]});await tick();calls[4].resolve({tracks:[{url:'lofi-two'}]});await tick();assert.equal(context.discoveryData[0].url,'lofi-one');
 context.currentPage='library';genre.value='pop';context.updateDiscovery({id:'room'});assert.equal(calls.length,5);
 context.currentPage='home';context.updateDiscovery({id:'room'});calls[5].reject(Error('provider down'));await tick();calls[6].resolve({tracks:[{url:'fallback'}]});await tick();assert.equal(context.discoveryStatus,'ready');assert.equal(context.discoveryData[0].url,'fallback');
 context.discoveryKey='';context.updateDiscovery({id:'room'});calls[7].reject(Error('down'));await tick();calls[8].reject(Error('down'));await tick();assert.equal(context.discoveryStatus,'error');
 context.updateDiscovery(null);assert.ok(!calls[9].path.includes('guildId='));calls[9].resolve({tracks:[{url:'browse-one'}]});await tick();calls[10].resolve({tracks:[]});await tick();assert.equal(context.discoveryData[0].url,'browse-one');
});

test('polling shares one request, retains last state on failure and cannot revive an expired session',async()=>{
 let request=deferred(),calls=0,renders=0;
 const context={refreshPromise:null,sessionExpired:false,state:null,stale:false,api:()=>{calls++;return request.promise;},render:()=>renders++,text(){},t:x=>x};
 runInNewContext(source.slice(source.indexOf('async function refresh('),source.indexOf("$('sync-retry').addEventListener")),context);
 const first=context.refresh(),second=context.refresh();assert.equal(calls,1);request.resolve({rooms:[]});await Promise.all([first,second]);assert.equal(renders,1);assert.equal(context.stale,false);
 request=deferred();const failing=context.refresh();request.reject(Error('offline'));await failing;assert.equal(context.stale,true);assert.ok(context.state);
 request=deferred();const expired=context.refresh();context.sessionExpired=true;context.state=null;request.resolve({rooms:['stale']});await expired;assert.equal(context.state,null);
});

test('rapid playback clicks send only one command and a room switch does not receive the old response notice',async()=>{
 const job=deferred(),calls=[],notices=[];
 const context={selected:'room-a',busy:false,stale:false,render(){},api:(path,body)=>{calls.push(body);return job.promise;},refresh:async()=>{},text:(_id,message)=>notices.push(message),confirm:()=>true,t:x=>x};
 runInNewContext(source.slice(source.indexOf('async function action('),source.indexOf("$('logout').addEventListener")),context);
 const first=context.action('skip'),second=context.action('skip');assert.equal(calls.length,1);assert.equal(context.busy,true);
 context.selected='room-b';job.resolve({message:'Old room response'});await Promise.all([first,second]);assert.equal(context.busy,false);assert.deepEqual(notices,[]);assert.equal(calls[0].guildId,'room-a');
 context.confirm=()=>false;await context.action('stop');assert.equal(calls.length,1);
});

test('high resolution YouTube artwork falls back on missing images and placeholder responses',()=>{
 const context={node:()=>({})};
 runInNewContext(source.slice(source.indexOf('function art('),source.indexOf('function render(')),context);
 const thumbnail='https://i.ytimg.com/vi/abcdefghijk/hq720.jpg';
 const missing=context.art({thumbnail},'cover');missing.onerror();assert.equal(missing.src,thumbnail.replace('hq720','hqdefault'));assert.equal(missing.onerror,null);
 const placeholder=context.art({thumbnail},'cover');placeholder.naturalWidth=120;placeholder.onload();assert.equal(placeholder.src,thumbnail.replace('hq720','hqdefault'));
 const large=context.art({thumbnail},'cover');large.naturalWidth=1280;large.onload();assert.equal(large.src,thumbnail);
});

test('blocked browser storage cannot prevent startup or preference changes',()=>{
 const context={localStorage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}};
 runInNewContext(source.slice(source.indexOf('function stored('),source.indexOf('let language=')),context);
 assert.equal(context.stored('music-language','en'),'en');assert.doesNotThrow(()=>context.remember('music-language','de'));
});
test('unchanged song cards preserve their DOM and focus while state polling continues',()=>{
 const node=(tag,className,value)=>({tag,className,value,children:[],append(...items){this.children.push(...items);},setAttribute(){},addEventListener(){}});
 const context={node,art:()=>node('img'),time:()=>'',t:x=>x,state:{},busy:false,stale:false,language:'en',controlState:(_state,_room,{busy})=>({add:!busy}),addLink(){}};
 runInNewContext(source.slice(source.indexOf('function renderTrackCards('),source.indexOf('function updateSuggestions(')),context);
 const container={dataset:{},children:[],rebuilds:0,replaceChildren(){this.rebuilds++;this.children=[];},append(item){this.children.push(item);}},tracks=[{url:'track',title:'Song',artist:'Artist'}],room={id:'room'};
 context.renderTrackCards(container,tracks,room);const first=container.children[0];context.renderTrackCards(container,tracks,room);assert.equal(container.rebuilds,1);assert.equal(container.children[0],first);
 context.busy=true;context.renderTrackCards(container,tracks,room);assert.equal(container.rebuilds,2);assert.equal(container.children[0].children.at(-1).disabled,true);
});
test('suggestion responses cannot overwrite a newer retry with the same seed',async()=>{
 const jobs=[],room={id:'room',current:{url:'song'}};const context={suggestionSeed:'',suggestionData:[],suggestionStatus:'idle',suggestionRequest:0,api:()=>{const job=deferred();jobs.push(job);return job.promise;},active:()=>room,renderSuggestions(){}};
 runInNewContext(source.slice(source.indexOf('function updateSuggestions('),source.indexOf('function renderDiscovery(')),context);
 context.updateSuggestions(room);context.suggestionSeed='';context.updateSuggestions(room);jobs[1].resolve({tracks:[{title:'New result'}]});await tick();jobs[0].resolve({tracks:[{title:'Stale result'}]});await tick();assert.equal(context.suggestionData[0].title,'New result');
});
