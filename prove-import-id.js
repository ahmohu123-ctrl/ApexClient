const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find((x) => x.url().includes('index.html')) || pages[0];
  p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
  // make the first prefs read slow, so the import runs before the list arrives
  await p.evaluateOnNewDocument(() => {
    const iv = setInterval(() => {
      if (window.apexDesktop && window.apexDesktop.prefs && !window.__slow) {
        window.__slow = true;
        const orig = window.apexDesktop.prefs.get;
        window.apexDesktop.prefs.get = function () { return new Promise((res, rej) => setTimeout(() => { orig().then(res, rej); }, 9000)); };
        clearInterval(iv);
      }
    }, 0);
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  // import immediately: the profile list has not arrived yet
  const imp = await p.evaluate(async () => {
    const start = Date.now();
    while (!window.ApexProfileImport && Date.now() - start < 5000) await new Promise((r) => setTimeout(r, 10));
    const inMemory = window.ApexProfile ? window.ApexProfile.list().length : -1;
    await window.ApexProfileImport({ id: 'imported-one', name: 'Imported One', version: '1.21.1', loader: 'fabric', createdAt: 3 });
    return { inMemoryAtImport: inMemory, afterImport: window.ApexProfile.list().map((x) => x.id) };
  });
  console.log('IMPORT ' + JSON.stringify(imp));
  await new Promise((r) => setTimeout(r, 12000));
  const afterLoad = await p.evaluate(() => window.ApexProfile.list().map((x) => x.id));
  console.log('AFTER-LOAD ' + JSON.stringify(afterLoad));
  // two profiles with the same name
  async function make(name, version) {
    await p.evaluate((n, v) => {
      document.getElementById('new-profile').click();
      document.getElementById('profile-name').value = n;
      const ver = document.getElementById('profile-version');
      if (ver && !ver.options.length) { ver.innerHTML = '<option value="' + v + '">' + v + '</option>'; }
      ver.value = v;
      const ld = document.getElementById('profile-loader');
      if (ld) ld.value = 'fabric';
      document.getElementById('profile-save').click();
    }, name, version);
    await new Promise((r) => setTimeout(r, 2500));
  }
  await make('Same Name', '26.4.1');
  await make('Same Name', '26.4.1');
  const ids = await p.evaluate(() => window.ApexProfile.list().map((x) => ({ id: x.id, name: x.name })));
  console.log('SAME-NAME ' + JSON.stringify(ids));
  await b.disconnect();
})().catch((e) => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
