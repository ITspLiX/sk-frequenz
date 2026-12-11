import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLink,publicIPv4,resolveTrack} from '../src/media.mjs';
test('canonical single-video URLs discard playlist and tracking data',()=>{
 for(const link of ['https://youtu.be/dQw4w9WgXcQ?t=10','https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc','https://www.youtube.com/shorts/dQw4w9WgXcQ'])assert.deepEqual(parseLink(link),{kind:'youtube',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ'});
 assert.equal(parseLink('https://soundcloud.com/artist/track').kind,'soundcloud');assert.equal(parseLink('https://example.com/song.mp3').kind,'audio');
});
test('invalid schemes, credentials, command injection, unsupported URLs and malformed Spotify links are rejected',()=>{
 for(const link of ['file:///etc/passwd','http://example.com/song.mp3','https://user:pass@example.com/song.mp3','https://example.com:8443/song.mp3','https://example.com/anything','https://youtube.com/playlist?list=abc','https://youtu.be/invalid;touch','https://open.spotify.com/track/abc'])assert.throws(()=>parseLink(link),link);
});
test('direct audio cannot resolve loopback, LAN, metadata, overlay or reserved addresses',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','172.16.0.1','192.168.1.1','169.254.169.254','100.100.100.100','0.0.0.0','224.0.0.1','198.18.0.1','203.0.113.1','::1']){assert.equal(publicIPv4(ip),false,ip);await assert.rejects(resolveTrack('https://'+(ip==='::1'?'[::1]':ip)+'/song.mp3','test'));}
 assert.equal(publicIPv4('8.8.8.8'),true);assert.equal(publicIPv4('1.1.1.1'),true);
});
