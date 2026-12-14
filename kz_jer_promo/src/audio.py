import numpy as np, wave, sys
from scipy.signal import butter, sosfilt
W=sys.argv[1]; SR=44100; DUR=40.0; N=int(SR*DUR)
rng=np.random.default_rng(7)
L=np.zeros(N); R=np.zeros(N)
def add(sig,t,gain=1.0,pan=0.0):
    i=int(t*SR); j=min(N,i+len(sig)); s=sig[:j-i]*gain
    L[i:j]+=s*np.sqrt((1-pan)/2)*1.41; R[i:j]+=s*np.sqrt((1+pan)/2)*1.41
def env(n,a,r,sus=None):
    e=np.ones(n); ai=int(a*SR); ri=int(r*SR)
    if ai: e[:ai]=np.linspace(0,1,ai)
    if ri: e[-ri:]*=np.linspace(1,0,ri)
    return e
def lp(x,fc,order=2): return sosfilt(butter(order,fc,'low',fs=SR,output='sos'),x)
def hp(x,fc,order=2): return sosfilt(butter(order,fc,'high',fs=SR,output='sos'),x)
def bp(x,lo,hi): return sosfilt(butter(2,[lo,hi],'band',fs=SR,output='sos'),x)
def saw(f,n,ph=0):
    t=np.arange(n)/SR; return 2*((t*f+ph)%1)-1
def mtof(m): return 440*2**((m-69)/12)
# --- pad: Dm Bb F C, 4.8s each
prog=[[50,53,57,62],[46,50,53,58],[41,48,53,57],[48,52,55,60]]
seg=4.8
for k in range(int(DUR/seg)+1):
    t0=k*seg; ch=prog[k%4]; n=int((seg+1.2)*SR)
    for m in ch:
        f=mtof(m); s=sum(saw(f*d,n,rng.random()) for d in (0.997,1.0,1.004))/3
        cut=900 if t0<13 else 1600 if t0<31 else 2200
        s=lp(s,cut)*env(n,1.2,1.4)
        add(s,t0,0.055,pan=rng.uniform(-.5,.5))
# --- sub bass pulse (8ths) from 7s
beat=0.6
t=7.0
while t<38.4:
    k=int(t//seg); root=prog[k%4][0]-12
    n=int(0.28*SR); tt=np.arange(n)/SR
    s=np.sin(2*np.pi*mtof(root)*tt)*np.exp(-tt*7)+0.3*np.sin(2*np.pi*mtof(root)*2*tt)*np.exp(-tt*12)
    add(lp(s,400),t,0.22 if t>13 else 0.14)
    t+=beat/2
# --- kick
def kick():
    n=int(0.5*SR); tt=np.arange(n)/SR; f=45+110*np.exp(-tt*28)
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt*6)
def hat(dec=40):
    n=int(0.12*SR); tt=np.arange(n)/SR; return hp(rng.standard_normal(n),7000)*np.exp(-tt*dec)
t=13.0
while t<38.4:
    if not (24.4<=t<25.0 or 30.4<=t<31.0): add(kick(),t,0.55)
    add(hat(),t+beat/2,0.05,pan=0.3)
    if t>=25: add(hat(80),t+beat/4,0.025,pan=-0.3); add(hat(80),t+3*beat/4,0.025,pan=-0.3)
    t+=beat
# heartbeat kicks in scene 1/2
for t in [0.3,1.9,3.5,5.2,7.0,8.2,9.4,10.2,11.2,12.2]: add(kick(),t,0.5)
# --- impacts
def impact(dur=2.5):
    n=int(dur*SR); tt=np.arange(n)/SR
    boom=np.sin(2*np.pi*np.cumsum(38+60*np.exp(-tt*10))/SR)*np.exp(-tt*2.2)
    nz=lp(rng.standard_normal(n),1800)*np.exp(-tt*5)
    return boom*0.9+nz*0.35
for t,g in [(0.28,0.6),(1.88,0.55),(3.48,0.6),(5.18,0.7),(7.0,0.5),(10.2,0.65),(13.0,0.6),(25.0,0.55),(31.0,0.7),(33.2,0.5)]:
    add(impact(),t,g)
# --- risers
def riser(d):
    n=int(d*SR); x=rng.standard_normal(n); out=np.zeros(n); blk=2048
    for i in range(0,n,blk):
        fr=i/n; fc=300+9000*fr**2
        out[i:i+blk]=bp(x[i:i+blk],fc*0.7,min(fc*1.3,20000))[:len(out[i:i+blk])]
    return out*np.linspace(0,1,n)**2
for t,d in [(5.6,1.4),(11.8,1.2),(23.8,1.2),(29.8,1.2)]: add(riser(d),t,0.12)
# --- whoosh
def whoosh(d=0.6):
    n=int(d*SR); x=rng.standard_normal(n); tt=np.linspace(0,1,n)
    out=np.zeros(n); blk=1024
    for i in range(0,n,blk):
        fc=600+3500*np.sin(np.pi*i/n); seg_=x[i:i+blk]; out[i:i+blk]=bp(seg_,fc*.6,fc*1.4)[:len(seg_)]
    return out*np.sin(np.pi*tt)**2
def blip(f=1760):
    n=int(0.18*SR); tt=np.arange(n)/SR
    return (np.sin(2*np.pi*f*tt)+0.4*np.sin(2*np.pi*f*1.5*tt))*np.exp(-tt*28)
def tick():
    n=int(0.04*SR); tt=np.arange(n)/SR; return hp(rng.standard_normal(n),3000)*np.exp(-tt*150)+np.sin(2*np.pi*3200*tt)*np.exp(-tt*120)*0.5
# clock ticks + calendar flips 0-6.6
t=0.0; step=0.5
while t<6.6:
    add(tick(),t,0.18,pan=0.4); t+=step; step=max(0.12,step*0.93)
for k in range(40):
    t=0.2+k*0.15
    if t<6.4: add(hp(whoosh(0.08),2000),t,0.06,pan=-0.4)
# scene 3 book + blocks
add(whoosh(1.0),13.1,0.35); add(whoosh(0.8),14.6,0.25); add(whoosh(0.4),15.2,0.15); add(whoosh(0.4),15.5,0.15)
for i,t in enumerate([16.6,17.6,18.6,19.6]):
    add(whoosh(0.5),t-0.15,0.3,pan=-0.3+0.2*i); add(blip([1318,1568,1760,2093][i]),t+0.05,0.16)
# scene 4 docs, sites, stats
for i,t in enumerate([25.2,25.5,25.8,26.1]): add(whoosh(0.45),t,0.22,pan=(-1)**i*0.4)
add(whoosh(0.7),26.6,0.3); add(whoosh(0.7),26.9,0.3)
for i,t in enumerate([28.0,28.6,29.2,29.8]): add(blip(1568+i*196),t,0.16); add(impact(0.6),t,0.12)
# scene 5
add(whoosh(1.2),31.0,0.35); add(blip(2093),34.0,0.18); add(blip(2637),34.12,0.12)
for t in [35.0,36.2,37.4,38.6]: add(blip(1760),t,0.06)
mix=np.stack([L,R],1)
# fade out
fo=int(1.6*SR); mix[-fo:]*=np.linspace(1,0,fo)[:,None]
fi=int(0.02*SR); mix[:fi]*=np.linspace(0,1,fi)[:,None]
mix/=np.max(np.abs(mix))*1.12
with wave.open(f'{W}/music.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype(np.int16).tobytes())
print('ok')
