import test from 'node:test';
import assert from 'node:assert/strict';
import {SpotifySearch,spotifySearchTracks} from '../src/spotify-search.mjs';
const item={id:'4PTG3Z6ehGkBFwjybzWkR8',name:'Never Gonna Give You Up',artists:[{name:'Rick Astley'}],duration_ms:213573,album:{images:[{url:'https://i.scdn.co/image/cover'}]}};
test('Spotify results preserve catalog order, artist names and canonical links and reject malformed entries',()=>{
 const tracks=spotifySearchTracks([null,{...item,id:'bad'},item,item,{...item,id:'0VjIjW4GlUZAMYd2vXMi3b',is_playable:false}]);
 assert.equal(tracks.length,1);assert.equal(tracks[0].kind,'spotify');assert.equal(tracks[0].artist,'Rick Astley');assert.equal(tracks[0].duration,213.573);assert.equal(tracks[0].url,'https://open.spotify.com/track/'+item.id);
 assert.equal(spotifySearchTracks([{...item,album:{images:[{url:'https://evil.example/cover'}]}}])[0].thumbnail,null);
});
test('Spotify app authentication stays server-side, concurrent requests share token and result cache',async()=>{
 const original=globalThis.fetch,calls=[];const search=new SpotifySearch('app-id','private-secret');
 globalThis.fetch=async(url,options)=>{calls.push({url:String(url),options});return String(url).includes('/api/token')?Response.json({access_token:'private-token',expires_in:3600}):Response.json({tracks:{items:[item]}});};
 try{
  const [a,b]=await Promise.all([search.search('Rick Astley'),search.search('Rick Astley')]);assert.deepEqual(a,b);assert.equal(calls.length,2);
  assert.equal(new URL(calls[1].url).searchParams.get('type'),'track');assert.equal(new URL(calls[1].url).searchParams.get('market'),'DE');assert.equal(calls[1].options.headers.Authorization,'Bearer private-token');
  assert.ok(!JSON.stringify(a).includes('private'));await search.search('another artist');assert.equal(calls.length,3);
 }finally{globalThis.fetch=original;}
});
test('Spotify refreshes expired authorization once and respects rate limits',async()=>{
 const original=globalThis.fetch;let tokens=0,searches=0;const search=new SpotifySearch('id','secret');
 globalThis.fetch=async url=>{
  if(String(url).includes('/api/token')){tokens++;return Response.json({access_token:'token'+tokens,expires_in:3600});}
  searches++;return searches===1?new Response('',{status:401}):Response.json({tracks:{items:[item]}});
 };
 try{
  assert.equal((await search.search('artist')).length,1);assert.equal(tokens,2);assert.equal(searches,2);
  globalThis.fetch=async()=>new Response('',{status:429,headers:{'retry-after':'120'}});
  await assert.rejects(search.search('another artist'));assert.ok(search.retryAt>Date.now()+100000);await assert.rejects(search.search('third artist'),/busy/);
  await assert.rejects(new SpotifySearch('','').search('artist'),/configured/);
 }finally{globalThis.fetch=original;}
});

 test('Spotify uses the largest trusted cover and returns up to 24 unique tracks',()=>{
 const images=[{url:'https://i.scdn.co/image/small',width:64},{url:'https://i.scdn.co/image/large',width:640},{url:'https://i.scdn.co/image/medium',width:300}];
 const tracks=spotifySearchTracks(Array.from({length:30},(_,i)=>({...item,id:String(i).padStart(22,'0'),album:{images}})));
 assert.equal(tracks.length,24);assert.equal(tracks[0].thumbnail,'https://i.scdn.co/image/large');assert.equal(images[0].width,64);
 });
