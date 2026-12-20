const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({width:1280,height:720});
  await p.setContent(`<style>
  .ax-modlist { overflow-y:auto; height:200px; padding-bottom:26px !important; -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), rgba(0,0,0,0)); mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), rgba(0,0,0,0)); }
  .row{height:44px;background:#2a2a36;margin:6px;color:#fff;font:12px sans-serif}
  #mods-search,#dm-sort-select{height:32px !important}
  </style>
  <div class="ax-modlist" id="l">${Array.from({length:12}).map((_,i)=>'<div class="row">row '+(i+1)+'</div>').join('')}</div>
  <input id="mods-search"><select id="dm-sort-select"><option>Most Downloaded</option></select>`);
  const st = await p.evaluate(()=>{
    const e=document.getElementById('l'); const c=getComputedStyle(e);
    const s=document.getElementById('mods-search').getBoundingClientRect().height;
    const q=document.getElementById('dm-sort-select').getBoundingClientRect().height;
    return {paddingBottom:c.paddingBottom, mask:(c.maskImage||c.webkitMaskImage||'').slice(0,60), search:s, sort:q};
  });
  console.log(JSON.stringify(st));
  await p.screenshot({path:'/downloads/css-list-fade.png'});
  await b.close();
})();
