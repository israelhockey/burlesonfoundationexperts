// Lead form: posts to the owner's Google Apps Script, which logs the lead in a Google Sheet and emails it.
var LEADS_ENDPOINT = 'https://dcejfylwmcifildldner.supabase.co/functions/v1/lead-intake';
var FORM_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwBmU7CPz_SCz7x6-5CgQJb7eDirKDFG7YolAlUm2JEl94pa9mrTHFGoAwmSBhuV3bg/exec';
document.querySelectorAll('form.lead').forEach(function (f) {
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = f.querySelector('.formmsg');
    var btn = f.querySelector('button');
    if (f.querySelector('[name=_honey]') && f.querySelector('[name=_honey]').value) { return; }
    var data = {};
    new FormData(f).forEach(function (v, k) { if (k !== '_honey') { data[k] = v; } });
    data.page = location.pathname;
    data.site = location.hostname;
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) { ctrl.abort(); } }, 20000);
    var opts = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data), signal: ctrl ? ctrl.signal : undefined };
    var ok = function (r) { if (!r.ok) { throw new Error('send failed'); } return r.json().then(function (j) { if (!j || j.success !== true) { throw new Error('send failed'); } return j; }); };
    // Send to the operations dashboard and the Google Sheet backup; succeed if either one works.
    Promise.allSettled([fetch(LEADS_ENDPOINT, opts).then(ok), fetch(FORM_ENDPOINT, opts).then(ok)])
      .then(function (rs) { clearTimeout(timer); if (!rs.some(function (x) { return x.status === 'fulfilled'; })) { throw new Error('send failed'); } return { success: true }; })
      .then(function (res) {
        if (!res || res.success !== true) { throw new Error('send failed'); }
        if (msg) { msg.style.display = 'block'; }
        f.querySelectorAll('input,select,textarea,button').forEach(function (el) { el.disabled = true; });
        if (btn) { btn.textContent = 'Request sent'; }
        if (window.gtag) { gtag('event', 'generate_lead', { method: 'form', page_path: location.pathname }); }
      })
      .catch(function () {
        clearTimeout(timer);
        if (btn) { btn.disabled = false; btn.textContent = 'Request my free inspection'; }
        alert('Sorry, the form could not be sent. Please call us instead.');
      });
  });
});

// Foundation risk checker
var ZIPS = {
  '76028': { town: 'Burleson', soil: 'Ponder / Lott clay', lep: 7.5, clay: 42.5, pre1990: 33.2, new2010: 28.5, median: 2002 },
  '76036': { town: 'Crowley', soil: 'Bolar clay loam', lep: 4.5, clay: 30, pre1990: 25.5, new2010: 39.2, median: 2006 },
  '76058': { town: 'Joshua', soil: 'Crosstell (clay subsoil)', lep: 9.6, clay: 51, pre1990: 32.8, new2010: 28.5, median: 1998 },
  '76031': { town: 'Cleburne (north)', soil: 'Ponder clay', lep: 7.5, clay: 42.5, pre1990: 57.0, new2010: 17.5, median: 1986 },
  '76033': { town: 'Cleburne (south)', soil: 'Ponder clay', lep: 7.5, clay: 42.5, pre1990: 55.0, new2010: 14.6, median: 1987 },
  '76063': { town: 'Mansfield', soil: 'Houston Black clay', lep: 17, clay: 55, pre1990: 20.3, new2010: 26.6, median: 2004 },
  '76009': { town: 'Alvarado', soil: 'Heiden clay', lep: 12.2, clay: 50, pre1990: 38.6, new2010: 20.8, median: 1998 },
  '76084': { town: 'Venus', soil: 'Houston Black clay', lep: 12, clay: 54, pre1990: 17.9, new2010: 48.7, median: 2009 },
  '76140': { town: 'Everman / Forest Hill', soil: 'Ponder clay', lep: 7.5, clay: 42.5, pre1990: 53.4, new2010: 19.7, median: 1987 },
  '76134': { town: 'South Fort Worth', soil: 'Sanger clay', lep: 9.1, clay: 48, pre1990: 64.8, new2010: 10.3, median: 1982 },
  '76059': { town: 'Keene', soil: 'Gasil sandy loam', lep: 1.8, clay: 25, pre1990: null, new2010: null, median: null }
};
function lepClass(l) { return l < 3 ? 'low' : l < 6 ? 'moderate' : l < 9 ? 'high' : 'very high'; }
var chk = document.getElementById('checker');
if (chk) {
  chk.addEventListener('submit', function (e) {
    e.preventDefault();
    var z = ZIPS[chk.zip.value];
    var age = chk.age.value, type = chk.type.value;
    var signs = chk.querySelectorAll('input[name=sign]:checked').length;
    var score = Math.min(40, z.lep * 4.2);                       // soil: up to 40
    score += { old: 22, mid: 14, new: 8 }[age];                  // home age: up to 22
    score += type === 'pier' ? 6 : 0;                            // pier and beam settles differently
    score += chk.trees.checked ? 7 : 0;                          // large trees near the house
    score += chk.water.checked ? 7 : 0;                          // pooling water or poor drainage
    score += Math.min(3, signs) * 8;                             // visible warning signs: up to 24
    score = Math.round(Math.min(100, score));
    var level = score < 35 ? 'Lower' : score < 60 ? 'Moderate' : 'Elevated';
    var out = document.getElementById('result');
    var areaLine = z.pre1990 !== null
      ? 'In ZIP ' + chk.zip.value + ', the median home was built in ' + z.median + ' and ' + z.pre1990 + '% of homes predate 1990 (U.S. Census, ACS 2024 5-year).'
      : 'Census home-age data is not published for this ZIP.';
    var advice = signs > 0
      ? 'Because you are already seeing warning signs, a free on-site inspection is the sensible next step. Movement is easier and cheaper to fix early.'
      : (level === 'Elevated' ? 'No visible signs yet, but your soil and home profile put you in a higher-risk group. Watering the foundation evenly in summer and keeping gutters clear helps.' : 'Your profile looks lower-risk. Walk the house twice a year, especially after a dry August, and look for new cracks or sticking doors.');
    out.innerHTML = '<b style="font-size:20px;color:#12263F">' + level + ' risk: ' + score + '/100</b>' +
      '<div class="meter"><i style="left:calc(' + score + '% - 2px)"></i></div>' +
      '<p>Soil near ' + z.town + ': <b>' + z.soil + '</b>, shrink-swell rated <b>' + lepClass(z.lep) + '</b> (linear extensibility ' + z.lep + '%, about ' + z.clay + '% clay; USDA soil survey).</p>' +
      '<p>' + areaLine + '</p><p>' + advice + '</p>' +
      '<p><a class="btn" href="tel:+14697799037">Call (469) 779-9037</a> <a class="btn ghost" href="foundation-inspection.html">Book a free inspection</a></p>' +
      '<p style="font-size:13px;color:#52606D">This is a general estimate from public soil and housing data plus your answers. Soil can change from lot to lot, and only an on-site inspection can confirm foundation movement.</p>';
    out.style.display = 'block';
  });
}

// Track taps on any call button or phone link as a lead event in Google Analytics
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href^="tel:"]');
  if (a && window.gtag) { gtag('event', 'phone_call_click', { link_text: (a.textContent || '').trim().slice(0, 60), page_path: location.pathname }); }
});
