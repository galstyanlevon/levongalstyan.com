import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
const out = process.env.OUT_DIR || 'dist';
const site = (process.env.SITE_URL || 'https://www.levongalstyan.com').replace(/\/$/, '') + '/';
const canonical = 'https://www.levongalstyan.com/';
const isPreview = /\/preview(?:\/|$)/.test(new URL(site).pathname);
const context = { window: {} };
vm.runInNewContext(fs.readFileSync('js/content.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/patient-notes-data.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/patient-resources.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/orthognathic-guide.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/ent-guides.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/oral-surgery-guides.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/oral-guide-refinements.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/aesthetic-guides.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/aesthetic-guides-hy.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('js/aesthetic-guide-checklists.js', 'utf8'), context);
const { CONTENT, LECTURES, PATIENT_LINKS } = context.window;
const pages = [];
const homeMeta = {
  en: {
    title: 'Oral & Maxillofacial Surgeon',
    description: 'Advanced maxillofacial, reconstructive and facial surgery in Yerevan, combining precise digital planning with individualized care.',
    shareDescription: 'Consultations in Yerevan.'
  },
  hy: {
    title: 'Դիմածնոտային վիրաբույժ',
    description: 'Դիմածնոտային, վերականգնողական և էսթետիկ վիրաբուժություն Երևանում՝ ժամանակակից թվային պլանավորմամբ և անհատական մոտեցմամբ։',
    shareDescription: 'Խորհրդատվություն Երևանում։'
  }
};
// Sharing copy is intentionally brief and independent of the page's medical text.
const shareMeta = {
  en: {
    siteName: 'Dr Levon Galstyan', locale: 'en_GB', imageAlt: 'Silver LG monogram',
    titles: { faq: 'Frequently Asked Questions', contact: 'Contact & Appointments', insights: 'Academic Activity', activity: 'Academic Activity', addresses: 'Clinic Addresses' },
    descriptions: {
      about: 'Background, education and clinical practice.',
      services: 'Surgical care in Yerevan.',
      credentials: 'Education and professional training.',
      patients: 'Clinic details and patient information.',
      faq: 'Common questions and aftercare.',
      contact: 'Appointments and enquiries.',
      insights: 'Publications, lectures and conferences.',
      bio: 'Personal background and professional development.',
      education: 'Medical education and surgical training.',
      experience: 'Clinical practice and teaching experience.',
      service: 'Consultation, treatment and recovery.',
      implants: 'Treatment planning and stages.',
      guide: 'Preparation and aftercare.',
      gallery: 'Clinical photographs before and after treatment.',
      procedure: 'Treatment planning and recovery.',
      publications: 'Scientific publications in maxillofacial surgery.',
      conferences: 'Scientific events and professional development.',
      lectures: 'Academic presentations and lectures.',
      addresses: 'Clinic addresses and contact details in Yerevan.',
      'useful-info': 'Preparing for treatment and recovery.',
      videos: 'Interviews and public presentations.',
      notes: 'Personal notes shared by patients.'
    }
  },
  hy: {
    siteName: 'Լևոն Գալստյան', locale: 'hy_AM', imageAlt: 'Արծաթագույն LG անվանագիր',
    titles: { faq: 'Հաճախ տրվող հարցեր', contact: 'Կապ և այցի գրանցում', insights: 'Գիտակրթական գործունեություն', activity: 'Գիտակրթական գործունեություն', addresses: 'Կլինիկաների հասցեներ' },
    descriptions: {
      about: 'Մասնագիտական ուղի, կրթություն և կլինիկական գործունեություն։',
      services: 'Վիրաբուժական բուժում Երևանում։',
      credentials: 'Կրթություն և մասնագիտական վերապատրաստում։',
      patients: 'Կլինիկաների տվյալներ և տեղեկություններ պացիենտների համար։',
      faq: 'Հաճախ տրվող հարցեր և հետվիրահատական խնամք։',
      contact: 'Այցի գրանցում և հարցեր։',
      insights: 'Հրապարակումներ, դասախոսություններ և գիտաժողովներ։',
      bio: 'Կյանքի ուղի և մասնագիտական զարգացում։',
      education: 'Բժշկական կրթություն և վիրաբուժական պատրաստվածություն։',
      experience: 'Կլինիկական և դասավանդման փորձ։',
      service: 'Խորհրդատվություն, բուժում և վերականգնում։',
      implants: 'Բուժման պլանավորում և փուլեր։',
      guide: 'Նախապատրաստում և հետվիրահատական խնամք։',
      gallery: 'Կլինիկական լուսանկարներ՝ բուժումից առաջ և հետո։',
      procedure: 'Բուժման պլանավորում և վերականգնում։',
      publications: 'Դիմածնոտային վիրաբուժության գիտական հրապարակումներ։',
      conferences: 'Գիտական միջոցառումներ և մասնագիտական զարգացում։',
      lectures: 'Գիտակրթական ներկայացումներ և դասախոսություններ։',
      addresses: 'Երևանի կլինիկաների հասցեներն ու կապի տվյալները։',
      'useful-info': 'Բուժման նախապատրաստում և վերականգնում։',
      videos: 'Հարցազրույցներ և հանրային ելույթներ։',
      notes: 'Պացիենտների անձնական գրառումները։'
    }
  }
};
for (const lang of ['en', 'hy']) {
  const t = CONTENT[lang];
  const meta = shareMeta[lang];
  const add = (route, slug, title, description, shareDescription) => {
    const heading = String(title).replace(/\s+/g, ' ');
    const shareHeading = meta.titles[slug.split('/').pop()] || heading;
    pages.push({
      lang, route, path: `${lang}/${slug ? slug + '/' : ''}`, title: heading,
      shareTitle: route === '#home' ? `${meta.siteName} || ${heading}` : `${shareHeading} || ${meta.siteName}`,
      description: String(description || t.heroRole).replace(/\s+/g, ' ').slice(0, 240),
      shareDescription: String(shareDescription || description || t.heroRole).replace(/\s+/g, ' ').slice(0, 240),
      siteName: meta.siteName, locale: meta.locale, imageAlt: meta.imageAlt,
      image: 'images/share-icon.png'
    });
  };
  add('#home', '', homeMeta[lang].title, homeMeta[lang].description, homeMeta[lang].shareDescription);
  for (const [anchor, title] of Object.entries({about:t.approachTitle,services:t.servicesTitle,credentials:t.credentialsTitle,patients:t.forPatientsTitle,faq:t.faqTitle,contact:t.scheduleTitle,insights:t.insightsTitle})) add('#'+anchor, anchor, title, t.heroRole, meta.descriptions[anchor]);
  for (const key of ['bio','education','experience']) add('#/'+key,key,t[key+'Title'],undefined,meta.descriptions[key]);
  add('#/activity','activity',t.insightsTitle,t.insightsBody,meta.descriptions.insights);
  t.services.forEach((s,i)=>add('#/service/'+i,'service/'+i,s.title,s.body,i===2?meta.descriptions.implants:meta.descriptions.service));
  const resources = context.window.RESOURCE_LABELS[lang];
  for (const [key, guide] of Object.entries(context.window.PATIENT_GUIDES)) {
    if (guide.status !== 'published' || !guide[lang]) continue;
    add('#/guide/'+key, 'guide/'+key, guide[lang].title+' — '+resources.guide, guide[lang].subtitle, meta.descriptions.guide);
  }
  for (const [key, gallery] of Object.entries(context.window.PATIENT_GALLERIES)) {
    if (gallery.status !== 'published' || !(gallery.cases || []).some(entry=>entry.before && entry.after && entry[lang])) continue;
    const procedure = gallery.sub ? t.subServices[gallery.sub].title : t.services[gallery.service].title;
    add('#/gallery/'+key, 'gallery/'+key, procedure+' — '+resources.gallery, resources.galleryBody, meta.descriptions.gallery);
  }
  for (const [key,s] of Object.entries(t.subServices)) add('#/sub/'+key,'procedure/'+key,s.title,s.intro,meta.descriptions.procedure);
  for (const [key,s] of Object.entries(t.insightPages)) add('#/insight/'+key,'insight/'+key,s.title,s.intro,meta.descriptions[key]);
  PATIENT_LINKS[lang].filter(p=>p.key!=='faq').forEach(p=>add('#/patients/'+p.key,'patients/'+p.key,p.label,p.key==='videos'?t.videosPage.intro:undefined,meta.descriptions[p.key]));
  LECTURES[lang].forEach(l=>add('#/lecture/'+l.id,'lecture/'+l.id,l.title,l.body,meta.descriptions.lectures));
}
fs.mkdirSync(out,{recursive:true});
for (const dir of ['css','js','fonts','images']) fs.cpSync(dir,path.join(out,dir),{recursive:true});
fs.copyFileSync('favicon.svg',path.join(out,'favicon.svg'));
fs.copyFileSync('CNAME',path.join(out,'CNAME'));
const esc = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const template = fs.readFileSync('index.html','utf8');
function html(p, root=false) {
  const base = root ? './' : '../'.repeat(p.path.split('/').filter(Boolean).length);
  const url = site+(root?'':p.path), canon=canonical+(root?'':p.path);
  const image = site + p.image;
  const tags = `<base href="${base}">\n<link rel="canonical" href="${esc(canon)}">\n<meta name="description" content="${esc(p.description)}">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="${esc(p.siteName)}">\n<meta property="og:title" content="${esc(p.shareTitle)}">\n<meta property="og:description" content="${esc(p.shareDescription)}">\n<meta property="og:url" content="${esc(url)}">\n<meta property="og:image" content="${esc(image)}">\n<meta property="og:image:type" content="image/png">\n<meta property="og:image:width" content="256">\n<meta property="og:image:height" content="256">\n<meta property="og:image:alt" content="${esc(p.imageAlt)}">\n<meta property="og:locale" content="${p.locale}">\n<meta name="twitter:card" content="summary">\n<meta name="twitter:title" content="${esc(p.shareTitle)}">\n<meta name="twitter:description" content="${esc(p.shareDescription)}">\n<meta name="twitter:image" content="${esc(image)}">\n<meta name="twitter:image:alt" content="${esc(p.imageAlt)}">`;
  const reviewMeta = p.draft || isPreview ? '\n<meta name="robots" content="noindex, nofollow">' : '';
  return template.replace('<html lang="en">',`<html lang="${p.lang}" data-page-lang="${root?'':p.lang}">`).replace(/<title>.*?<\/title>/,`<title>${esc(p.shareTitle)}</title>\n${tags}${reviewMeta}`);
}
fs.writeFileSync(path.join(out,'js/share-pages.js'),'window.SHARE_PAGES = '+JSON.stringify(pages)+';\n');
fs.writeFileSync(path.join(out,'index.html'),html(pages.find(p=>p.lang==='hy' && p.route==='#home'),true));
for(const p of pages){const dir=path.join(out,p.path);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'index.html'),html(p));}
// Preserve existing video URLs with the new canonical metadata and client-side route.
for (const lang of ['en', 'hy']) {
  const videoPage = pages.find(p=>p.lang===lang && p.route==='#/patients/videos');
  const legacyDir = path.join(out, lang, 'insight/videos');
  fs.mkdirSync(legacyDir,{recursive:true});
  fs.writeFileSync(path.join(legacyDir,'index.html'),html(videoPage));
}
// Metadata must be readable by crawlers without executing JavaScript.
for(const p of pages){const text=fs.readFileSync(path.join(out,p.path,'index.html'),'utf8');if(!text.includes('content="'+esc(p.shareTitle)+'"')||!text.includes(canonical+p.path))throw Error('Invalid metadata: '+p.path);}
if(new Set(pages.map(p=>p.path)).size!==pages.length)throw Error('Duplicate paths');
console.log(`Built and validated ${pages.length + 1} static HTML pages in ${out}`);

