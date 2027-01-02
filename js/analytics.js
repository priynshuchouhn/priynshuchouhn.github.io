/* Google Analytics with consent, matching the study guides on this site.
   Visitors in Europe are asked first. Elsewhere it is on by default and can be
   switched off from "Analytics choices" in the footer. It never runs on
   localhost or from a file opened from disk. */
(function () {
  'use strict';
  var TAG_ID = 'GTM-TQP64W46';   // the same Google tag as the study guides (property G-2EKRGJ7MEV)
  var KEY = 'dsa-analytics';     // "yes" or "no"; shared with the study guides, so one answer covers the whole site
  var live = location.protocol === 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  // EU, EEA, UK and Switzerland by clock setting. An unknown timezone is asked too.
  var mustAsk = !tz || /^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)|Asia\/(Nicosia|Famagusta)|Arctic\/|Indian\/(Reunion|Mayotte)|America\/(Cayenne|Guadeloupe|Martinique|Marigot|St_Barthelemy))/.test(tz);

  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }

  var running = false;
  function start() {
    if (!live) return;
    if (running) { window.gtag('consent', 'update', { analytics_storage: 'granted' }); return; }
    running = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.gtag('js', new Date());
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + TAG_ID;
    document.head.appendChild(s);
  }
  // A loaded script cannot be unloaded, so tell it to stop. Nothing loads from the next visit.
  function stop() { if (running) window.gtag('consent', 'update', { analytics_storage: 'denied' }); }

  if (saved() === 'yes' || (saved() !== 'no' && !mustAsk)) start();

  var bar = null;
  function choose(yes) {
    try { localStorage.setItem(KEY, yes ? 'yes' : 'no'); } catch (e) {}
    if (yes) start(); else stop();
    bar.hidden = true;
  }
  function ask() {
    if (!bar) {
      bar = document.createElement('section');
      bar.className = 'consent';
      bar.setAttribute('aria-label', 'Analytics choice');
      bar.innerHTML = '<p>Can I count your visit? This site uses Google Analytics. The study guides also use Microsoft Clarity (clicks and scrolling).</p>' +
        '<div><button type="button" data-consent="no">No</button><button type="button" data-consent="yes">Okay</button></div>';
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('[data-consent]');
        if (b) choose(b.getAttribute('data-consent') === 'yes');
      });
      document.body.appendChild(bar);
    }
    bar.hidden = false;
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-analytics-choices]')) ask();
  });
  // Deferred, so the document is already parsed here.
  if (live && mustAsk && !saved()) ask();
})();
