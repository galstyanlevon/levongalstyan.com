import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
const context={window:{}};
vm.runInNewContext(fs.readFileSync('dist/js/share-pages.js','utf8'),context);
vm.runInNewContext(fs.readFileSync('dist/js/content.js','utf8'),context);
const pages=context.window.SHARE_PAGES;
assert.equal(pages.find(p=>p.lang==='en' && p.route==='#home').title,'Oral & Maxillofacial Surgeon');
assert.equal(pages.find(p=>p.lang==='hy' && p.route==='#home').title,'Դիմածնոտային վիրաբույժ');
for (const [lang,route,title,description] of [
  ['hy','#home','Լևոն Գալստյան || Դիմածնոտային վիրաբույժ','Խորհրդատվություն Երևանում։'],
  ['en','#home','Dr Levon Galstyan || Oral & Maxillofacial Surgeon','Consultations in Yerevan.'],
  ['hy','#/service/2','Ատամնային իմպլանտներ || Լևոն Գալստյան','Բուժման պլանավորում և փուլեր։'],
  ['en','#/service/2','Dental implants || Dr Levon Galstyan','Treatment planning and stages.']
]) {
  const page=pages.find(p=>p.lang===lang && p.route===route);
  assert.equal(page.shareTitle,title);
  assert.equal(page.shareDescription,description);
}
for (const lang of ['hy','en']) {
  const implant=pages.find(p=>p.lang===lang && p.route==='#/service/2');
  assert.equal(implant.description,context.window.CONTENT[lang].services[2].body);
}
const icon=fs.readFileSync('dist/images/share-icon.png');
assert.equal(icon.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
assert.equal(icon.readUInt32BE(16),256);
assert.equal(icon.readUInt32BE(20),256);
assert.equal(pages.filter(p=>p.route==='#/guide/orthognathic').length,2);
assert.equal(pages.filter(p=>p.route==='#/guide/septoplasty').length,2);
assert.equal(pages.filter(p=>p.route==='#/guide/fess').length,2);
assert.equal(pages.some(p=>p.route.startsWith('#/gallery/')),false);
const base='https://galstyanlevon.github.io/levongalstyan.com/preview/share/';
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for (const p of pages) {
  const filename=path.join('dist',p.path,'index.html');
  const html=fs.readFileSync(filename,'utf8');
  const relativeBase=/<base href="([^"]+)"/.exec(html)[1];
  assert.equal(new URL(relativeBase,new URL(p.path,base)).href,base);
  for(const [,src] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
    if(src.startsWith('http')||src===relativeBase)continue;
    const assetPath=src.split('?')[0];
    assert.ok(fs.existsSync(path.join('dist',assetPath)),`${filename}: ${src}`);
  }
  assert.ok(!html.includes('undefined'));
  const meta=Object.fromEntries([...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)].map(m=>[m[1],m[2]]));
  assert.ok(html.includes('<title>'+escapeHTML(p.shareTitle)+'</title>'));
  assert.equal(meta.description,escapeHTML(p.description));
  assert.equal(meta['og:title'],escapeHTML(p.shareTitle));
  assert.equal(meta['twitter:title'],meta['og:title']);
  assert.equal(meta['og:description'],escapeHTML(p.shareDescription));
  assert.equal(meta['twitter:description'],meta['og:description']);
  assert.equal(meta['twitter:card'],'summary');
  assert.ok(meta['og:image'].endsWith('/images/share-icon.png'));
  assert.equal(meta['twitter:image'],meta['og:image']);
  assert.equal(meta['og:image:type'],'image/png');
  assert.equal(meta['og:image:width'],'256');
  assert.equal(meta['og:image:height'],'256');
  assert.equal(meta['og:locale'],p.lang==='hy'?'hy_AM':'en_GB');
}
let location=new URL(base);
const metaNodes={}, canonicalNode={};
const dom={baseURI:base,documentElement:{lang:'hy'},addEventListener(){},querySelector(selector){
  if(selector==='link[rel="canonical"]')return canonicalNode;
  const name=/\[(?:property|name)="([^"]+)"\]/.exec(selector)?.[1];
  return name?(metaNodes[name] ||= {}):null;
}};
const sandbox={window:context.window,document:dom,URL,get location(){return location},history:{replaceState(a,b,url){location=new URL(url)}}};
vm.runInNewContext(fs.readFileSync('js/share-navigation.js','utf8'),sandbox);
assert.equal(sandbox.window.currentSharePage(),undefined);
sandbox.window.syncSharePage('hy');assert.equal(location.pathname,new URL('hy/',base).pathname);
for(const p of pages){
  sandbox.window.syncSharePage(p.lang,p.route);
  assert.equal(location.pathname,new URL(p.path,base).pathname);
  assert.equal(dom.documentElement.lang,p.lang);
  assert.equal(sandbox.window.currentSharePage().route,p.route);
  assert.equal(dom.title,p.shareTitle);
  assert.equal(canonicalNode.href,'https://www.levongalstyan.com/'+p.path);
  for(const [name,value] of Object.entries({
    description:p.description,
    'og:site_name':p.siteName,'og:title':p.shareTitle,'og:description':p.shareDescription,
    'og:url':new URL(p.path,base).href,'og:locale':p.locale,
    'og:image':new URL(p.image,base).href,'og:image:alt':p.imageAlt,
    'og:image:type':'image/png','og:image:width':'256','og:image:height':'256',
    'twitter:card':'summary','twitter:title':p.shareTitle,'twitter:description':p.shareDescription,
    'twitter:image':new URL(p.image,base).href,'twitter:image:alt':p.imageAlt
  })) assert.equal(metaNodes[name].content,value,`${p.path}: ${name}`);
}
sandbox.window.syncSharePage('hy','#/patients/faq');assert.equal(location.pathname,new URL('hy/faq/',base).pathname);
const app=fs.readFileSync('js/app.js','utf8');
const sourceContext={window:{}};
vm.runInNewContext(fs.readFileSync('js/content.js','utf8'),sourceContext);
assert.equal(context.window.FAQ_VIDEOS.en['How to care after paranasal sinus surgery (FESS)?'].url,'https://www.youtube-nocookie.com/embed/SXUyqna4QZA?start=0');
assert.equal(context.window.FAQ_VIDEOS.hy['Ինչպե՞ս խնամել քթի հարակից խոռոչների էնդոսկոպիկ վիրահատությունից հետո։'].url,'https://www.youtube-nocookie.com/embed/SXUyqna4QZA?start=0');
assert.equal(sourceContext.window.FAQ_VIDEOS.en['Concerns About Anesthesia'].url,'https://www.youtube-nocookie.com/embed/r-0Mg9FNchc?start=0&rel=0');
assert.equal(sourceContext.window.FAQ_VIDEOS.hy['Մտահոգություններ անզգայացման վերաբերյալ։'].url,'https://www.youtube-nocookie.com/embed/r-0Mg9FNchc?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.en.services[5].url,'https://www.youtube-nocookie.com/embed/qKTRyowwaLA?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.hy.services[5].url,'https://www.youtube-nocookie.com/embed/qKTRyowwaLA?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.en.services[6].url,'https://www.youtube-nocookie.com/embed/wYG2IfV9CyQ?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.hy.services[6].url,'https://www.youtube-nocookie.com/embed/wYG2IfV9CyQ?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.en.services[2].url,'https://www.youtube-nocookie.com/embed/kT68nibzonY?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.hy.services[2].url,'https://www.youtube-nocookie.com/embed/kT68nibzonY?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.en.subServices.sinuslifting.url,'https://www.youtube-nocookie.com/embed/DNoDA3JeXyw?start=0&rel=0');
assert.equal(sourceContext.window.SERVICE_VIDEOS.hy.subServices.sinuslifting.url,'https://www.youtube-nocookie.com/embed/DNoDA3JeXyw?start=0&rel=0');
const initial=/lang: \(function \(\) \{([\s\S]+?)\}\)\(\),/.exec(app)[1];
for(const [explicit,saved,expected] of [['','','hy'],['','en','en'],['en','hy','en'],['hy','en','hy']]){
  const got=vm.runInNewContext('(function(){'+initial+'})()',{document:{documentElement:{dataset:{pageLang:explicit}}},localStorage:{getItem(){return saved}}});assert.equal(got,expected);
}
console.log(`PASS ${pages.length} localized routes, compact share metadata, relative assets, FAQ alias and initial language`);
