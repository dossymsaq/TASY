import numpy as np, wave
SR=44100; DUR=31; t=np.arange(int(SR*DUR))/SR; out=np.zeros((len(t),2))
def n2f(n): return 440*2**((n-69)/12)
# D - A/C# - Bm - G  (warm I-V-vi-IV), 4 beats each at 72 bpm
beat=60/72; bar=4*beat
chords=[[50,62,66,69],[49,61,64,69],[47,62,66,71],[43,62,67,71]]
rng=np.random.default_rng(1)
def add(start,f,dur,amp,kind,pan=0.0):
    i0=int(start*SR); n=int(dur*SR); 
    if i0>=len(t): return
    n=min(n,len(t)-i0); tt=np.arange(n)/SR
    if kind=="piano":
        env=np.exp(-tt*2.2)*np.minimum(1,tt/0.008)
        s=(np.sin(2*np.pi*f*tt)+0.35*np.sin(4*np.pi*f*tt)*np.exp(-tt*3)+0.12*np.sin(6*np.pi*f*tt)*np.exp(-tt*5))
    elif kind=="pad":
        env=np.minimum(1,tt/1.2)*np.minimum(1,(dur-tt)/1.0)
        s=sum(np.sin(2*np.pi*f*(1+d)*tt+p) for d,p in [(0,0),(0.003,1),(-0.003,2)])/3
    else: # bass
        env=np.minimum(1,tt/0.02)*np.exp(-tt*0.8)
        s=np.sin(2*np.pi*f*tt)
    s=s*env*amp; out[i0:i0+n,0]+=s*(1-pan)/1; out[i0:i0+n,1]+=s*(1+pan)/1
k=0; start=0
while start<DUR:
    c=chords[k%4]
    for n in c[1:]: add(start,n2f(n),bar+0.3,0.05,"pad",rng.uniform(-.4,.4))
    add(start,n2f(c[0]-12),bar,0.16,"bass")
    arp=[c[1]+12,c[2]+12,c[3]+12,c[2]+12,c[1]+24,c[3]+12,c[2]+12,c[3]+12]
    for j,n in enumerate(arp):
        add(start+j*beat/2,n2f(n),2.5,0.06 if j%2 else 0.08,"piano",0.5*np.sin(j))
    k+=1; start+=bar
# simple reverb: multi-tap feedback delays
rev=np.zeros_like(out)
for d,g in [(0.031,.5),(0.047,.45),(0.071,.4),(0.113,.33),(0.167,.25),(0.241,.18),(0.353,.12)]:
    s=int(d*SR); rev[s:]+=out[:-s]*g
mix=out+0.6*rev
fade=np.ones(len(t)); fi=int(1.5*SR); fo=int(3*SR); fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade[:,None]; mix/=np.abs(mix).max()*1.12
w=wave.open("music.wav","wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype(np.int16).tobytes()); w.close()
