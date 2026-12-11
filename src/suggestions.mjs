const normalize=text=>String(text||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function songKey(track,seedArtist){
 const artist=new Set(normalize(String(track.artist||'')+' '+String(seedArtist||'')).split(' '));
 return normalize(track.title).split(' ').filter(word=>!artist.has(word)&&!['official','video','audio','lyrics','lyric','hd','4k','8k','remaster','remastered','visualizer'].includes(word)&&! /^(19|20)\d{2}$/.test(word)).join(' ');
}
export function suggestionQuery(seed){
 if(!seed||typeof seed.title!=='string')return null;
 const artist=String(seed.artist||'').replace(/\s*-\s*Topic$/i,'').replace(/VEVO$/i,'').trim();
 return (artist&&!['Audio file','Unknown artist'].includes(artist)?artist:seed.title).slice(0,150)+' music official audio';
}
export function selectSuggestions(seed,queued,entries){
 const excluded=[seed,...queued].filter(Boolean),urls=new Set(excluded.map(track=>track.url)),titles=new Set(excluded.map(track=>songKey(track,seed?.artist)).filter(Boolean)),result=[];
 for(const entry of Array.isArray(entries)?entries:[]){
  if(!entry||!/^[\w-]{11}$/.test(entry.id||'')||typeof entry.title!=='string'||!Number.isFinite(entry.duration)||entry.duration<30||entry.duration>900||entry.is_live||['is_live','is_upcoming'].includes(entry.live_status))continue;
  const track={kind:'youtube',url:'https://www.youtube.com/watch?v='+entry.id,title:entry.title.slice(0,200),artist:String(entry.uploader||entry.channel||'Unknown artist').replace(/\s*-\s*Topic$/i,'').slice(0,100),duration:entry.duration,thumbnail:'https://i.ytimg.com/vi/'+entry.id+'/hq720.jpg'};
  const title=songKey(track,seed?.artist);if(urls.has(track.url)||title&&titles.has(title))continue;
  urls.add(track.url);if(title)titles.add(title);result.push(track);if(result.length===24)break;
 }
 return result;
}
