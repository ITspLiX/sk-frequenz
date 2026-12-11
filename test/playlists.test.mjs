import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Playlists} from '../src/playlists.mjs';
const alice='123456789012345678',bob='123456789012345679';
const track={kind:'youtube',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',title:'Never Gonna Give You Up',artist:'Rick Astley',duration:213,thumbnail:null};
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'music-playlists-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return {dir,store:new Playlists(dir)};}
test('personal playlists persist and other users cannot read or change them',t=>{
 const {dir,store}=fixture(t),list=store.create(alice,'Evening',[track]);assert.equal(new Playlists(dir).get(alice,list.id).tracks[0].title,track.title);assert.deepEqual(store.list(bob),[]);assert.throws(()=>store.get(bob,list.id));assert.throws(()=>store.change(bob,list.id,'delete'));assert.throws(()=>store.list('../../secret'));
 store.change(alice,list.id,'rename','Night drive');assert.equal(store.get(alice,list.id).name,'Night drive');
 store.change(alice,list.id,'add',track);const saved=store.get(alice,list.id);assert.notEqual(saved.tracks[0].id,saved.tracks[1].id);store.change(alice,list.id,'remove',saved.tracks[0].id);assert.equal(store.get(alice,list.id).tracks.length,1);store.change(alice,list.id,'delete');assert.deepEqual(store.list(alice),[]);
});
test('invalid playlist names and tracks do not overwrite existing data',t=>{
 const {store}=fixture(t),list=store.create(alice,'Keep me',[track]);const before=readFileSync(store.file(alice),'utf8');
 for(const name of ['', ' '.repeat(5),'x'.repeat(81)])assert.throws(()=>store.change(alice,list.id,'rename',name));
 assert.throws(()=>store.create(alice,'Broken',[track,{url:'file:///etc/passwd',title:'bad'}]));assert.equal(readFileSync(store.file(alice),'utf8'),before);
 assert.throws(()=>store.create(alice,'Too long',Array.from({length:101},()=>track)));
});
