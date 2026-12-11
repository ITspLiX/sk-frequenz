import test from 'node:test';
import assert from 'node:assert/strict';
import {readSiteConfig,publicSiteConfig,renderSiteHtml} from '../src/site-config.mjs';
test('branding is configurable without exposing credentials or interpreting HTML',()=>{
 const site=readSiteConfig({APP_NAME:'My <Music>',APP_SHORT_NAME:'MM',APP_MOTTO:'Friends & music',APP_ACCENT:'#ff9900',DEFAULT_LANGUAGE:'de',OPERATOR_NAME:'<Operator>',OPERATOR_EMAIL:'admin@example.com',GITHUB_CLIENT_SECRET:'never-public',DISCORD_TOKEN:'private'});
 assert.equal(site.accent,'#ff9900');assert.equal(publicSiteConfig(site).name,'My <Music>');assert.ok(!JSON.stringify(publicSiteConfig(site)).includes('never-public'));assert.ok(!('operatorEmail' in publicSiteConfig(site)));
 const html=renderSiteHtml('<title>{{APP_NAME}}</title>{{APP_MOTTO}} {{OPERATOR_NAME}} {{CONTACT}} {{BRAND_MARK}}',site);assert.match(html,/My &lt;Music&gt;/);assert.match(html,/Friends &amp; music/);assert.match(html,/&lt;Operator&gt;/);assert.match(html,/mailto:admin@example.com/);assert.ok(!html.includes('<Operator>'));assert.ok(!html.includes('{{'));
});
test('unsafe branding options fail clearly and defaults contain no private deployment data',()=>{
 for(const env of [{APP_ACCENT:'red;display:none'},{APP_LOGO_URL:'javascript:alert(1)'},{APP_LOGO_URL:'https://user:pass@example.com/logo'},{DEFAULT_LANGUAGE:'invalid'},{OPERATOR_EMAIL:'<script>@example.com'}])assert.throws(()=>readSiteConfig(env));
 const site=readSiteConfig({});assert.equal(site.defaultLanguage,'en');assert.equal(site.operatorEmail,'');assert.equal(site.name,'sK Frequenz');assert.equal(renderSiteHtml('{{CONTACT}}',site),'Kontakt über den jeweiligen Serverbetreiber / Contact your server operator.');
 const branded=readSiteConfig({APP_LOGO_URL:'https://example.com/logo.png?a=1&b=2'});assert.match(renderSiteHtml('{{BRAND_MARK}}',branded),/src="https:\/\/example.com\/logo.png\?a=1&amp;b=2"/);
});
