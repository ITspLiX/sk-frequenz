const queries={
 mix:['indie pop songs','soul funk songs','alternative rock songs','synth pop songs','dance electronic songs','rnb songs','afrobeat songs','acoustic folk songs','disco funk songs','jazz fusion songs'],
 pop:['indie pop songs','synth pop songs','dance pop songs','dream pop songs','electropop songs','pop rock songs','soul pop songs','alternative pop songs'],
 rock:['alternative rock songs','classic rock songs','indie rock songs','psychedelic rock songs','blues rock songs','punk rock songs','progressive rock songs','garage rock songs'],
 electronic:['melodic house songs','synthwave songs','drum and bass songs','disco house songs','future garage songs','downtempo electronic songs','uk garage songs','electronic chill songs'],
 lofi:['jazzy lofi beats','lofi hip hop','chillhop instrumental','lofi piano beat','lofi guitar beat','jazzhop beat','boombap chill beat','lofi chill beat']
};
// Rejection sampling avoids modulo bias; no Math.random seed or clock rotation.
function randomIndex(max){const values=new Uint32Array(1),limit=2**32-(2**32%max);do{crypto.getRandomValues(values);}while(values[0]>=limit);return values[0]%max;}
export function shuffled(items){const result=[...items];for(let i=result.length-1;i>0;i--){const j=randomIndex(i+1);[result[i],result[j]]=[result[j],result[i]];}return result;}
export function discoveryQueries(genre,previous=[]){
 const pool=queries[genre];if(!pool)return [];
 const candidates=pool.map(query=>query+(genre==='lofi'?' -mix -radio -playlist -compilation':' official audio -playlist -compilation -radio -mix'));
 return shuffled(candidates.filter(query=>!previous.includes(query))).slice(0,2);
}
export function discoverySelection(tracks,seen=[],excluded=[]){
 const blocked=new Set(excluded),unique=new Map();
 for(const track of tracks){if(!track?.url||blocked.has(track.url)||blocked.has(track.spotifyUrl))continue;if(!unique.has(track.url))unique.set(track.url,track);}
 const previous=new Set(seen),fresh=[],repeated=[];
 for(const track of shuffled(unique.values()))(previous.has(track.url)?repeated:fresh).push(track);
 return [...fresh,...repeated].slice(0,24);
}
