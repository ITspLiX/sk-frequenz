import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
const endpoint='https://discord.com/api/v10';
const random=()=>randomBytes(32).toString('base64url');
export class DiscordAuth {
 constructor({clientId,origin,secure=true}){
  this.clientId=clientId;this.origin=new URL(origin).origin;this.redirect=this.origin+'/auth/discord/callback';this.secure=secure;
  if(!/^\d{17,20}$/.test(clientId))throw Error('Invalid Discord client ID.');
  const url=new URL(this.origin);if(url.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Discord login requires HTTPS.');
  this.sessions=new Map();this.pending=new Map();this.sessionCookie=(secure?'__Host-':'')+'music_session';this.stateCookie=(secure?'__Host-':'')+'music_oauth';
 }
 cookie(name,value,seconds){return `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${this.secure?'; Secure':''}`;}
 readCookie(req,name){return (req.headers.cookie||'').split(';').map(part=>part.trim()).find(part=>part.startsWith(name+'='))?.slice(name.length+1);}
 prune(){const now=Date.now();for(const [id,value] of this.sessions)if(value.expires<=now)this.sessions.delete(id);for(const [id,value] of this.pending)if(value.expires<=now)this.pending.delete(id);}
 start(req,res){
  this.prune();if(this.pending.size>=1000){res.writeHead(429);res.end('Please try signing in again shortly.');return;}
  const state=random(),verifier=random();this.pending.set(state,{verifier,expires:Date.now()+600000});
  const target=new URL('https://discord.com/oauth2/authorize');
  target.search=new URLSearchParams({client_id:this.clientId,response_type:'code',redirect_uri:this.redirect,scope:'identify guilds',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString();
  res.writeHead(302,{Location:target.href,'Set-Cookie':this.cookie(this.stateCookie,state,600)});res.end();
 }
 async profile(token){
  const response=await fetch(endpoint+'/users/@me',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Discord sign-in failed.');const user=await response.json();
  if(!/^\d{17,20}$/.test(user.id)||typeof user.username!=='string')throw Error('Discord sign-in failed.');
  return {id:user.id,name:String(user.global_name||user.username).slice(0,100)};
 }
 async guilds(token){
  const response=await fetch(endpoint+'/users/@me/guilds?limit=200',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Discord verification is temporarily unavailable. Please sign in again.');
  const result=await response.json();if(!Array.isArray(result))throw Error('Discord verification failed.');
  return new Set(result.filter(g=>/^\d{17,20}$/.test(g.id)).map(g=>g.id));
 }
 async callback(req,res,url){
  const state=url.searchParams.get('state')||'',cookie=this.readCookie(req,this.stateCookie)||'',pending=this.pending.get(state);this.pending.delete(state);
  const valid=/^[A-Za-z0-9_-]{43}$/.test(state)&&/^[A-Za-z0-9_-]{43}$/.test(cookie)&&timingSafeEqual(Buffer.from(state),Buffer.from(cookie))&&pending&&!pending.provider&&pending.expires>Date.now();
  const clear=this.cookie(this.stateCookie,'',0);
  if(!valid){res.writeHead(302,{Location:'/?auth=expired','Set-Cookie':clear});res.end();return;}
  if(url.searchParams.has('error')){res.writeHead(302,{Location:'/?auth=denied','Set-Cookie':clear});res.end();return;}
  try{
   const code=url.searchParams.get('code');if(!code||code.length>2048||url.searchParams.has('iss')&&url.searchParams.get('iss')!=='https://discord.com')throw Error('Invalid authorization response.');
   const response=await fetch('https://discord.com/api/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:this.clientId,code,redirect_uri:this.redirect,code_verifier:pending.verifier}),signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('Discord sign-in failed.');const token=await response.json();
   if(typeof token.access_token!=='string'||!Number.isFinite(token.expires_in)||token.expires_in<=0||!['identify','guilds'].every(scope=>String(token.scope).split(' ').includes(scope)))throw Error('Discord authorization is incomplete.');
   const user=await this.profile(token.access_token),guildIds=await this.guilds(token.access_token);
   const session=random(),seconds=Math.min(28800,Math.floor(token.expires_in));
   this.sessions.set(session,{user,guildIds,token:token.access_token,guildsAt:Date.now(),expires:Date.now()+seconds*1000});
   res.writeHead(302,{Location:'/', 'Set-Cookie':[clear,this.cookie(this.sessionCookie,session,seconds)]});res.end();
  }catch{res.writeHead(302,{Location:'/?auth=failed','Set-Cookie':clear});res.end();}
 }
 async session(req){
  const id=this.readCookie(req,this.sessionCookie),session=this.sessions.get(id);
  if(!session||session.expires<=Date.now()){this.sessions.delete(id);return null;}
  if(Date.now()-session.guildsAt>30000){session.guildIds=session.provider?await this.socialGuilds(session):await this.guilds(session.token);session.guildsAt=Date.now();}
  return session;
 }
 logout(req,res){this.sessions.delete(this.readCookie(req,this.sessionCookie));res.setHeader('Set-Cookie',this.cookie(this.sessionCookie,'',0));}
}
