import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
export class Queue extends EventEmitter {
 constructor(directory,id){
  super();mkdirSync(directory,{recursive:true});this.file=join(directory,id+'.json');
  const saved=existsSync(this.file)?JSON.parse(readFileSync(this.file,'utf8')):{};
  this.pending=[...(saved.current?[saved.current]:[]),...(saved.pending||[])];
  this.current=null;this.playback=null;this.connect=null;this.epoch=0;this.paused=false;this.lastError=null;
 }
 save(){writeFileSync(this.file+'.tmp',JSON.stringify({current:this.current,pending:this.pending}));renameSync(this.file+'.tmp',this.file);this.emit('change');}
 add(track){return this.addMany([track])[0];}
 addMany(tracks){if(this.pending.length+tracks.length>100)throw Error('Die Warteschlange ist voll (100 Titel).');const items=tracks.map(track=>({...track,id:randomUUID()}));this.pending.push(...items);this.save();this.start();return items;}
 start(){
  if(this.current||!this.connect||!this.pending.length)return;
  this.current=this.pending.shift();this.paused=false;this.lastError=null;const epoch=++this.epoch;this.save();
  try{const playback=this.connect(this.current,error=>{
   if(epoch!==this.epoch)return;
   this.finish(error?.message||null);
  });if(epoch===this.epoch)this.playback=playback;else playback?.stop();}catch(error){if(epoch===this.epoch)this.finish(error.message);}
 }
 finish(error=null){
  ++this.epoch;const old=this.playback;this.playback=null;this.current=null;this.paused=false;
  old?.stop();this.lastError=error;this.save();queueMicrotask(()=>this.start());
 }
 skip(){if(!this.current)throw Error('Es läuft kein Titel.');this.finish();}
 pause(value){if(!this.current||!this.playback)throw Error('Es läuft kein Titel.');if(value)this.playback.pause();else this.playback.resume();this.paused=value;this.emit('change');}
 remove(id){const index=this.pending.findIndex(t=>t.id===id);if(index<0)throw Error('Titel nicht mehr in der Queue.');this.pending.splice(index,1);this.save();}
 move(id,direction){
  if(direction!==1&&direction!==-1)throw Error('Ungültige Verschieberichtung.');
  const index=this.pending.findIndex(t=>t.id===id);if(index<0)throw Error('Titel nicht mehr in der Queue.');
  const target=index+direction;if(target<0||target>=this.pending.length)return;
  [this.pending[index],this.pending[target]]=[this.pending[target],this.pending[index]];this.save();
 }
 shuffle(){for(let i=this.pending.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[this.pending[i],this.pending[j]]=[this.pending[j],this.pending[i]];}this.save();}
 stop(clear=true){++this.epoch;const old=this.playback;this.playback=null;if(!clear&&this.current)this.pending.unshift(this.current);this.current=null;if(clear)this.pending=[];this.paused=false;old?.stop();this.save();}
 detach(){this.connect=null;this.stop(false);}
 snapshot(){return {current:this.current,tracks:this.pending,paused:this.paused,status:this.current?(this.paused?'paused':this.playback?.status()||'buffering'):'idle',elapsed:this.playback?.position()||0,lastError:this.lastError};}
}
