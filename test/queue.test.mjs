import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Queue} from '../src/queue.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'music-queue-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return {dir,q:new Queue(dir,'test')};}
function adapter(q){const calls=[];q.connect=(track,done)=>{const entry={track,done,stops:0,paused:false};calls.push(entry);return {stop(){entry.stops++;},pause(){entry.paused=true;},resume(){entry.paused=false;},position(){return 12;},status(){return 'playing';}};};return calls;}
test('FIFO, pause, skip and late callbacks do not discard the next track',async t=>{
 const {q}=fixture(t),calls=adapter(q);q.add({title:'one'});q.add({title:'two'});q.add({title:'three'});
 assert.equal(q.current.title,'one');q.pause(true);assert.equal(calls[0].paused,true);assert.equal(q.snapshot().elapsed,12);q.pause(false);
 q.skip();await tick();assert.equal(q.current.title,'two');assert.equal(calls[0].stops,1);
 calls[0].done(Error('late failure'));await tick();assert.equal(q.current.title,'two');calls[1].done();await tick();assert.equal(q.current.title,'three');
});
test('restart preserves current first; detach preserves queue without autoplay',async t=>{
 const {dir,q}=fixture(t);adapter(q);q.add({title:'one'});q.add({title:'two'});
 const restored=new Queue(dir,'test');assert.deepEqual(restored.pending.map(x=>x.title),['one','two']);assert.equal(restored.current,null);
 q.detach();await tick();assert.equal(q.current,null);assert.deepEqual(q.pending.map(x=>x.title),['one','two']);assert.equal(q.connect,null);
});
test('stop cancels next playback, remove checks identity and shuffle keeps every item',async t=>{
 const {q}=fixture(t);const first=q.add({title:'one'});q.add({title:'two'});q.remove(first.id);assert.equal(q.pending.length,1);assert.throws(()=>q.remove(first.id));
 for(let i=0;i<20;i++)q.add({title:String(i)});const ids=q.pending.map(x=>x.id).sort();q.shuffle();assert.deepEqual(q.pending.map(x=>x.id).sort(),ids);
 adapter(q);q.start();q.stop();await tick();assert.equal(q.current,null);assert.equal(q.pending.length,0);
});
test('audio failure advances; queue capacity rejects the extra item',async t=>{
 const {q}=fixture(t);const calls=adapter(q);q.add({title:'bad'});q.add({title:'good'});calls[0].done(Error('source failed'));await tick();assert.equal(q.current.title,'good');
 q.stop();q.connect=null;for(let i=0;i<100;i++)q.add({title:String(i)});assert.throws(()=>q.add({title:'overflow'}));assert.equal(q.pending.length,100);
});
test('tracks can be queued before voice connects and start after joining',async t=>{
 const {q}=fixture(t);q.add({title:'queued offline'});q.add({title:'next'});
 assert.equal(q.current,null);assert.equal(q.snapshot().tracks.length,2);
 const calls=adapter(q);q.start();assert.equal(q.current.title,'queued offline');assert.equal(calls.length,1);
 q.detach();await tick();assert.deepEqual(q.pending.map(track=>track.title),['queued offline','next']);
});
test('playlist batch enqueue preserves order and rejects overflow without partial additions',t=>{
 const {q}=fixture(t);const added=q.addMany([{title:'one'},{title:'two'}]);assert.deepEqual(q.pending.map(track=>track.title),['one','two']);assert.notEqual(added[0].id,added[1].id);
 assert.throws(()=>q.addMany(Array.from({length:99},()=>({title:'overflow'}))));assert.equal(q.pending.length,2);
});

test('moving tracks uses identity, persists order and leaves the playing track unchanged',t=>{
 const {q,dir}=fixture(t);const tracks=q.addMany([{title:'one'},{title:'two'},{title:'three'}]);
 q.move(tracks[2].id,-1);assert.deepEqual(q.pending.map(t=>t.title),['one','three','two']);
 q.move(tracks[0].id,-1);assert.deepEqual(q.pending.map(t=>t.title),['one','three','two']);
 assert.throws(()=>q.move(tracks[0].id,2));assert.throws(()=>q.move('stale-id',1));
 assert.deepEqual(new Queue(dir,'test').pending.map(t=>t.title),['one','three','two']);
 adapter(q);q.start();const playing=q.current.id;q.move(tracks[2].id,1);assert.equal(q.current.id,playing);assert.deepEqual(q.pending.map(t=>t.title),['two','three']);
});

test('synchronous audio completion releases its handle without reviving finished playback',async t=>{
 const {q}=fixture(t);let stops=0;
 q.connect=(_track,done)=>{done(Error('startup failed'));return {stop(){stops++;}};};
 q.add({title:'bad'});assert.equal(q.current,null);assert.equal(q.playback,null);assert.equal(stops,1);
 await tick();assert.equal(q.playback,null);assert.equal(q.lastError,'startup failed');
});
