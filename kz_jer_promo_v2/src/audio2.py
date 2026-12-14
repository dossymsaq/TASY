import numpy as np, wave, sys
from scipy.signal import butter, sosfilt
W=sys.argv[1]; SR=44100; DUR=35.0; N=int(SR*DUR)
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

prog=[[50,53,57,62],[46,50,53,58],[41,48,53,57],[48,52,55,60]]
seg=4.0; beat=0.5
for k in range(int(DUR/seg)+1):
    t0=k*seg; ch=prog[k%4]; n=int((seg+1.0)*SR)
    for m in ch:
        f=mtof(m); s=sum(saw(f*d,n,rng.random()) for d in (0.997,1.0,1.004))/3
        cut=800 if t0<4 else 1400 if t0<20 else 2400
        add(lp(s,cut)*env(n,0.8,1.0),t0,0.05,pan=rng.uniform(-.5,.5))
t=4.0
while t<34.0:
    if not (19.5<=t<20.0):
        k=int(t//seg); root=prog[k%4][0]-12; n=int(0.22*SR); tt=np.arange(n)/SR
        s=np.sin(2*np.pi*mtof(root)*tt)*np.exp(-tt*8)+0.3*np.sin(2*np.pi*mtof(root)*2*tt)*np.exp(-tt*12)
        add(lp(s,400),t,0.2)
    t+=beat/2
# --- kick
def kick():
    n=int(0.5*SR); tt=np.arange(n)/SR; f=45+110*np.exp(-tt*28)
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt*6)
def hat(dec=40):
    n=int(0.12*SR); tt=np.arange(n)/SR; return hp(rng.standard_normal(n),7000)*np.exp(-tt*dec)

t=4.0
while t<34.0:
    full = t>=11.0 and not (19.5<=t<20.0)
    if (full) or (t<11 and abs((t-4)%1.0)<1e-6): add(kick(),t,0.55)
    if full: add(hat(),t+beat/2,0.05,pan=0.3)
    if t>=20 and not (19.5<=t<20.0): add(hat(80),t+beat/4,0.025,pan=-0.3); add(hat(80),t+3*beat/4,0.025,pan=-0.3)
    t+=beat
# --- impacts
def impact(dur=2.5):
    n=int(dur*SR); tt=np.arange(n)/SR
    boom=np.sin(2*np.pi*np.cumsum(38+60*np.exp(-tt*10))/SR)*np.exp(-tt*2.2)
    nz=lp(rng.standard_normal(n),1800)*np.exp(-tt*5)
    return boom*0.9+nz*0.35

for t,g in [(1.0,0.95),(4.0,0.55),(8.0,0.35),(11.0,0.55),(20.0,0.8),(28.0,0.65),(29.8,0.4)]: add(impact(3.0),t,g)
# extra sub drop at 1.0
n=int(2.5*SR); tt=np.arange(n)/SR; add(np.sin(2*np.pi*np.cumsum(30+25*np.exp(-tt*3))/SR)*np.exp(-tt*1.3),1.0,0.7)
# --- risers
def riser(d):
    n=int(d*SR); x=rng.standard_normal(n); out=np.zeros(n); blk=2048
    for i in range(0,n,blk):
        fr=i/n; fc=300+9000*fr**2
        out[i:i+blk]=bp(x[i:i+blk],fc*0.7,min(fc*1.3,20000))[:len(out[i:i+blk])]
    return out*np.linspace(0,1,n)**2

for t,d in [(0.0,1.0),(3.0,1.0),(10.0,1.0),(18.8,1.2),(27.0,1.0)]: add(riser(d),t,0.13)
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

# wind ambience
n=int(4.2*SR); add(lp(rng.standard_normal(n),600)*env(n,0.3,1.0)*0.5,0,0.12)
add(whoosh(1.2),0.0,0.35)
add(whoosh(0.8),5.8,0.3)
for k in range(8): add(hp(whoosh(0.12),2000),6.6+k*0.11,0.1,pan=(-1)**k*0.3)
add(blip(2093),8.0,0.12); add(blip(2637),8.1,0.08)
for t in [11.2,14.2,17.2]: add(whoosh(0.7),t-0.25,0.45); add(impact(0.8),t+0.1,0.15)
add(blip(1568),12.4,0.12); add(blip(1760),15.6,0.12)
for i,t in enumerate([17.8,18.1,18.4]): add(whoosh(0.4),t,0.2,pan=(-1)**i*0.4)
add(impact(0.6),18.9,0.2)
for k in range(10): add(hp(whoosh(0.1),2000),21.4+k*0.09,0.1,pan=(-1)**k*0.3)
for i,t in enumerate([22.0,22.5,23.0,23.5]): add(blip(1568+i*196),t,0.15); add(whoosh(0.4),t-0.1,0.18)
add(whoosh(0.8),24.6,0.3); add(whoosh(0.8),25.0,0.3)
add(whoosh(1.0),28.0,0.3); add(blip(2093),29.8,0.15); add(blip(2093),31.2,0.18); add(blip(2637),31.32,0.12)
for t in [32.2,33.4]: add(blip(1760),t,0.06)
mix=np.stack([L,R],1)
# fade out
fo=int(1.6*SR); mix[-fo:]*=np.linspace(1,0,fo)[:,None]
fi=int(0.02*SR); mix[:fi]*=np.linspace(0,1,fi)[:,None]
mix/=np.max(np.abs(mix))*1.12
with wave.open(f'{W}/music.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype(np.int16).tobytes())
print('ok')
