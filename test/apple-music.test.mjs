import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLink} from '../src/media.mjs';
import {appleMusicMetadata,readAppleMusic} from '../src/apple-music.mjs';
import {spotifyMatch} from '../src/spotify.mjs';
import {Playlists} from '../src/playlists.mjs';
const url='https://music.apple.com/de/song/1558533900';
const item={kind:'song',trackId:1558533900,trackName:'Never Gonna Give You Up',artistName:'Rick Astley',trackTimeMillis:213000,artworkUrl100:'https://is1-ssl.mzstatic.com/image/thumb/Music/cover/100x100bb.jpg'};
test('Apple song and album track links preserve song identity and reject unsupported or unsafe links',()=>{
 for(const link of [url,url+'?l=en', 'https://music.apple.com/de/song/title/1558533900','https://music.apple.com/de/album/album/123?i=1558533900'])assert.deepEqual(parseLink(link),{kind:'applemusic',url});
 for(const link of ['https://music.apple.com/de/album/name/123','https://music.apple.com/de/playlist/list/pl.123','https://music.apple.com.evil.example/de/song/1558533900','https://music.apple.com/de/album/123?i=../../private','https://user@music.apple.com/de/song/1558533900','http://music.apple.com/de/song/1558533900'])assert.throws(()=>parseLink(link));
});
test('Apple metadata verifies song identity, duration and artwork host and reuses recording matching',()=>{
 const track=appleMusicMetadata({results:[item]},url);assert.equal(track.duration,213);assert.equal(track.appleMusicUrl,url);assert.match(track.thumbnail,/600x600bb.jpg$/);
 for(const change of [{trackId:123},{kind:'album'},{trackTimeMillis:null},{trackTimeMillis:7200001},{trackName:''}])assert.throws(()=>appleMusicMetadata({results:[{...item,...change}]},url));
 assert.equal(appleMusicMetadata({results:[{...item,artworkUrl100:'https://evil.example/cover'}]},url).thumbnail,null);
 const candidate={id:'dQw4w9WgXcQ',title:'Rick Astley Never Gonna Give You Up',duration:213};assert.equal(spotifyMatch(track,[candidate],'Apple Music'),candidate);assert.throws(()=>spotifyMatch(track,[],'Apple Music'),/Apple Music/);
 const saved=Playlists.prototype.track({...candidate,kind:'youtube',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',artist:'Rick Astley',appleMusicUrl:url});assert.equal(saved.appleMusicUrl,url);
});
test('Apple lookup uses a fixed endpoint with track id and country and refuses redirects or oversized responses',async()=>{
 const original=globalThis.fetch;let called;
 globalThis.fetch=async(target,options)=>{called={target:String(target),options};return Response.json({results:[item]});};
 try{assert.equal((await readAppleMusic({url})).title,item.trackName);assert.equal(new URL(called.target).hostname,'itunes.apple.com');assert.equal(new URL(called.target).searchParams.get('id'),'1558533900');assert.equal(new URL(called.target).searchParams.get('country'),'de');assert.equal(called.options.redirect,'error');
 globalThis.fetch=async()=>new Response('x'.repeat(1024*1024+1));await assert.rejects(readAppleMusic({url}),/too large/);
 globalThis.fetch=async()=>Response.json({results:[]});await assert.rejects(readAppleMusic({url}),/unavailable/);
 }finally{globalThis.fetch=original;}
});
