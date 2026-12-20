const puppeteer = require('puppeteer-core');
const stub = `
window.apexDesktop = {
  info: () => Promise.resolve({ok:true}), appVersion: () => Promise.resolve({ok:true, version:'1.6.2'}),
  versionsList: () => Promise.resolve({ok:true, versions:[{id:'26.4.1',type:'release'},{id:'26.3',type:'release'},{id:'1.21.11',type:'release'}]}),
  installedVersions: () => Promise.resolve({ok:true, versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})}, auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})}, prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}}, onProgress:()=>{}, onLog:()=>{}, onNotice:()=>{}, launch:()=>Promise.resolve({ok:true}),
  mods:{ list:()=>Promise.resolve({ok:true,mods:[]}), projects:()=>Promise.resolve({ok:true,projects:[]}), perfStatus:()=>Promise.resolve({ok:true}) }
};
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1344, height: 756, deviceScaleFactor: 1920/1344 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type()==='error') errs.push('console:'+m.text().slice(0,120)); });
  await p.evaluateOnNewDocument(stub);
  await p.goto('file:///tmp/apexclient/index.html?screen=download-mods&v=90', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1500));
  await p.click('#mods-search');
  await p.type('#mods-search', 'sodium', { delay: 60 });
  await new Promise(r => setTimeout(r, 4000));
  const n = await p.$$eval('#dm-grid .mc', els => els.length);
  const html = await p.$eval('#dm-grid', el => el.innerHTML.slice(0, 200));
  await p.screenshot({ path: '/downloads/shots/ui-download-mods.png' });
  console.log(JSON.stringify({ n, html: html.slice(0,120), errs: errs.slice(0,3) }));
  await b.close();
})();
