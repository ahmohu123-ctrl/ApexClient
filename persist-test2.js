const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UD = '/tmp/apex-ud-test2';
async function runOnce(tag, opts) {
  const proc = spawn('/tmp/ac-push/node_modules/.bin/electron', ['.', '--remote-debugging-port=9222', '--no-sandbox', '--user-data-dir=' + UD],
    { cwd: '/tmp/ac-push', env: Object.assign({}, process.env, { DISPLAY: ':99' }), stdio: ['ignore','pipe','pipe'] });
  let log=''; proc.stdout.on('data',d=>log+=d); proc.stderr.on('data',d=>log+=d);
  let b=null;
  for (let i=0;i<40;i++){ try { b=await puppeteer.connect({browserURL:'http://127.0.0.1:9222',defaultViewport:null}); break; } catch(e){ await sleep(500);} }
  if(!b){ console.log(tag,'NO DEVTOOLS',log.slice(-300)); proc.kill('SIGKILL'); return; }
  const pages=await b.pages(); const p=pages.find(x=>/index\.html/.test(x.url()))||pages[0];
  await p.bringToFront(); await sleep(2500);
  const out={ url:p.url() };
  out.chip=await p.evaluate(()=>{const n=document.getElementById('account-name');return n?n.textContent:null;});
  out.lang=await p.evaluate(()=>document.documentElement.lang);
  out.store=await p.evaluate(()=>localStorage.getItem('apex.launcher.v1'));
  if(opts.type){
    await p.evaluate(()=>{const d=document.getElementById('account-dialog'); if(d) d.hidden=false;});
    await p.evaluate(()=>{const i=document.getElementById('offline-name'); i.value=''; i.focus();});
    await p.type('#offline-name','Ahmed',{delay:30});
    await p.evaluate(()=>document.getElementById('offline-signin').click());
    await sleep(800);
    out.afterSignIn=await p.evaluate(()=>document.getElementById('account-name').textContent);
    await p.evaluate(()=>window.ApexUI.setLanguage('ar'));
    await sleep(500);
    out.langAfter=await p.evaluate(()=>document.documentElement.lang);
  }
  out.storeEnd=await p.evaluate(()=>localStorage.getItem('apex.launcher.v1'));
  await p.screenshot({path:'/downloads/persist-'+tag.replace(/\W+/g,'-')+'.png'});
  await b.disconnect(); await sleep(300); proc.kill('SIGTERM'); await sleep(2500);
  try{proc.kill('SIGKILL');}catch(e){} await sleep(800);
  console.log(tag, JSON.stringify(out));
}
(async()=>{
  fs.rmSync(UD,{recursive:true,force:true});
  await runOnce('RUN1 signin+ar',{type:true});
  await runOnce('RUN2 relaunch',{});
  await runOnce('RUN3 relaunch again',{});
})();
