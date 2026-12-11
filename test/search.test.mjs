import test from 'node:test';
import assert from 'node:assert/strict';
import {searchQuery,audioOutputArgs} from '../src/media.mjs';
import {selectSuggestions} from '../src/suggestions.mjs';
test('music search accepts titles and artists and bounds untrusted queries',()=>{
 assert.equal(searchQuery('  Daft   Punk  '),'Daft Punk');assert.equal(searchQuery('Around the World'),'Around the World');
 for(const value of [null,{},'a','x'.repeat(151),'artist\nname'])assert.throws(()=>searchQuery(value));
});
test('search results are playable canonical tracks with bounded count and trusted artwork',()=>{
 const entries=Array.from({length:30},(_,i)=>({id:'track'+String(i).padStart(6,'0'),title:'Song '+i,uploader:'Artist',duration:180}));
 const tracks=selectSuggestions(null,[],entries);assert.equal(tracks.length,24);assert.equal(tracks[0].artist,'Artist');assert.equal(tracks[0].url,'https://www.youtube.com/watch?v=track000000');
 assert.equal(selectSuggestions(null,[],[{id:'bad',title:'Bad',duration:200}]).length,0);
});

test('audio encodes stereo music as Opus at the channel bitrate without a second lossy encoding',()=>{
 const args=audioOutputArgs(256000);assert.equal(args[args.indexOf('-b:a')+1],'256000');assert.equal(args[args.indexOf('-ac')+1],'2');assert.equal(args[args.indexOf('-c:a')+1],'libopus');assert.equal(args[args.indexOf('-ar')+1],'48000');
 assert.equal(audioOutputArgs(999999)[audioOutputArgs(999999).indexOf('-b:a')+1],'384000');assert.equal(audioOutputArgs(NaN)[audioOutputArgs(NaN).indexOf('-b:a')+1],'128000');
});

test('TeamSpeak queue exposes its original requester name',async()=>{
 const {teamspeakRoom}=await import('../src/teamspeak.mjs');const original=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,json:async()=>({online:true,linked:true,audio:{upcoming:[{url:'https://example.com/song.mp3',title:'Song',requesterName:'TS Music Fan'}]}})});
 try{const room=await teamspeakRoom({user:{id:'123456789012345679'}});assert.equal(room.tracks[0].requestedBy,'TS Music Fan');}finally{globalThis.fetch=original;}
});
