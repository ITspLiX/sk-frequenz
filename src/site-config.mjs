const text=(value,fallback,max)=>typeof value==='string'&&value.trim()?value.trim().slice(0,max):fallback;
export function readSiteConfig(env=process.env){
 const accent=env.APP_ACCENT||'#85edb0';if(!/^#[0-9a-f]{6}$/i.test(accent))throw Error('APP_ACCENT must be a six-digit hex color.');
 const email=(env.OPERATOR_EMAIL||'').trim();if(email&&!/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))throw Error('OPERATOR_EMAIL must be a valid email address.');
 let logoUrl='';if(env.APP_LOGO_URL){const url=new URL(env.APP_LOGO_URL);if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('APP_LOGO_URL must be an HTTPS image URL without credentials or a custom port.');logoUrl=url.href;}
 if(env.DEFAULT_LANGUAGE&&!['en','de'].includes(env.DEFAULT_LANGUAGE))throw Error('DEFAULT_LANGUAGE must be en or de.');
 return {name:text(env.APP_NAME,'sK Frequenz',60),shortName:text(env.APP_SHORT_NAME,'sK',4),motto:text(env.APP_MOTTO,'One Bot, One Solution',120),accent,logoUrl,defaultLanguage:env.DEFAULT_LANGUAGE||'en',operatorName:text(env.OPERATOR_NAME,'Server operator',100),operatorEmail:email};
}
export function publicSiteConfig(site){const {name,shortName,motto,logoUrl,defaultLanguage}=site;return {name,shortName,motto,logoUrl,defaultLanguage};}
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function renderSiteHtml(template,site){
 const values={APP_NAME:site.name,APP_SHORT_NAME:site.shortName,APP_MOTTO:site.motto,DEFAULT_LANGUAGE:site.defaultLanguage,OPERATOR_NAME:site.operatorName};
 const contact=site.operatorEmail?'<a href="mailto:'+escape(site.operatorEmail)+'">'+escape(site.operatorEmail)+'</a>':'Kontakt über den jeweiligen Serverbetreiber / Contact your server operator.';
 const mark=site.logoUrl?'<img class="brandmark" src="'+escape(site.logoUrl)+'" alt="">':'<span class="brandmark">'+escape(site.shortName)+'</span>';
 return template.replace(/\{\{(APP_NAME|APP_SHORT_NAME|APP_MOTTO|DEFAULT_LANGUAGE|OPERATOR_NAME|CONTACT|BRAND_MARK)\}\}/g,(_,key)=>key==='CONTACT'?contact:key==='BRAND_MARK'?mark:escape(values[key]));
}
