export function queueSummary(room){
 const tracks=room?.tracks||[];
 return {count:tracks.length,seconds:tracks.reduce((sum,t)=>sum+(Number.isFinite(t.duration)&&t.duration>0?t.duration:0),0),unknown:tracks.some(t=>!Number.isFinite(t.duration)||t.duration<=0)};
}
export function controlState(state,room,{busy=false,stale=false}={}){
 const available=!!room&&!busy&&!stale&&(room.provider==='teamspeak'?room.online&&room.linked:state?.online);
 return {add:!!available,pause:!!(available&&room.current),skip:!!(available&&room.current),stop:!!(available&&(room.current||room.tracks?.length)),shuffle:!!(available&&room.tracks?.length>1),leave:!!(available&&room.connected),move:!!(available&&room.provider!=='teamspeak')};
}
