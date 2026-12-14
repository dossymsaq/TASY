const {chromium}=require('playwright');
const [,,W,mode,a,b]=process.argv;
(async()=>{
 const br=await chromium.launch({args:['--disable-web-security','--allow-file-access-from-files']});
 const pg=await br.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:+(process.env.DPR||1)});
 pg.on('console',m=>console.log('console:',m.text())); pg.on('pageerror',e=>console.log('ERR',e.message));
 await pg.goto('file://'+W+'/index.html'); await pg.waitForFunction('window.READY===true');
 await pg.waitForTimeout(500);
 if(mode==='test'){ for(const t of a.split(',')){ await pg.evaluate(([t])=>render(t,1),[+t]); await pg.screenshot({path:`${W}/test/t_${t}.jpg`,quality:80,type:'jpeg'});} }
 else { const fps=30; for(let f=+a; f<+b; f++){ await pg.evaluate(([t,f])=>render(t,f),[f/fps,f]); await pg.screenshot({path:`${W}/frames/f${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:94}); if(f%100==0)console.log('frame',f);} }
 await br.close();
})();
