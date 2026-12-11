export function appleMusicUrl(url){
 const path=url.pathname.match(/^\/([a-z]{2})\/(song|album)\/(?:[^/]+\/)?(\d{1,16})\/?$/i);
 const id=path&&(path[2]==='song'?path[3]:url.searchParams.get('i'));
 if(url.hostname!=='music.apple.com'||url.protocol!=='https:'||url.port||url.username||url.password||!path||!/^\d{1,16}$/.test(id||''))throw Error('Please use an Apple Music song link; albums and playlists are not supported.');
 return 'https://music.apple.com/'+path[1].toLowerCase()+'/song/'+id;
}
export function appleMusicMetadata(data,canonical){
 const id=canonical.split('/').pop(),track=data?.results?.find(item=>item?.kind==='song'&&String(item.trackId)===id);
 if(!track||typeof track.trackName!=='string'||!track.trackName.trim()||typeof track.artistName!=='string'||!track.artistName.trim()||!Number.isFinite(track.trackTimeMillis)||track.trackTimeMillis<=0||track.trackTimeMillis>7200000)throw Error('Apple Music song details are unavailable. Please try another song link.');
 let thumbnail=null;
 try{const image=new URL(track.artworkUrl100);if(image.protocol==='https:'&&image.hostname.endsWith('.mzstatic.com'))thumbnail=image.href.replace(/100x100[^/]*\.jpg$/, '600x600bb.jpg');}catch{}
 return {title:track.trackName.slice(0,200),artist:track.artistName.slice(0,100),primaryArtist:track.artistName,duration:track.trackTimeMillis/1000,thumbnail,appleMusicUrl:canonical};
}
export async function readAppleMusic(link){
 const canonical=appleMusicUrl(new URL(link.url)),url=new URL(canonical);
 const lookup=new URL('https://itunes.apple.com/lookup');lookup.search=new URLSearchParams({id:url.pathname.split('/').pop(),country:url.pathname.split('/')[1],entity:'song'});
 const response=await fetch(lookup,{redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok){await response.body?.cancel();throw Error('Apple Music song details are unavailable. Please try another song link.');}
 let size=0;const chunks=[];
 for await(const chunk of response.body){size+=chunk.length;if(size>1024*1024)throw Error('Apple Music response is too large.');chunks.push(chunk);}
 return appleMusicMetadata(JSON.parse(Buffer.concat(chunks).toString('utf8')),canonical);
}
