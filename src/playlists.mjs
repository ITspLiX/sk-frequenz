import {mkdirSync,existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseLink} from './media.mjs';
export class Playlists {
 constructor(directory){this.directory=join(directory,'playlists');mkdirSync(this.directory,{recursive:true});}
 file(user){if(!/^(?:\d{17,20}|(?:github|google)_[a-f0-9]{64})$/.test(user))throw Error('Invalid playlist owner.');return join(this.directory,user+'.json');}
 list(user){const file=this.file(user);return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];}
 save(user,lists){const file=this.file(user);writeFileSync(file+'.tmp',JSON.stringify(lists),{mode:0o600});renameSync(file+'.tmp',file);return lists;}
 get(user,id){const list=this.list(user).find(list=>list.id===id);if(!list)throw Error('Playlist not found.');return list;}
 name(value){if(typeof value!=='string'||!value.trim()||value.trim().length>80)throw Error('Choose a playlist name with 1–80 characters.');return value.trim();}
 track(source){
  const link=parseLink(String(source?.url||''));
  if(!['youtube','soundcloud','audio'].includes(link.kind)||typeof source.title!=='string')throw Error('This track cannot be saved to a playlist.');
  return {id:randomUUID(),kind:link.kind,url:link.url,title:source.title.slice(0,200),artist:String(source.artist||'Unknown artist').slice(0,100),duration:Number.isFinite(source.duration)?source.duration:null,thumbnail:typeof source.thumbnail==='string'&&source.thumbnail.startsWith('https://')?source.thumbnail.slice(0,2048):null,...(source.appleMusicUrl?{appleMusicUrl:parseLink(source.appleMusicUrl).url}:{}),...(source.spotifyUrl?{spotifyUrl:parseLink(source.spotifyUrl).url}:{} )};
 }
 create(user,name,tracks=[]){const lists=this.list(user);if(lists.length>=20)throw Error('You can save up to 20 playlists.');if(tracks.length>100)throw Error('A playlist can hold up to 100 tracks.');const list={id:randomUUID(),name:this.name(name),tracks:tracks.map(track=>this.track(track))};lists.push(list);this.save(user,lists);return list;}
 change(user,id,action,value){
  const lists=this.list(user),index=lists.findIndex(list=>list.id===id);if(index<0)throw Error('Playlist not found.');const list=lists[index];
  if(action==='rename')list.name=this.name(value);
  else if(action==='delete')lists.splice(index,1);
  else if(action==='add'){if(list.tracks.length>=100)throw Error('A playlist can hold up to 100 tracks.');list.tracks.push(this.track(value));}
  else if(action==='remove'){const at=list.tracks.findIndex(track=>track.id===value);if(at<0)throw Error('Playlist track not found.');list.tracks.splice(at,1);}
  else throw Error('Unknown playlist action.');
  this.save(user,lists);return list;
 }
}
