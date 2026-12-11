import {readSiteConfig,renderSiteHtml} from '../src/site-config.mjs';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {copy,messages,translate} from '../public/i18n.js';
test('UI has English and German copies for every key',()=>{for(const [key,values] of Object.entries(copy)){assert.equal(values.length,2,key);assert.ok(values.every(value=>typeof value==='string'&&value.length>0),key);}assert.equal(copy.queue[0],'Queue');assert.equal(copy.queue[1],'Warteschlange');});
test('bot replies translate messages while preserving track names',()=>{assert.equal(translate('Zur Queue hinzugefügt: Für immer','en-US'),'Added to queue: Für immer');assert.equal(translate('Läuft: Song','en-GB'),'Playing: Song');for(const [de,en] of Object.entries(messages)){assert.equal(translate(de,'en'),en);assert.equal(translate(de,'de'),de);}});
test('default HTML headings are English and marked for language switching',()=>{const html=renderSiteHtml(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),readSiteConfig({}));assert.match(html,/<html lang="en">/);assert.match(html,/<h2 data-i18n="welcome">Welcome back\.<\/h2>/);assert.match(html,/<h1 id="page-title" data-i18n="home-title">Your music. Together.<\/h1>/);assert.match(html,/data-i18n="up-next">Up next/);assert.match(html,/type="module" src="\/app.js"/);});

test('login uses Discord and has no access-code field',()=>{const html=renderSiteHtml(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),readSiteConfig({}));assert.match(html,/href="\/auth\/discord"/);assert.ok(!html.includes('id="password"'));assert.ok(!html.includes('id="bot-token"'));assert.match(html,/id="logout"/);});

test('language control uses both vector flags with an accessible button',()=>{
 const html=renderSiteHtml(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),readSiteConfig({}));
 assert.match(html,/<button id="language" type="button"[^>]+aria-label=/);assert.match(html,/class="flag flag-de"/);assert.match(html,/class="flag flag-en"/);assert.ok(!html.includes('<option value="en">English'));
});
