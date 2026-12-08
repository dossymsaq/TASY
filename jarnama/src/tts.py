import json, subprocess, wave, numpy as np, sys
S=json.load(open('script.json')); M='../tts/kk_KZ-issai-high.onnx'
GAP=0.22; START=0.35
for k,v in S.items():
    t=START; cues=[]; parts=[]
    sr=22050
    parts.append(np.zeros(int(sr*START),np.int16))
    for i,(say,cap) in enumerate(v['segs']):
        f=f'{k}_{i}.wav'
        subprocess.run(['python3','-m','piper','-m',M,'-s',str(v['voice']),'--length-scale',str(v['ls']),'-f',f],input=say.encode(),check=True,capture_output=True)
        w=wave.open(f); x=np.frombuffer(w.readframes(w.getnframes()),np.int16)
        # trim silence
        nz=np.where(np.abs(x)>300)[0]; x=x[max(0,nz[0]-200):nz[-1]+400]
        d=len(x)/sr; cues.append({'t':round(t,3),'d':round(d,3),'cap':cap}); parts.append(x); parts.append(np.zeros(int(sr*GAP),np.int16)); t+=d+GAP
    y=np.concatenate(parts)
    with wave.open(f'{k}_vo.wav','wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.tobytes())
    json.dump(cues,open(f'{k}_cues.json','w'),ensure_ascii=False)
    print(k, round(t,2), [c['t'] for c in cues])
