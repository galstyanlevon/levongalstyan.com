import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const languages = process.env.TEST_LANG ? [process.env.TEST_LANG] : ['hy', 'en'];
const widths = process.env.TEST_WIDTH ? [Number(process.env.TEST_WIDTH)] : [1440, 390];
assert.ok(languages.every(lang => ['hy', 'en'].includes(lang)), 'Unsupported TEST_LANG');
assert.ok(widths.every(width => [1440, 390].includes(width)), 'Unsupported TEST_WIDTH');
const root = path.resolve('dist');
const source = { window: {} };
vm.runInNewContext(fs.readFileSync('js/content.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/patient-resources.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/orthognathic-guide.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/ent-guides.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/oral-surgery-guides.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/oral-guide-refinements.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/aesthetic-guides.js', 'utf8'), source);
vm.runInNewContext(fs.readFileSync('js/aesthetic-guides-hy.js', 'utf8'), source);
assert.deepEqual(
  Array.from(source.window.PATIENT_GUIDES.orthognathic.hy.sections.filter(x => /^Այց [1-5]/.test(x.title)), x => x.title.slice(0, 5)),
  ['Այց 1', 'Այց 2', 'Այց 3', 'Այց 4', 'Այց 5']
);
assert.ok(source.window.PATIENT_GUIDES.orthognathic.hy.contacts.includes('հինգ պլանային այց'));
assert.equal(source.window.PATIENT_GUIDES.septoplasty.en.sections.length, 13);
assert.equal(source.window.PATIENT_GUIDES.septoplasty.hy.sections.length, 13);
assert.equal(source.window.PATIENT_GUIDES.fess.en.sections.length, 22);
assert.equal(source.window.PATIENT_GUIDES.fess.hy.sections.length, 22);
assert.ok(source.window.PATIENT_GUIDES.fess.en.sections.some(x => x.blocks.some(b => b.type === 'video')));
assert.ok(source.window.PATIENT_GUIDES.fess.hy.sections.some(x => x.blocks.some(b => b.type === 'video')));
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.otf':'font/otf', '.jpg':'image/jpeg', '.webp':'image/webp', '.png':'image/png' };
const server = http.createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let filename = path.resolve(root, '.' + pathname);
  if (!filename.startsWith(root + path.sep) && filename !== root) { res.writeHead(403).end(); return; }
  if (fs.existsSync(filename) && fs.statSync(filename).isDirectory()) filename = path.join(filename, 'index.html');
  if (!fs.existsSync(filename)) { res.writeHead(404).end(); return; }
  res.setHeader('Content-Type', mime[path.extname(filename)] || 'application/octet-stream');
  fs.createReadStream(filename).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;
