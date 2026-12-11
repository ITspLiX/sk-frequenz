import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestionQuery,selectSuggestions} from '../src/suggestions.mjs';
const seed={title:'Never Gonna Give You Up',artist:'Rick Astley',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ'};
const entry=(id,title,extra={})=>({id,title,duration:210,uploader:'Rick Astley - Topic',...extra});
test('suggestions use the artist with a title fallback',()=>{
 assert.equal(suggestionQuery(null),null);
 assert.equal(suggestionQuery({...seed,artist:'Rick Astley - Topic'}),'Rick Astley music official audio');
 assert.equal(suggestionQuery({...seed,artist:'RickAstleyVEVO'}),'RickAstley music official audio');
 assert.equal(suggestionQuery({...seed,artist:'Audio file'}),'Never Gonna Give You Up music official audio');
});
test('suggestions exclude the playing song, queued tracks and duplicate recordings',()=>{
 const queued=[{title:'Together Forever',artist:'Rick Astley',url:'https://www.youtube.com/watch?v=ABCDEFGHIJK'}];
 const result=selectSuggestions(seed,queued,[entry('dQw4w9WgXcQ','Different name'),entry('BCDEFGHIJKL','Rick Astley - Never Gonna Give You Up (Official Video)'),entry('ABCDEFGHIJK','Unrelated name'),entry('CDEFGHIJKLM','Rick Astley - Together Forever (Audio)'),entry('DEFGHIJKLMN','Rick Astley - Whenever You Need Somebody (Official Video)'),entry('EFGHIJKLMNO','Whenever You Need Somebody (Lyrics)')]);
 assert.equal(result.length,1);assert.equal(result[0].url,'https://www.youtube.com/watch?v=DEFGHIJKLMN');assert.equal(queued.length,1);
});
test('invalid IDs, missing metadata, live streams and very long videos are not suggested',()=>{
 const bad=[null,entry('../../local','unsafe'),entry('ABCDEFGHIJK','live',{is_live:true}),entry('BCDEFGHIJKL','upcoming',{live_status:'is_upcoming'}),entry('CDEFGHIJKLM','long',{duration:7200}),entry('DEFGHIJKLMN','missing',{duration:null}),entry('EFGHIJKLMNO',null),entry('FGHIJKLMNOP','short',{duration:10})];
 assert.deepEqual(selectSuggestions(seed,[],bad),[]);assert.deepEqual(selectSuggestions(seed,[],null),[]);
});
test('results are bounded and use canonical playable links and trusted thumbnail URLs',()=>{
 const result=selectSuggestions(seed,[],Array.from({length:30},(_,i)=>entry('track'+String(i).padStart(6,'0'),'Song '+i,{thumbnail:'https://untrusted.example/image'})));
 assert.equal(result.length,24);assert.ok(result.every(track=>track.kind==='youtube'&&track.url.startsWith('https://www.youtube.com/watch?v=')&&track.thumbnail.startsWith('https://i.ytimg.com/vi/')&&track.thumbnail.endsWith('/hq720.jpg')));
});
