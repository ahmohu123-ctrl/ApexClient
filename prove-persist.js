const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  await new Promise((r) => setTimeout(r, 1500));
  const out = await p.evaluate(async () => {
    const before = window.ApexProfile.list().map((x) => x.id);
    document.getElementById('new-profile').click();
    document.getElementById('profile-name').value = 'Cannot Save';
    const ver = document.getElementById('profile-version');
    if (ver && !ver.options.length) ver.innerHTML = '<option value="26.4.1">26.4.1</option>';
    if (ver) ver.value = '26.4.1';
    const ld = document.getElementById('profile-loader');
    if (ld) ld.value = 'fabric';
    document.getElementById('profile-save').click();
    await new Promise((r) => setTimeout(r, 2500));
    const errEl = document.getElementById('profile-error');
    const dlg = document.getElementById('profile-dialog');
    return {
      before,
      after: window.ApexProfile.list().map((x) => x.id),
      errorShown: errEl ? { hidden: errEl.hidden, text: errEl.textContent } : null,
      dialogStillOpen: dlg ? !dlg.hidden : null
    };
  });
  console.log('PERSIST ' + JSON.stringify(out));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
