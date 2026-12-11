import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
const providers={
 github:{authorize:'https://github.com/login/oauth/authorize',token:'https://github.com/login/oauth/access_token',profile:'https://api.github.com/user',scope:'read:user',issuer:'https://github.com/login/oauth'},
 google:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',profile:'https://openidconnect.googleapis.com/v1/userinfo',scope:'openid profile',issuer:'https://accounts.google.com'}
};
export class SocialAuth {
 constructor(auth,file,credentials={}){this.auth=auth;this.file=file;this.credentials=credentials;this.links=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};}
 enabled(provider){const c=this.credentials[provider];return !!(providers[provider]&&c?.clientId&&c?.clientSecret);}
 linkedProviders(discordId){return Object.fromEntries(Object.keys(providers).map(provider=>[provider,Object.entries(this.links).some(([identity,id])=>identity.startsWith(provider+':')&&id===discordId)]));}
 save(){writeFileSync(this.file+'.tmp',JSON.stringify(this.links),{mode:0o600});renameSync(this.file+'.tmp',this.file);}
 async start(provider,req,res){
  if(!this.enabled(provider)){res.writeHead(302,{Location:'/?auth=unavailable'});res.end();return;}
  this.auth.prune();if(this.auth.pending.size>=1000){res.writeHead(429);res.end('Please try again shortly.');return;}
  const session=await this.auth.session(req),state=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url');
  this.auth.pending.set(state,{provider,verifier,expires:Date.now()+600000,linkSession:session&&!session.provider?this.auth.readCookie(req,this.auth.sessionCookie):null});
  const target=new URL(providers[provider].authorize);target.search=new URLSearchParams({client_id:this.credentials[provider].clientId,redirect_uri:this.auth.origin+'/auth/'+provider+'/callback',response_type:'code',scope:providers[provider].scope,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
  res.writeHead(302,{Location:target.href,'Set-Cookie':this.auth.cookie(this.auth.stateCookie,state,600)});res.end();
 }
 async callback(provider,req,res,url){
  const auth=this.auth,state=url.searchParams.get('state')||'',cookie=auth.readCookie(req,auth.stateCookie)||'',pending=auth.pending.get(state);auth.pending.delete(state);
  const clear=auth.cookie(auth.stateCookie,'',0),fail=kind=>{res.writeHead(302,{Location:'/?auth='+kind,'Set-Cookie':clear});res.end();};
  if(!this.enabled(provider)||!pending||pending.provider!==provider||pending.expires<=Date.now()||!/^[A-Za-z0-9_-]{43}$/.test(state)||!/^[A-Za-z0-9_-]{43}$/.test(cookie)||!timingSafeEqual(Buffer.from(state),Buffer.from(cookie)))return fail('expired');
  if(url.searchParams.has('error'))return fail('denied');
  try{
   const config=providers[provider],credentials=this.credentials[provider],code=url.searchParams.get('code');
   if(!code||code.length>2048||url.searchParams.has('iss')&&url.searchParams.get('iss')!==config.issuer)throw Error('Invalid callback');
   const response=await fetch(config.token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({client_id:credentials.clientId,client_secret:credentials.clientSecret,code,code_verifier:pending.verifier,grant_type:'authorization_code',redirect_uri:auth.origin+'/auth/'+provider+'/callback'}),redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('Token exchange failed');const token=await response.json();if(typeof token.access_token!=='string'||!token.access_token||token.error)throw Error('Invalid token');
   const profileResponse=await fetch(config.profile,{headers:{Authorization:'Bearer '+token.access_token,Accept:'application/json','User-Agent':'sK-Frequenz'},redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!profileResponse.ok)throw Error('Profile failed');const profile=await profileResponse.json(),subject=provider==='google'?profile.sub:String(profile.id||'');
   if(!/^\d{1,40}$/.test(subject)||provider==='github'&&!Number.isSafeInteger(profile.id))throw Error('Invalid identity');
   const identity=provider+':'+subject,linkSession=pending.linkSession&&auth.sessions.get(pending.linkSession);
   if(pending.linkSession){
    if(!linkSession||linkSession.expires<=Date.now()||auth.readCookie(req,auth.sessionCookie)!==pending.linkSession||linkSession.provider)throw Error('Link session expired');
    if(this.links[identity]&&this.links[identity]!==linkSession.user.id)throw Error('Identity is already linked');
    this.links[identity]=linkSession.user.id;this.save();res.writeHead(302,{Location:'/', 'Set-Cookie':clear});res.end();return;
   }
   const discordId=this.links[identity],id=discordId||provider+'_'+createHash('sha256').update(subject).digest('hex');
   const user={id,name:String(profile.name||profile.login||'Music listener').slice(0,100)},session=randomBytes(32).toString('base64url');
   auth.sessions.set(session,{provider,user,discordId,guildIds:new Set(),guildsAt:0,expires:Date.now()+28800000});
   res.writeHead(302,{Location:'/', 'Set-Cookie':[clear,auth.cookie(auth.sessionCookie,session,28800)]});res.end();
  }catch{return fail('failed');}
 }
}
