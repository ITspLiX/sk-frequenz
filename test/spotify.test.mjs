import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {spotifyUrl,spotifyMetadata,spotifyMatch,readSpotify} from '../src/spotify.mjs';
import {parseLink} from '../src/media.mjs';
const id='4PTG3Z6ehGkBFwjybzWkR8',url='https://open.spotify.com/track/'+id;
const entity={id,type:'track',title:'Never Gonna Give You Up',artists:[{name:'Rick Astley'}],duration:213573,visualIdentity:{image:[{url:'https://example.com/cover.jpg',maxWidth:300}]}};
const html=value=>'<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{state:{data:{entity:value}}}}})+'</script>';
test('Spotify links normalize locales and strip sharing parameters',()=>{
 for(const prefix of ['', 'intl-de/','intl-en/','embed/'])assert.deepEqual(parseLink('https://open.spotify.com/'+prefix+'track/'+id+'?si=abc'),{kind:'spotify',url});
 assert.equal(parseLink('https://spotify.link/Share123').kind,'spotify');
 for(const raw of ['https://open.spotify.com/playlist/'+id,'https://open.spotify.com/album/'+id,'https://open.spotify.com/track/short','https://open.spotify.com.evil.example/track/'+id])assert.throws(()=>parseLink(raw));
 assert.throws(()=>spotifyUrl(new URL('https://evil.example/track/'+id)));
});
test('public metadata validates the requested track and extracts artists, cover and seconds',()=>{
 const track=spotifyMetadata(html(entity),url);assert.equal(track.title,entity.title);assert.equal(track.primaryArtist,'Rick Astley');assert.equal(track.duration,213.573);assert.equal(track.thumbnail,'https://example.com/cover.jpg');
 for(const value of [{...entity,id:'other'},{...entity,type:'playlist'},{...entity,artists:[]},{...entity,duration:null},{...entity,duration:9000000}])assert.throws(()=>spotifyMetadata(html(value),url));
 assert.throws(()=>spotifyMetadata('<h1>Unavailable</h1>',url));
});
test('matching rejects wrong artist, duration and alternate recordings',()=>{
 const track=spotifyMetadata(html(entity),url);
 const candidate={id:'dQw4w9WgXcQ',title:'Rick Astley - Never Gonna Give You Up (Official Video)',uploader:'Rick Astley',duration:213};
 const wrongArtist={...candidate,title:'Never Gonna Give You Up',uploader:'Other artist'};
 const wrongVersion={...candidate,title:candidate.title+' (Karaoke)'};
 const wrongDuration={...candidate,duration:320};
 const live={...candidate,is_live:true};
 const foreignId={...candidate,id:'../../private'};
 assert.equal(spotifyMatch(track,[wrongArtist,wrongVersion,wrongDuration,live,foreignId,candidate]),candidate);
 assert.throws(()=>spotifyMatch(track,[wrongArtist,wrongVersion,wrongDuration,live,foreignId]));
 const remix={...track,title:track.title+' Remix'};assert.throws(()=>spotifyMatch(remix,[candidate]));
});
test('Spotify short links allow only Spotify redirects and preserve the track identity',async()=>{
 let calls=[];
 const fetch=mock.method(globalThis,'fetch',async target=>{
  calls.push(String(target));
  return String(target).includes('spotify.link')?new Response('',{status:302,headers:{Location:url}}):new Response(html(entity));
 });
 try{
  const metadata=await readSpotify({url:'https://spotify.link/Share123'});assert.equal(metadata.spotifyUrl,url);assert.equal(calls.length,2);
  calls=[];fetch.mock.mockImplementation(async target=>{calls.push(String(target));return new Response('',{status:302,headers:{Location:'https://127.0.0.1/private'}});});
  await assert.rejects(readSpotify({url:'https://spotify.link/Share123'}),/Spotify/);assert.equal(calls.length,1);
 }finally{fetch.mock.restore();}
});
