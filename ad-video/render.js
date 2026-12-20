const {chromium}=require('playwright');const {spawn}=require('child_process');
(async()=>{const FPS=30,DUR=30;const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+__dirname+'/scene.html');await p.waitForTimeout(500);
const ff=spawn('ffmpeg',['-y','-f','image2pipe','-framerate',FPS,'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','18','silent.mp4'],{stdio:['pipe','ignore','inherit']});
for(let f=0;f<FPS*DUR;f++){await p.evaluate(t=>render(t),f/FPS);const buf=await p.screenshot({type:'jpeg',quality:92});ff.stdin.write(buf);}
ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();})();
