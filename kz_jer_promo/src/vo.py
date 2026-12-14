import json, wave, numpy as np, sys
from piper_tts import PiperVoice, SynthesisConfig
W=sys.argv[1]
v=PiperVoice.load(f'{W}/voices/kk_KZ-issai-high.onnx')
cfg=SynthesisConfig(speaker_id=0, length_scale=1.0, noise_scale=0.6, noise_w_scale=0.7)
lines=[l.strip() for l in open(f'{W}/vo/lines.txt') if l.strip()]
out=[]
for i,l in enumerate(lines):
    chunks=list(v.synthesize(l,cfg,include_alignments=True))
    audio=np.concatenate([c.audio_int16_array for c in chunks]); sr=chunks[0].sample_rate
    with wave.open(f'{W}/vo/l{i+1}.wav','wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(audio.tobytes())
    al=[]; 
    t=0
    for c in chunks:
        for a in (c.phoneme_alignments or []):
            al.append((a.phoneme, t/sr, (t+a.num_samples)/sr)); t+=a.num_samples
    words=l.split()
    # group phonemes by space
    groups=[[]]
    for ph,s,e in al:
        if ph==' ':
            if groups[-1]: groups.append([])
        elif ph in ('^','$','_'): continue
        else: groups[-1].append((s,e))
    groups=[g for g in groups if g]
    print(i+1,len(words),len(groups),round(len(audio)/sr,2), file=sys.stderr)
    if len(groups)==len(words):
        wt=[(w_,g[0][0],g[-1][1]) for w_,g in zip(words,groups)]
    else:
        tot=len(audio)/sr; n=sum(len(x) for x in words); acc=0; wt=[]
        for w_ in words: s=acc/n*tot; acc+=len(w_); wt.append((w_,s,acc/n*tot))
    out.append({'text':l,'dur':len(audio)/sr,'words':[{'w':a,'s':round(b,3),'e':round(c,3)} for a,b,c in wt]})
json.dump(out,open(f'{W}/vo/timing.json','w'),ensure_ascii=False,indent=1)
