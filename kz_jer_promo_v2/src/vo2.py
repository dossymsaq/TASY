import json, wave, numpy as np, sys
from piper_tts import PiperVoice, SynthesisConfig
v=PiperVoice.load('voices/kk_KZ-issai-high.onnx')
L=[("Жиырма бес сотық жер!","25 сотық жер!",1.0),
("Қазақстанның Жер кодексінде жеке қосалқы шаруашылық жүргізу үшін жер беру нормалары қарастырылған.","Қазақстанның Жер кодексінде жеке қосалқы шаруашылық жүргізу үшін жер беру нормалары қарастырылған.",0.93),
("Бірақ қандай жерді іздеу керек?","Бірақ қандай жерді іздеу керек?",0.95),
("Қайда өтініш жазасыз?","Қайда өтініш жазасыз?",0.95),
("Қандай құжаттар қажет?","Қандай құжаттар қажет?",0.95),
("Осының барлығын мен тоқсан сегіз беттік электронды кітабымда түсіндірдім.","Осының барлығын мен 98 беттік электронды кітабымда түсіндірдім.",0.95),
("Өз құқығыңызды білгіңіз келсе, кітапты алыңыз!","Өз құқығыңызды білгіңіз келсе, кітапты алыңыз!",0.97)]
out=[]
for i,(sp,disp,ls) in enumerate(L):
    a=np.concatenate([c.audio_int16_array for c in v.synthesize(sp,SynthesisConfig(speaker_id=0,length_scale=ls,noise_scale=0.6,noise_w_scale=0.7))])
    sr=22050
    # trim silence
    nz=np.where(np.abs(a)>600)[0]; a=a[max(0,nz[0]-400):nz[-1]+1500]
    with wave.open(f'vo/l{i+1}.wav','wb') as w: w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes(a.tobytes())
    dur=len(a)/sr
    # proportional word timing by spoken length, mapped onto display words
    sw=sp.split(); dw=disp.split()
    if len(sw)!=len(dw): sw=dw
    n=sum(len(x)+1.5 for x in sw); acc=0; ws=[]
    for s_,d_ in zip(sw,dw):
        s=acc/n*dur; acc+=len(s_)+1.5; ws.append({'w':d_,'s':round(s,3),'e':round(acc/n*dur,3)})
    out.append({'text':disp,'dur':dur,'words':ws}); print(i+1,round(dur,2))
open('vo/timing.js','w').write('window.__TIM='+json.dumps(out,ensure_ascii=False)+';')