const artifacts = 'artifacts/patient-resources';
fs.mkdirSync(artifacts, { recursive:true });
// Wait for the FAQ transition and its final scroll-position correction.
async function settleFaq(page) {
  await page.locator('#faq').evaluate(faq => new Promise(resolve => {
    const duration = parseFloat(getComputedStyle(faq).getPropertyValue('--faq-motion-ms')) || 0;
    setTimeout(resolve, duration + 100);
  }));
}
// Native scrolling from a preceding action can finish on later animation frames.
async function settleScroll(page) {
  await page.evaluate(() => new Promise((resolve, reject) => {
    let last = scrollY, stableSince = performance.now();
    const started = stableSince;
    function sample(now) {
      if (scrollY !== last) { last = scrollY; stableSince = now; }
      if (now - stableSince >= 150) return resolve();
      if (now - started > 3000) return reject(new Error('Scrolling did not settle'));
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
}

let browser;
try {
  browser = await chromium.launch();
  for (const width of widths) {
    for (const lang of languages) {
      const context = await browser.newContext({ viewport:{width, height:1100} });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      // No real messages or external embedded media requests during the checks.
      await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await page.addInitScript(other => { try { localStorage.setItem('galstyan.lang', other); } catch {} }, lang === 'hy' ? 'en' : 'hy');
      await page.goto(base + lang + '/contact/');
      await page.evaluate(() => document.fonts.ready);
      const contact = page.locator('.contact-form');
      await contact.locator('[name="name"]').fill('Technical test');
      await contact.locator('[name="email"]').fill('test@example.invalid');
      await contact.locator('[name="message"]').fill('Test only — Հայերեն\nNo real submission');
      await contact.evaluate(form => { form.dataset.testIdentity = 'original'; });
      await contact.locator('.form-submit').click();
      await contact.locator('.form-error:not([hidden])').waitFor();
      assert.equal(await contact.getAttribute('data-test-identity'), 'original', 'Sending must keep the existing form DOM');
      assert.equal(await contact.locator('[name="message"]').inputValue(), 'Test only — Հայերեն\nNo real submission');
      assert.ok(await contact.locator('.form-fallback').isVisible());
      await settleScroll(page);
      // Translation changes section heights. Keep the same visible block, including form fields.
      for (const selector of ['#about', '#services', '#faq', '.contact-form [name="message"]', '#insights', '.site-footer']) {
        await page.locator(selector).evaluate(node => window.scrollTo({top:node.getBoundingClientRect().top + scrollY - 90,behavior:'instant'}));
        await settleScroll(page);
        const before = await page.locator(selector).evaluate(node => node.getBoundingClientRect().top);
        await page.locator('.lang-btn').click();
        await page.evaluate(() => document.fonts.ready);
        await settleScroll(page);
        const after = await page.locator(selector).evaluate(node => node.getBoundingClientRect().top);
        if (selector === '.site-footer') {
          assert.ok(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY < 2), 'Keep the footer in view at the bottom');
        } else {
          assert.ok(Math.abs(after - before) < 3, `Language switch moved ${selector} by ${after - before}px at ${width}px`);
        }
        assert.equal(await contact.locator('[name="message"]').inputValue(), 'Test only — Հայերեն\nNo real submission');
      }
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      console.log('PASS contact error keeps DOM and language keeps viewport:', lang, width);
      await page.goto(base + lang + '/patients/notes/');
      const elizabeth = page.locator('[data-note-id="elizabeth-2026-' + lang + '"]');
      await elizabeth.waitFor();
      assert.equal(await elizabeth.count(), 1);
      assert.equal(await elizabeth.locator('..').locator('.pn-meta').textContent(), 'Elizabeth · 2026');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({path:`${artifacts}/notes-${lang}-${width}.png`});
      await elizabeth.click();
      assert.equal(await page.locator('.pn-viewer h2').textContent(), 'Elizabeth · 2026');
      await page.locator('.pn-view-body img').evaluate(img => img.decode());
      assert.ok((await page.locator('.pn-view-body img').getAttribute('src')).endsWith('images/patient-notes/elizabeth-2026.jpg'));
      await page.locator('.pn-viewer .pn-actions button').click();
      assert.equal(await page.locator('.pn-view-body.is-zoomed').count(), 1);
      await page.keyboard.press('Escape');
      await page.goto(base + lang + '/service/3/');
      const links = page.locator('.patient-resource-link');
      assert.equal(await links.count(), 1);
      assert.deepEqual(await page.locator('.sections-col .section-block:not(.patient-resource-link) p').allTextContents(), Array.from(source.window.CONTENT[lang].orthognathicSections, x=>x.body));
      assert.equal(await page.locator('.service-body').first().textContent(), source.window.CONTENT[lang].orthognathicIntro);
      assert.equal(await page.locator('.contact-form').count(), 1);
      assert.equal(await links.locator('svg').count(), 0);
      assert.equal(await links.first().getAttribute('href'), null);
      assert.equal(await links.first().locator('h2 a').count(), 0);
      assert.equal(await links.first().locator('p a').textContent(), source.window.RESOURCE_LABELS[lang].guideBody);
      assert.equal(await links.first().locator('p a').getAttribute('href'), base + lang + '/guide/orthognathic/');
      const layout = await page.evaluate(() => {
        const a = document.querySelector('.patient-resource-link');
        const ordinary = document.querySelector('.section-block:not(.patient-resource-link)');
        return { overflow:document.documentElement.scrollWidth > innerWidth, font:getComputedStyle(a.querySelector('h2')).fontSize, originalFont:getComputedStyle(ordinary.querySelector('h2')).fontSize, left:a.getBoundingClientRect().left, originalLeft:ordinary.getBoundingClientRect().left };
      });
      assert.equal(layout.overflow, false); assert.equal(layout.font, layout.originalFont); assert.equal(layout.left, layout.originalLeft);
      await page.locator('.section-block:not(.patient-resource-link)').last().evaluate(e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-90));
      await page.screenshot({path:`${artifacts}/service-${lang}-${width}.png`});
      await links.first().locator('p a').focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(base + lang + '/guide/orthognathic/');
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert.equal(await page.locator('.service-hero .back-link').textContent(), source.window.RESOURCE_LABELS[lang].back);
      assert.equal(await page.locator('.service-hero .back-link').textContent(), lang === 'hy' ? 'Վերադառնալ ծառայության էջին' : 'Back to service');
      assert.equal(await page.locator('.service-hero .service-body').count(), 0);
      assert.equal(await page.locator('.guide-recovery-table tbody tr').count(), 7);
      assert.equal(await page.locator('.guide-section').count(), source.window.PATIENT_GUIDES.orthognathic[lang].sections.length);
      assert.equal(await page.locator('.guide-section-level-1').count(), 3);
      assert.equal(await page.locator('.guide-section-level-2').count(), 13);
      assert.equal(await page.locator('.guide-reference-list li').count(), 5);
      assert.equal(await page.locator('.guide-writing-line').count(), 0);
      assert.equal(await page.locator('.guide-route h2').textContent(), source.window.PATIENT_GUIDES.orthognathic[lang].routeTitle);
      assert.equal(await page.locator('.guide-type-label').textContent(), source.window.RESOURCE_LABELS[lang].guideType);
      assert.equal(await page.locator('.guide-pathway li').count(), 5);
      assert.equal(await page.locator('.guide-pathway-arrow').count(), 4);
      assert.equal(await page.locator('.guide-contents').count(), 0);
      const footerColours = await page.locator('.site-footer').evaluate(e => ({
        heading: getComputedStyle(e.querySelector('.footer-col p')).color,
        link: getComputedStyle(e.querySelector('.footer-col a')).color
      }));
      assert.deepEqual(footerColours, { heading:'rgb(238, 249, 247)', link:'rgb(238, 249, 247)' });
      assert.equal(await page.getByText(source.window.RESOURCE_LABELS[lang].bibliography, { exact:true }).count(), 1);
      if (lang === 'en') assert.equal(source.window.RESOURCE_LABELS[lang].bibliography, 'References');
      assert.equal(await page.locator('.guide-bibliography-list li').count(), 4);
      assert.equal(await page.locator('.guide-bibliography-list a').count(), 2);
      assert.equal(await page.locator('.patient-guide + .section-peach .contact-form').count(), 0);
      const paper = await page.locator('.patient-guide > div').evaluate(e => {
        const s = getComputedStyle(e); return { background:s.backgroundColor, border:s.borderTopWidth, borderColor:s.borderTopColor, radius:s.borderRadius };
      });
      assert.equal(paper.background, 'rgb(250, 250, 250)');
      assert.equal(paper.border, '1px');
      assert.equal(paper.borderColor, 'rgba(39, 42, 60, 0.28)');
      assert.equal(paper.radius, '0px');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({path:`${artifacts}/recovery-${lang}-${width}.png`});
      const other = lang === 'hy' ? 'en' : 'hy';
      await page.locator('.lang-btn').click();
      await page.waitForURL(base + other + '/guide/orthognathic/');
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('lang'), other);
      await page.locator('.service-hero .back-link').click();
      await page.waitForURL(base + other + '/service/3/');
      assert.equal(await page.locator('.patient-resource-link').count(), 1);
      assert.equal((await page.goto(base + other + '/gallery/orthognathic/')).status(), 404);
      for (const entry of [{ service:4, key:'septoplasty' }, { service:5, key:'fess' }]) {
        await page.goto(base + lang + '/service/' + entry.service + '/');
        const resource = page.locator('.patient-resource-link');
        assert.equal(await resource.count(), 1);
        assert.equal(await resource.locator('p a').getAttribute('href'), base + lang + '/guide/' + entry.key + '/');
        assert.equal(await page.locator('.contact-form').count(), 1);
        await resource.locator('p a').click();
        await page.waitForURL(base + lang + '/guide/' + entry.key + '/');
        assert.equal(await page.locator('.guide-section').count(), source.window.PATIENT_GUIDES[entry.key][lang].sections.length);
        assert.equal(await page.locator('.guide-route h2').textContent(), source.window.PATIENT_GUIDES[entry.key][lang].routeTitle);
        assert.equal(await page.locator('.guide-type-label').textContent(), source.window.RESOURCE_LABELS[lang].guideType);
        assert.equal(await page.locator('.service-hero .service-body').count(), 0);
        assert.equal(await page.locator('.guide-pathway li').count(), 5);
        assert.equal(await page.locator('.guide-pathway-arrow').count(), 4);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth), false);
        if (entry.key === 'septoplasty') {
          assert.equal(await page.locator('.guide-recovery-table tbody tr').count(), 4);
          assert.equal(await page.locator('.guide-timeline > div').count(), 7);
        } else {
          assert.equal(await page.locator('.guide-list').count() > 0, true);
          assert.equal(await page.locator('.guide-video iframe').count(), 1);
        }
        assert.equal(await page.getByText(source.window.RESOURCE_LABELS[lang].bibliography, { exact:true }).count(), 1);
        assert.equal(await page.locator('.guide-bibliography-list li').count(), 2);
        assert.equal(await page.locator('.guide-bibliography-list a').count(), 2);
        await page.screenshot({path:`${artifacts}/${entry.key}-${lang}-${width}.png`, fullPage:entry.key === 'septoplasty'});
      }
      await page.goto(base + lang + '/service/2/');
      assert.equal(await page.locator('.patient-resource-link').count(), 1);
      assert.equal(await page.locator('.patient-resource-link p a').getAttribute('href'), base + lang + '/guide/dental-implantation/');
      assert.equal(await page.locator('.service-body').textContent(), source.window.CONTENT[lang].dentalImplantsIntro);
      for (const entry of [{ procedure:'gbr', key:'gbr' }, { procedure:'sinuslifting', key:'sinus-lift' }]) {
        await page.goto(base + lang + '/procedure/' + entry.procedure + '/');
        assert.equal(await page.locator('.patient-resource-link').count(), 1);
        assert.equal(await page.locator('.patient-resource-link p a').getAttribute('href'), base + lang + '/guide/' + entry.key + '/');
        await page.locator('.patient-resource-link p a').click();
        await page.waitForURL(base + lang + '/guide/' + entry.key + '/');
        assert.equal(await page.locator('.guide-section').count(), source.window.PATIENT_GUIDES[entry.key][lang].sections.length);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth), false);
      }
      await page.goto(base + lang + '/service/13/');
      const impacted = source.window.CONTENT[lang].services[13];
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('.service-hero .hero-cta').count(), 0);
      assert.equal(await page.locator('.sections-col + section .contact-form').count(), 1);
      await page.screenshot({path:`${artifacts}/impacted-${lang}-${width}.png`});
      assert.equal(await page.locator('.service-title').textContent(), impacted.title);
      assert.equal(await page.locator('.service-body').textContent(), impacted.intro);
      assert.equal(await page.locator('.sections-col .section-block:not(.patient-resource-link)').count(), impacted.sections.length);
      assert.equal(await page.locator('.contact-form').count(), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.locator('.patient-resource-link a').click();
      await page.waitForURL(base + lang + '/guide/impacted-tooth/');
      assert.equal(await page.locator('.service-hero .back-link').getAttribute('href'), base + lang + '/service/13/');
      const oralReferenceCounts = {
        'tooth-extraction':1,
        'impacted-tooth':2,
        gbr:2,
        'sinus-lift':2,
        'dental-implantation':3
      };
      for (const [key, referenceCount] of Object.entries(oralReferenceCounts)) {
        await page.goto(base + lang + '/guide/' + key + '/');
        assert.equal(await page.locator('.guide-type-label').count(), 1);
        assert.equal(await page.locator('.guide-type-label').textContent(), source.window.RESOURCE_LABELS[lang].guideType);
        assert.equal(await page.getByText(source.window.RESOURCE_LABELS[lang].bibliography, { exact:true }).count(), 1);
        assert.equal(await page.locator('.guide-bibliography-list li').count(), referenceCount);
        assert.equal(await page.locator('.guide-bibliography-list a').count(), referenceCount);
        assert.equal(await page.getByText(lang === 'hy' ? 'Աղբյուրներ' : 'Sources', { exact:true }).count(), 0);
        assert.equal(await page.locator('#guide-evidence-base').count(), 0);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth), false);
      }
      await page.goto(base + lang + '/faq/');
      assert.equal(await page.locator('#faq').count(), 1);
      assert.equal(await page.locator('#patients .patient-links a').count(), 2);
      for (const slug of ['videos', 'notes']) {
        assert.ok(await page.locator('#patients .patient-links a[href="#/patients/' + slug + '"]').isVisible());
      }
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      const bars = await page.locator('#patients .patient-links a').evaluateAll(links => links.map(link => {
        const {left, right, top, bottom} = link.getBoundingClientRect();
        return {left, right, top, bottom, viewport: document.documentElement.clientWidth};
      }));
      assert.ok(bars[1].top > bars[0].bottom, 'Videos and Patient Notes must be stacked with a gap');
      for (const bar of bars) {
        assert.ok(Math.abs(bar.left) < 1 && Math.abs(bar.right - bar.viewport) < 1, 'The entire width of each bar must be clickable');
      }
      await page.screenshot({path:`${artifacts}/faq-${lang}-${width}.png`});
      const faqCategory = page.locator('.faq-head').first();
      await faqCategory.click();
      await settleFaq(page);
      const faqQuestions = page.locator('.faq-sub-list').first().locator('.faq-q');
      const expectedFaqGuides = ['tooth-extraction','dental-implantation','impacted-tooth','sinus-lift','fess','septoplasty','rhinoplasty','blepharoplasty'];
      for (let i = 0; i < expectedFaqGuides.length; i++) {
        const question = faqQuestions.nth(i + 1);
        await question.scrollIntoViewIfNeeded();
        const before = await question.evaluate(node => node.getBoundingClientRect().top);
        await question.click();
        await settleFaq(page);
        const after = await question.evaluate(node => node.getBoundingClientRect().top);
        // Collapsing a preceding answer changes scrollY to hold the clicked question in place.
        // Measure the visible question, retaining the original 1px rounding allowance.
        assert.ok(Math.abs(after - before) <= 1, `FAQ question ${i + 1} moved by ${after - before}px (${lang}, ${width}px)`);
        assert.equal(await page.locator('.faq-answer.open .faq-guide-link').getAttribute('href'), base + lang + '/guide/' + expectedFaqGuides[i] + '/');
      }
      for (const [key, sub, references] of [
        ['rhinoplasty', 'rhinoplasty', 4], ['blepharoplasty', 'blepharoplasty', 4],
        ['otoplasty', 'ottoplasty', 4], ['cheiloplasty', 'cheiloplasty', 2], ['browlift', 'browlift', 4]
      ]) {
        await page.goto(base + lang + '/procedure/' + sub + '/');
        assert.equal(await page.locator('.patient-resource-link').count(), 1);
        assert.equal(await page.locator('.contact-form').count(), 1);
        await page.locator('.patient-resource-link a').click();
        await page.waitForURL(base + lang + '/guide/' + key + '/');
        assert.equal(await page.locator('.guide-section').count(), 12);
        assert.equal(await page.locator('.guide-checklist').count(), 1);
        assert.ok(await page.locator('.guide-checklist li').count() >= 8);
        assert.equal(await page.locator('.guide-bibliography + .guide-checklist').count(), 1);
        assert.equal(await page.locator('.guide-bibliography-list a').count(), references);
        assert.equal(await page.locator('.guide-type-label').count(), 1);
        assert.equal(await page.locator('.patient-guide').innerText().then(text => text.includes('|')), false);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      }
      await page.goto(base + lang + '/service/2/');
      assert.equal(await page.locator('.patient-resource-link').count(), 1);
      const relatedRoutes = {
        'tooth-extraction': ['procedure/digitalimplant/', 'procedure/immediateimplants/', 'service/2/', 'procedure/gbr/'],
        'dental-implantation': ['procedure/digitalimplant/', 'procedure/immediateimplants/', 'procedure/gbr/', 'procedure/sinuslifting/'],
        gbr: ['procedure/digitalimplant/', 'service/2/', 'procedure/mucogingival/'],
        'sinus-lift': ['procedure/digitalimplant/', 'service/2/', 'procedure/gbr/', 'service/5/'],
        'impacted-tooth': ['service/11/', 'service/12/', 'service/2/', 'procedure/gbr/'],
        septoplasty: ['service/4/', 'service/5/', 'procedure/rhinoplasty/'],
        fess: ['service/5/', 'service/4/'],
        orthognathic: ['service/3/', 'service/4/', 'service/6/'],
        rhinoplasty: ['service/2/', 'procedure/blepharoplasty/', 'service/6/', 'service/3/', 'guide/impacted-tooth/'],
        blepharoplasty: ['service/4/', 'service/2/', 'procedure/browlift/', 'service/7/', 'guide/impacted-tooth/'],
        otoplasty: ['service/4/', 'service/2/', 'procedure/rhinoplasty/', 'service/6/', 'guide/impacted-tooth/'],
        cheiloplasty: ['service/2/', 'service/4/', 'service/3/', 'procedure/blepharoplasty/', 'guide/impacted-tooth/'],
        browlift: ['procedure/blepharoplasty/', 'service/4/', 'service/2/', 'procedure/cheiloplasty/', 'guide/impacted-tooth/']
      };
      for (const [key, routes] of Object.entries(relatedRoutes)) {
        const guideUrl = base + lang + '/guide/' + key + '/';
        await page.goto(guideUrl);
        const related = page.locator('.patient-guide + .section');
        const aesthetic = ['rhinoplasty', 'blepharoplasty', 'otoplasty', 'cheiloplasty', 'browlift'].includes(key);
        assert.equal(await related.locator('h2').textContent(), aesthetic ? (lang === 'hy' ? 'Իմ գործունեության այլ ուղղությունները' : 'Other areas of my practice') : source.window.CONTENT[lang].relatedProcedures);
        assert.equal(await related.locator('.tile').count(), routes.length);
        assert.equal(await page.locator('.patient-guide + .section + .section-peach .contact-form').count(), 1);
        assert.equal(await page.locator('.contact-form').count(), 1);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await related.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${artifacts}/related-${key}-${lang}-${width}.png` });
        for (let i = 0; i < routes.length; i++) {
          await page.locator('.patient-guide + .section .tile').nth(i).click();
          await page.waitForURL(base + lang + '/' + routes[i]);
          assert.equal(await page.locator('html').getAttribute('lang'), lang);
          await page.goto(guideUrl);
        }
      }
      assert.deepEqual(errors, []);
      console.log(`PASS ${lang}, ${width}px: source content, layout, keyboard, locale routes, guide contents, recovery, galleries and form presence`);
      await context.close();
    }
  }
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
