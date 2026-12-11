// shortcut: Spotify's public embed metadata can change; move to Web API credentials if its schema changes.
export function spotifyUrl(url){
 const match=url.hostname==='open.spotify.com'&&url.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(?:embed\/)?track\/([A-Za-z0-9]{22})\/?$/);
 if(!match)throw Error('Bitte einen Spotify-Einzeltitel verlinken; Alben und Playlists sind noch nicht unterstützt.');
 return 'https://open.spotify.com/track/'+match[1];
}
export function spotifyMetadata(html,url){
 const script=html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
 let track;try{track=JSON.parse(script?.[1]).props.pageProps.state.data.entity;}catch{}
 if(track?.type!=='track'||track.id!==url.split('/').pop()||typeof track.title!=='string'||!track.title.trim()||!Array.isArray(track.artists)||!track.artists[0]?.name||!Number.isFinite(track.duration)||track.duration<=0||track.duration>7200000)throw Error('Spotify-Titeldaten konnten nicht gelesen werden. Bitte einen anderen Link versuchen.');
 const image=track.visualIdentity?.image?.find(image=>image.maxWidth>=300)?.url;
 return {title:track.title.slice(0,200),artist:track.artists.map(artist=>artist.name).join(', ').slice(0,100),primaryArtist:track.artists[0].name,duration:track.duration/1000,thumbnail:typeof image==='string'&&image.startsWith('https://')?image:null};
}
export async function readSpotify(link){
 let url=new URL(link.url);const signal=AbortSignal.timeout(20000);
 for(let redirects=0;url.hostname==='spotify.link';redirects++){
  if(redirects>=4)throw Error('Spotify-Kurzlink konnte nicht aufgelöst werden. Bitte den vollständigen Track-Link verwenden.');
  const response=await fetch(url,{redirect:'manual',signal});await response.body?.cancel();
  const location=response.headers.get('location');if(!location)throw Error('Spotify-Kurzlink konnte nicht aufgelöst werden. Bitte den vollständigen Track-Link verwenden.');
  url=new URL(location,url);
  if(url.protocol!=='https:'||url.port||url.username||url.password||!['spotify.link','open.spotify.com'].includes(url.hostname))throw Error('Ungültige Spotify-Weiterleitung.');
 }
 const canonical=spotifyUrl(url);
 const response=await fetch(canonical.replace('/track/','/embed/track/'),{redirect:'error',signal});
 if(!response.ok)throw Error('Spotify-Titeldaten konnten nicht gelesen werden. Bitte einen anderen Link versuchen.');
 let size=0;const chunks=[];
 for await(const chunk of response.body){size+=chunk.length;if(size>2*1024*1024)throw Error('Spotify-Antwort zu groß.');chunks.push(chunk);}
 return {...spotifyMetadata(Buffer.concat(chunks).toString('utf8'),canonical),spotifyUrl:canonical};
}
const normalize=text=>String(text||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function spotifyMatch(track,entries,source='Spotify'){
 const title=normalize(track.title).split(' ').filter(Boolean),artist=normalize(track.primaryArtist),versions=['live','remix','acoustic','instrumental','karaoke','cover','nightcore','slowed','sped'];
 const matches=entries.filter(entry=>{
  if(!/^[\w-]{11}$/.test(entry.id||'')||entry.is_live||entry.live_status==='is_live'||!Number.isFinite(entry.duration)||Math.abs(entry.duration-track.duration)>Math.max(8,track.duration*.03))return false;
  const candidate=normalize(entry.title),words=new Set(candidate.split(' '));
  const credits=normalize([entry.title,entry.uploader,entry.channel,entry.artist].join(' '));
  return title.every(word=>words.has(word))&&(credits.includes(artist)||credits.replaceAll(' ','').includes(artist.replaceAll(' ','')))&&versions.every(version=>words.has(version)===title.includes(version));
 });
 matches.sort((a,b)=>Math.abs(a.duration-track.duration)-Math.abs(b.duration-track.duration));
 if(!matches.length)throw Error('Kein passender YouTube-Treffer für diesen '+source+'-Titel gefunden. Bitte einen direkten Musiklink verwenden.');
 return matches[0];
}
