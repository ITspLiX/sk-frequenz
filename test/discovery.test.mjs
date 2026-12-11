import test from 'node:test';
import assert from 'node:assert/strict';
import {shuffled,discoveryQueries,discoverySelection} from '../public/discovery.js';
test('random discovery chooses different search directions and keeps Lo-Fi focused on tracks',()=>{
 for(const genre of ['mix','pop','rock','electronic','lofi']){const first=discoveryQueries(genre),next=discoveryQueries(genre,first);assert.equal(first.length,2);assert.equal(next.length,2);assert.notEqual(first[0],first[1]);assert.ok(next.every(query=>!first.includes(query)));if(genre==='lofi')assert.ok(next.every(query=>query.includes('-mix -radio -playlist -compilation')));}
 assert.deepEqual(discoveryQueries('unknown'),[]);const source=[1,2,3,4];assert.deepEqual(shuffled(source).sort(),source);assert.deepEqual(source,[1,2,3,4]);
});
test('selection prefers unseen songs, deduplicates results and excludes current and queued tracks',()=>{
 const tracks=Array.from({length:48},(_,i)=>({url:'song'+i}));const seen=tracks.slice(0,24).map(track=>track.url);
 const selection=discoverySelection([...tracks,...tracks],seen,['song24']);assert.equal(selection.length,24);assert.equal(new Set(selection.map(track=>track.url)).size,24);assert.equal(selection.filter(track=>!seen.includes(track.url)).length,23);assert.ok(selection.every(track=>track.url!=='song24'));
 assert.equal(discoverySelection([{url:'youtube',spotifyUrl:'spotify'}],[],['spotify']).length,0);assert.deepEqual(discoverySelection([]),[]);
});
