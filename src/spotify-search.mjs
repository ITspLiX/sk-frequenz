export class SpotifySearch {
 constructor(clientId=process.env.SPOTIFY_CLIENT_ID,clientSecret=process.env.SPOTIFY_CLIENT_SECRET){
  this.clientId=clientId;this.clientSecret=clientSecret;this.token=null;this.pendingToken=null;this.cache=new Map();this.active=0;this.retryAt=0;
 }
 get configured(){return !!(this.clientId&&this.clientSecret);}
 async accessToken(){
  if(this.token?.expires>Date.now())return this.token.value;
  if(!this.pendingToken)this.pendingToken=(async()=>{
   const response=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(this.clientId+':'+this.clientSecret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials'}),signal:AbortSignal.timeout(10000),redirect:'error'});
   const data=await response.json();
   if(!response.ok||typeof data.access_token!=='string'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('Spotify authentication unavailable.');
   this.token={value:data.access_token,expires:Date.now()+Math.max(0,data.expires_in-60)*1000};return data.access_token;
  })().finally(()=>{this.pendingToken=null;});
  return this.pendingToken;
 }
 async search(query){
  if(!this.configured)throw Error('Spotify search is not configured.');
  const cached=this.cache.get(query);if(cached?.expires>Date.now())return cached.result;
  if(this.active>=2||this.retryAt>Date.now())throw Error('Spotify search is busy.');
  if(this.cache.size>=100)this.cache.delete(this.cache.keys().next().value);
  this.active++;
  const entry={expires:Date.now()+600000};
  entry.result=(async()=>{
   const params=new URLSearchParams({q:query,type:'track',market:'DE',limit:'24'});
   for(let attempt=0;attempt<2;attempt++){
    const token=await this.accessToken();
    const response=await fetch('https://api.spotify.com/v1/search?'+params,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000),redirect:'error'});
    if(response.status===401&&attempt===0){this.token=null;await response.body?.cancel();continue;}
    if(response.status===429){const seconds=Number(response.headers.get('retry-after'));this.retryAt=Date.now()+Math.max(1,Math.min(3600,Number.isFinite(seconds)?seconds:30))*1000;}
    if(!response.ok){await response.body?.cancel();throw Error('Spotify search unavailable.');}
    const data=await response.json();if(!Array.isArray(data.tracks?.items))throw Error('Invalid Spotify search response.');
    return spotifySearchTracks(data.tracks.items);
   }
  })().catch(error=>{this.cache.delete(query);this.retryAt=Math.max(this.retryAt,Date.now()+30000);throw error;}).finally(()=>{this.active--;});
  this.cache.set(query,entry);return entry.result;
 }
}
export function spotifySearchTracks(items){
 const seen=new Set(),tracks=[];
 for(const item of items){
  if(!item||!/^[A-Za-z0-9]{22}$/.test(item.id||'')||typeof item.name!=='string'||!item.name.trim()||!Array.isArray(item.artists)||!item.artists[0]?.name||!Number.isFinite(item.duration_ms)||item.duration_ms<=0||item.duration_ms>7200000||seen.has(item.id)||item.is_playable===false)continue;
  seen.add(item.id);const url='https://open.spotify.com/track/'+item.id;
  const thumbnail=item.album?.images?.slice().sort((a,b)=>(b?.width||0)-(a?.width||0)).find(image=>typeof image.url==='string'&&image.url.startsWith('https://i.scdn.co/image/'))?.url||null;
  tracks.push({kind:'spotify',url,spotifyUrl:url,title:item.name.slice(0,200),artist:item.artists.map(artist=>String(artist.name||'')).join(', ').slice(0,100),duration:item.duration_ms/1000,thumbnail});
  if(tracks.length===24)break;
 }
 return tracks;
}
