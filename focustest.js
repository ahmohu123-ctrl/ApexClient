const puppeteer = require('puppeteer-core');
function stub(scanResult) { return `
window.apexDesktop = {
  info:()=>Promise.resolve({ok:true,gameDir:'/tmp/x',platform:'win32',versions:{},totalMemoryMb:8192}),
  appVersion:()=>Promise.resolve({ok:true,version:'1.6.8'}),
  versionsList:()=>Promise.resolve({ok:true,versions:[{id:'26.4.1',type:'release'}],latest:{release:'26.4.1'}}),
  installedVersions:()=>Promise.resolve({ok:true,versions:['26.4.1']}),
  java:{detect:()=>Promise.resolve({ok:true,major:21})},auth:{status:()=>Promise.resolve({ok:true}),onEvent:()=>{}},
  update:{check:()=>Promise.resolve({ok:true})},prefs:{get:()=>Promise.resolve({ok:true,prefs:{}}),set:()=>Promise.resolve({ok:true})},
  log:{note:()=>{}},onProgress:()=>{},onLog:()=>{},onNotice:()=>{},launch:()=>Promise.resolve({ok:true}),
  focus:{scan:()=>Promise.resolve(${JSON.stringify(scanResult)}),close:()=>Promise.resolve({ok:true})},
  mods:{list:()=>Promise.resolve({ok:true,mods:[]}),projects:()=>Promise.resolve({ok:true,projects:[]}),perfStatus:()=>Promise.resolve({ok:true})}
};`; }
const cases = [
  ['three', {ok:true, method:'powershell', totalMb:9200, apps:[
    {name:'chrome.exe', title:'Chrome', ramMb:3100, processes:12},
    {name:'discord.exe', title:'Discord', ramMb:820, processes:4},
    {name:'spotify.exe', title:'Spotify', ramMb:410, processes:3}]}],
  ['empty', {ok:true, method:'powershell', totalMb:0, apps:[]}],
  ['unsupported', {ok:false, unsupported:true, reason:'process list needs Windows', apps:[], totalMb:0}]
];
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--hide-scrollbars']});
  for (const [name, res] of cases) {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({width:1280,height:720});
    await p.evaluateOnNewDocument(stub(res));
    await p.goto('file:///tmp/ac-push/index.html?v=f-' + name, {waitUntil:'networkidle0'});
    await new Promise(r=>setTimeout(r,700));
    const info = await p.evaluate(async () => {
      if (!window.ApexFocus) return {error:'no ApexFocus'};
      await window.ApexFocus.open();
      await new Promise(r=>setTimeout(r,500));
      const layer = document.getElementById('focus-layer');
      const rows = Array.from(document.querySelectorAll('.focus-row')).map(e=>e.textContent.replace(/\s+/g,' ').trim().slice(0,70));
      const note = document.querySelector('.focus-note, #focus-note');
      const empty = document.querySelector('.focus-empty, #focus-empty');
      return {open: layer && !layer.hidden, rows: rows, note: note?note.textContent.trim().slice(0,120):null, empty: empty?empty.textContent.replace(/\s+/g,' ').trim().slice(0,140):null};
    });
    console.log(name, JSON.stringify(info));
    await p.screenshot({path:'/downloads/focus-' + name + '.png'});
    await p.close(); await ctx.close();
  }
  await b.close();
})();
