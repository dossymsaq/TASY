import json, wave, numpy as np
from piper_tts import PiperVoice, SynthesisConfig
v=PiperVoice.load('voices/kk_KZ-issai-high.onnx')
L=[("Бір кітап сатып аласыз, екі пайдалы сайтқа қолжетімділік аласыз!",None,.95),
("Біріншісі — Кей Зет Жер, бос жер іздеуге көмектесетін сайт.","Біріншісі — KZ JER, бос жер іздеуге көмектесетін сайт.",.95),
("Екіншісі — Архитектор, жер учаскесінің сызбасын дайындауға арналған құрал.","Екіншісі — АРХИТЕКТОР, жер учаскесінің сызбасын дайындауға арналған құрал.",.95),
("Оған қоса, дайын өтініштер, шағым үлгісі және жер рәсімдеу бойынша толық нұсқаулық.",None,.95),
("Барлығы бір жинақта!",None,1.0),
("Бағасы — он төрт мың тоғыз жүз тоқсан теңге.","Бағасы — 14 990 теңге.",1.0)]
out=[]
for i,(sp,disp,ls) in enumerate(L):
    disp=disp or sp
    a=np.concatenate([c.audio_int16_array for c in v.synthesize(sp,SynthesisConfig(speaker_id=0,length_scale=ls,noise_scale=0.6,noise_w_scale=0.7))])
    nz=np.where(np.abs(a)>600)[0]; a=a[max(0,nz[0]-400):nz[-1]+1500]; sr=22050
    with wave.open(f'vo/l{i+1}.wav','wb') as w: w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes(a.tobytes())
    dur=len(a)/sr
    sw=[x for x in sp.split() if x!='—']; dw=[];
    for x in disp.split():
        (dw.__setitem__(-1,dw[-1]+' —') if x=='—' else dw.append(x))
    # map display words to spoken weight
    if len(sw)!=len(dw):
        # special: numbers -> give the number display word the weight of extra spoken words
        extra=len(sw)-len(dw); wts=[len(x)+1.5 for x in dw]
        k=[j for j,x in enumerate(dw) if any(ch.isdigit() for ch in x)]
        if k: wts[k[0]]+=sum(len(x)+1.5 for x in sw[k[0]:k[0]+extra+1])-wts[k[0]]
    else: wts=[len(x)+1.5 for x in sw]
    n=sum(wts); acc=0; ws=[]
    for d_,wt in zip(dw,wts):
        s=acc/n*dur; acc+=wt; ws.append({'w':d_,'s':round(s,3),'e':round(acc/n*dur,3)})
    # keep the dash visually attached to previous word
    out.append({'text':disp,'dur':dur,'words':ws}); print(i+1,round(dur,2))
open('vo/timing.js','w').write('window.__TIM='+json.dumps(out,ensure_ascii=False)+';')
