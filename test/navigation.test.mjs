import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('navigation switches visible sections and preserves the page on invalid input',()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const buttons=['home','queue','library'].map(view=>({dataset:{view},setAttribute(name,value){this[name]=value;}}));
 const sections=['home queue','home','library'].map(pages=>({dataset:{pages},hidden:false}));
 const app={dataset:{}},labels={};let scrolls=0;
 const context={currentPage:'home',state:null,$:()=>app,t:key=>key,text:(id,value)=>labels[id]=value,document:{querySelectorAll:selector=>selector==='.nav-button[data-view]'?buttons:sections,querySelector:()=>({scrollTo:()=>scrolls++})}};
 runInNewContext(source.slice(source.indexOf('function showPage('),source.indexOf("for(const button of document.querySelectorAll('.nav-button[data-view]'))button.addEventListener")),context);
 context.showPage('library');
 assert.equal(app.dataset.view,'library');assert.deepEqual(sections.map(s=>s.hidden),[true,true,false]);assert.deepEqual(buttons.map(b=>b['aria-pressed']),['false','false','true']);assert.equal(labels['page-title'],'library');assert.equal(scrolls,1);
 context.showPage('library');assert.equal(scrolls,1);
 context.showPage('invalid');assert.equal(app.dataset.view,'library');
 context.showPage('queue');assert.deepEqual(sections.map(s=>s.hidden),[false,true,true]);assert.equal(labels['page-title'],'queue');
 context.showPage('home');assert.deepEqual(sections.map(s=>s.hidden),[false,false,true]);
});
