/* Static share pages keep legacy hash navigation and relative assets working. */
(function () {
  'use strict';
  var pages = window.SHARE_PAGES || [];
  var root = new URL('.', document.baseURI);
  window.currentSharePage = function () {
    var pathname = location.pathname.replace(/\/insight\/videos\/$/, "/patients/videos/");
    return pages.find(function (p) { return new URL(p.path, root).pathname === pathname; });
  };
  window.syncSharePage = function (lang, route) {
    route = route || location.hash || (window.currentSharePage() || {}).route || '#home';
    if (route === '#/patients/faq') route = '#faq';
    if (route === '#/insight/videos') route = '#/patients/videos';
    var page = pages.find(function (p) { return p.lang === lang && p.route === route; });
    if (!page) return;
    var url = new URL(page.path, root);
    if (route.indexOf('#/') !== 0 && route !== '#home') url.hash = route;
    history.replaceState(null, '', url.href);
    document.documentElement.lang = lang;
    document.title = page.shareTitle;
    var canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = 'https://www.levongalstyan.com/' + page.path;
    var image = new URL(page.image, root).href;
    [
      ['description',page.description],
      ['og:site_name',page.siteName],['og:title',page.shareTitle],
      ['og:description',page.shareDescription],['og:url',url.origin+url.pathname],
      ['og:image',image],['og:image:type','image/png'],
      ['og:image:width','256'],['og:image:height','256'],
      ['og:image:alt',page.imageAlt],['og:locale',page.locale],
      ['twitter:card','summary'],['twitter:title',page.shareTitle],
      ['twitter:description',page.shareDescription],['twitter:image',image],
      ['twitter:image:alt',page.imageAlt]
    ].forEach(function (item) {
      var node = document.querySelector('meta[property="'+item[0]+'"],meta[name="'+item[0]+'"]');
      if (node) node.content = item[1];
    });
    if (window.SiteAnalytics) window.SiteAnalytics.pageView();
  };
  // A base URL fixes assets on deep pages; intercept hash links so navigation stays local.
  document.addEventListener('click', function (event) {
    var a = event.target.closest('a[href^="#"]');
    if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    location.hash = a.getAttribute('href');
  });
})();

