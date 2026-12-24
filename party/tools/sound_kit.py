"""Mixes every sound effect in party/sfx/ from CC0 recordings. Needs the libraries listed in CREDITS.md cloned into one folder: python sound_kit.py FOLDER"""
import sys
import numpy as np, glob, os, re, subprocess, json, sys, parselmouth, pyloudnorm as pyln
from scipy.signal import fftconvolve, butter, sosfilt
from fractions import Fraction
SR=48000; R=os.path.join(sys.argv[1],''); V=R+'VSCO-2-CE/'; K=R+'karaoke-app/public/sounds/'; M=R+'SoundMonster/Public domain/'; F=R+'free-sfx-library/sounds/'; SK=F+'soundkit/sfx/'; LV=F+'lavender-cc0-sounds/'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','sfx',''); os.makedirs(OUT,exist_ok=True)
rng=np.random.default_rng(7); _c={}
def load(p,st=True):
    if p in _c: return _c[p].copy()
    x=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2).astype(np.float64)
    if not len(x): raise SystemExit('empty '+p)
    _c[p]=x; return x.copy()
def trim(x,db=-42):
    e=np.abs(x).max(1); i=np.where(e>e.max()*10**(db/20))[0]; return x[max(0,i[0]-60):i[-1]+1]
def db(x): return 10**(x/20)
def fade(x,i=0,o=.05):
    x=x.copy(); a=int(i*SR); b=min(len(x),int(o*SR))
    if a: x[:a]*=np.linspace(0,1,a)[:,None]
    if b: x[-b:]*=(np.linspace(1,0,b)**1.5)[:,None]
    return x
def speed(x,r):
    n=int(len(x)/r); t=np.arange(n)*r; i=np.arange(len(x)); return np.stack([np.interp(t,i,x[:,c]) for c in (0,1)],1)
def norm(x,p=-1): return x/np.abs(x).max()*db(p)
def pan(x,p): return x*np.array([np.cos((p+1)*np.pi/4),np.sin((p+1)*np.pi/4)])*1.41
def hp(x,f): return sosfilt(butter(2,f,'hp',fs=SR,output='sos'),x,axis=0)
def lp(x,f): return sosfilt(butter(2,f,'lp',fs=SR,output='sos'),x,axis=0)
def shelf(x,f,g): return x+(db(g)-1)*sosfilt(butter(1,f,'hp',fs=SR,output='sos'),x,axis=0)
class Mix:
    def __init__(s,sec): s.b=np.zeros((int(sec*SR),2)); s.w=np.zeros_like(s.b)
    def add(s,x,t=0,g=0,p=0,wet=0):
        if p: x=pan(x,p)
        i=int(t*SR); n=min(len(x),len(s.b)-i)
        if n>0: s.b[i:i+n]+=x[:n]*db(g); s.w[i:i+n]+=x[:n]*db(g)*wet
        return s
    def out(s,name,lufs=-16,rt=1.1,o=.12):
        n=int(rt*SR); ir=rng.standard_normal((n,2))*np.exp(-6.2*np.arange(n)/n)[:,None]; ir[:int(.012*SR)]=0; ir=lp(hp(ir,250),6500); ir/=np.sqrt((ir**2).sum(0))
        y=s.b+(np.stack([fftconvolve(s.w[:,c],ir[:,c])[:len(s.b)] for c in (0,1)],1) if s.w.any() else 0); return master(name,fade(y,0,o),lufs)
def master(name,y,lufs):
    y=hp(y,32); m=np.abs(y).max(); y=np.tanh(y/m*1.35)/np.tanh(1.35)                       # glue
    try: L=pyln.Meter(SR,block_size=min(.4,len(y)/SR*.9)).integrated_loudness(y)
    except Exception: L=-20
    y=y*db(np.clip(lufs-L,-30,30)); pk=np.abs(y).max(); 
    if pk>.89:                                                                             # look-ahead limiter
        w=int(.004*SR); e=np.abs(y).max(1); e=np.maximum.reduceat(np.pad(e,(0,(-len(e))%w)),np.arange(0,len(e)+(-len(e))%w,w)); g=np.minimum(1,.89/np.maximum(e,1e-9)); g=np.minimum(g,np.minimum(np.r_[g[1:],1],np.r_[1,g[:-1]])); y=y*np.interp(np.arange(len(y)),np.arange(len(g))*w+w/2,g)[:,None]; y=np.clip(y,-.9,.9)
    p=OUT+name+'.ogg'; subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','libopus','-b:a','80k',p],input=y.astype(np.float32).tobytes(),check=True); LOG[name]=(len(y)/SR,float(np.abs(y).max())); return y
LOG={}
# ---------- a small orchestra from single recorded notes
N=dict(zip('C C# D D# E F F# G G# A A# B'.split(),range(12)))
def bank(d,pat,vel):
    B={}
    for p in glob.glob(V+d+'/*.wav'):
        m=re.search(pat,p); 
        if m and m[2] in vel: B.setdefault(m[1],[]).append(p)
    out={}
    for k,ps in B.items():
        m=re.match(r'([A-G]#?)(\d)',k); nom=N[m[1]]+12*(int(m[2])+1); x=trim(load(sorted(ps)[-1]).copy()); f=parselmouth.Sound(x[:int(.9*SR)].mean(1),SR).to_pitch(.01,45,1300).selected_array['frequency']; f=f[f>0]
        if not len(f): continue
        mid=69+12*np.log2(np.median(f)/440); o=round((mid-nom)/12); real=nom+12*o+(np.clip(mid-nom-12*o,-.6,.6)); out[real]=[norm(trim(load(q)),-3) for q in sorted(ps)]
    return out
P1=r'_([A-G]#?\d)_(v\d)'
T_s=bank('Brass/Trumpet/stac',P1,('v3',)); T_l=bank('Brass/Trumpet/susvib',P1,('v2',)); B_s=bank('Brass/Tenor Trombone/stac',P1,('v4','v3')); B_l=bank('Brass/Tenor Trombone/vib',P1,('v1',)); H_l=bank('Brass/F Horn/sus',P1,('v3',)); U_s=bank('Brass/Tuba/stac',P1,('v2',)); U_l=bank('Brass/Tuba/sus',P1,('v1','v2'))
for n,b in dict(T_s=T_s,T_l=T_l,B_s=B_s,B_l=B_l,H_l=H_l,U_s=U_s,U_l=U_l).items(): print(n,[round(k,1) for k in sorted(b)])
rr=[0]
def note(b,m,d):
    k=min(b,key=lambda q:abs(q-m)); rr[0]+=1; x=b[k][rr[0]%len(b[k])]; x=speed(x,2**((m-k)/12)); n=int((d+.09)*SR); x=x[:n] if len(x)>n else x; return fade(x,.003,.1 if d>.2 else .05)
C=lambda s:N[re.match(r'[A-G]#?',s)[0]]+12*(int(s[-1])+1)
def chord(mx,t,d,notes,g=0,wet=.28):
    """notes: trumpets | trombones | tuba, spaces between"""
    tp,tb,tu=[x.split() for x in notes.split('|')]
    for i,n in enumerate(tp):
        for dt,det in ((0,0),(.012,.07)): mx.add(note(T_l if d>.42 else T_s,C(n)+det,d),t+dt+i*.004,g-5,-.5+.35*i+(.15 if det else 0),wet)
    for i,n in enumerate(tb): mx.add(note(B_l if d>.42 else B_s,C(n),d),t+.004*i,g-5,.45-.3*i,wet)
    for n in tu: mx.add(note(U_l if d>.6 else U_s,C(n),d),t,g-4,0,wet*.5)
PC=V+'Percussion/'
pl=sorted(os.listdir(PC)); perc=lambda s:[PC+x for x in pl if re.search(s,x)]

one=lambda s,i=-1: norm(trim(load(perc(s)[i])),-2)
CR=one(r'cymbal-crash1_ff_rr1'); CR2=one(r'cymbal-crash1_mf_rr1'); BD=one(r'BDrumNewhit_v6_rr1'); BD2=one(r'BDrumNewhit_v4_rr1'); SN=one(r'Snare2-HitSN|Snare2-HitNS'); RIDE=one(r'susCymb1-hitstick_mp_rr1'); TRI=one('Triangle6-Hit_')if perc('Triangle6-Hit_') else one('Triangle6-Hit'); GONG=one('gongHit_f.wav'); BT=one('BellTree_Stroke1'); BT2=one('BellTree_Stroke3'); SWL=norm(trim(load(perc('susCymb1-cresc-Median')[-1])),-3); pk_=int(np.convolve(np.abs(SWL).mean(1),np.ones(2400)/2400,'same').argmax()); SWL=fade(SWL[max(0,pk_-int(3.4*SR)):pk_+int(.05*SR)],.3,.04); COW=one('Cowbell1_Hit'); CLV=one('Claves1_Hit_v3'); RAT=one('Ratchet1-Fast')
TB=[]
for p in sorted(glob.glob(PC+'Timpani/*Hit_v3_rr1*')+glob.glob(PC+'Timpani/*Hit_v4_rr1*')):
    z=norm(trim(load(p)),-2); f=parselmouth.Sound(z[int(.08*SR):int(1*SR)].mean(1),SR).to_pitch(.01,45,260).selected_array['frequency']; f=f[f>0]
    if len(f): TB.append((69+12*np.log2(np.median(f)/440),z))
print('timpani',[round(k,1) for k,_ in TB])
def TIMP(n): k,z=min(TB,key=lambda q:abs(q[0]-n)); return speed(z,2**((n-k)/12))
timp=TIMP(48)
AP=trim(load(K+'applause.mp3')); CH=trim(load(K+'cheer.mp3')); STA=trim(load(SK+'stadium-crowd-applause.wav')); CLAP=trim(load(SK+'crowd-clapping.wav'))
def snare(mx,t,pat,g=-9):
    for d,v in pat: mx.add(SN,t+d,g+v,.1,.15)
def big(mx,t,g=0): mx.add(BD,t,g-2,0,.2).add(CR,t,g-7,.3,.2).add(timp,t,g-6,-.2,.2)
motif=lambda mx,t,q,g=0:(chord(mx,t,q*.45,'G4 E4|C3 G3|C2',g-2),chord(mx,t+q*.5,q*.45,'C5 G4|E3 C4|C2',g-2),chord(mx,t+q,q*.9,'E5 C5 G4|G3 E4 C4|A1',g-1),chord(mx,t+q*2,q*.45,'D5 A4|F3 C4|D2',g-1),chord(mx,t+q*2.5,1.5,'G5 D5 B4|G3 F3 D4|G1',g))
# ---- brass
m=Mix(4.2); q=.36; snare(m,0,[(0,-6),(q*.25,-10),(q*.5,-4),(q*.75,-8),(q,0),(q*1.5,-6),(q*2,0),(q*2.25,-5)]); motif(m,.02,q); big(m,q*2.5+.02); m.add(BD2,.02,-6).add(BD2,q+.02,-5).add(SWL[-int(.9*SR):],q*2.5-.88,-12); m.out('theme',-15.5,1.5,1.2)
m=Mix(8.2); q=.33                                                       # the winner's fanfare: theme, answer, big finish
snare(m,0,[(i*q/4,-9+(i%4==0)*5) for i in range(10)]); motif(m,.0,q); big(m,q*2.5,-3); t=q*7
for k,(c,d) in enumerate((('A4 F4|F3 C4|F2',.5),('C5 A4|F3 C4|F2',.5),('F5 C5 A4|A3 F3 C4|D2',1),('E5 C5|G3 E4|E2',.5),('F5 D5|A3 F4|F2',.5),('G5 E5 C5|G3 E4 C4|G1',1),('F5 D5 B4|G3 F4 B3|G1',.5),('G5 D5 B4|G3 F4 D4|G1',.5))): chord(m,t,q*d*.86,c,-1); m.add(BD2 if k%2==0 else SN,t,-7,0,.1); t+=q*d
chord(m,t,2.6,'C6 G5 E5|C4 G3 E4|C2 C1',1); big(m,t,1); snare(m,t-.36,[(i*.045,-10+i) for i in range(8)]); m.add(STA,t-.2,-10).add(CH,t+.1,-9); [m.add(timp,t+.9+i*.09,-13+i*.5) for i in range(12)]; m.add(BD,t+2.1,-2,0,.2).add(CR2,t+2.1,-8,.2,.2); chord(m,t+2.1,.3,'C6 G5 E5|C4 G3 E4|C1',1); m.out('win',-14.5,1.7,1.4)
m=Mix(2.6); chord(m,0,.11,'C5 G4|E3 G3|C2',-2); chord(m,.14,.11,'C5 G4|E3 G3|C2',-2); chord(m,.28,1.1,'E5 C5 G4|G3 C4 E4|C2'); m.add(CR2,.28,-9,.3,.2).add(BD,.28,-3); m.out('tada',-15,1.4,.9)
m=Mix(1.7); chord(m,0,.1,'E5 C5|G3 C4|C2',-1); chord(m,.13,.34,'A5 E5 C5|A3 E4|F2'); m.add(TRI,.13,-12,.4,.3).add(BD2,.13,-7); m.out('right',-15.5,1.1,.5)
m=Mix(1.9); chord(m,0,.16,'Eb4 A3|F2 B2|B1'.replace('Eb','D#'),0); chord(m,.21,.7,'D4 G#3|E2 A#2|A#0',0); m.add(BD2,.21,-6).add(GONG,.21,-22); m.out('wrong',-16,1,.6)
m=Mix(2.9); big(m,0,1); chord(m,0,.5,'C5 G4 E4|C3 G3 E4|C1',0); m.add(GONG,0,-18,0,.2); m.add(trim(load(SK+'deep-sub-drop.wav')),0,-10); m.out('hit',-14.5,1.6,1.1)
m=Mix(1.5); m.add(BD,0,0,0,.2).add(CR2,0,-10,.2,.2); chord(m,0,.13,'G4 E4|C3 G3|C2',-3); m.out('hit2',-16,1,.7)
# drum roll: 7 seconds growing; the game starts it part-way so it always lands on the reveal
sr=load(M+'drum roll.mp3'); s2=load(SK+'snare-drumroll.wav'); body=s2[int(.4*SR):int(4.6*SR)]; x=np.zeros((int(7.2*SR),2)); L=len(body); f=int(.35*SR); w=np.ones((L,1)); w[:f,0]=np.sin(np.linspace(0,np.pi/2,f)); w[-f:,0]=np.cos(np.linspace(0,np.pi/2,f)); t=0
while t<len(x): n=min(L,len(x)-t); x[t:t+n]+=(body*w)[:n]; t+=L-f
g=np.interp(np.arange(len(x))/len(x),[0,.45,1],[db(-15),db(-9),1])[:,None]; m=Mix(7.2); m.add(norm(x*g,-3),0,0,0,.18); T=0
while T<7.1: m.add(timp,T,-24+T*1.9+rng.uniform(-1,1),-.2+.1*(int(T*11)%2),.15); T+=.082
m.add(SWL,7.2-len(SWL)/SR,-13); m.out('roll',-19,1,.02)
# ---- the crowd
m=Mix(4.6); m.add(fade(AP,.02,.8),0,-2).add(CLAP,.1,-9,-.3).add(speed(CLAP,.93),.25,-10,.4); m.out('clap',-18,1,1.2)
m=Mix(4.4); m.add(CH,0,-1,-.15).add(speed(CH,1.06),.22,-6,.35).add(fade(AP,.2,.6),.35,-7); m.out('cheer',-16,1,1.1)
m=Mix(6.4); m.add(fade(STA,.05,1),0,-1).add(CH,.05,-3,-.2).add(speed(CH,.95),1.2,-6,.3).add(AP,1.6,-4,.2); m.out('ovation',-15.5,1,1.6)
m=Mix(3.1); m.add(trim(load(M+'laughter sitcom audience crowd.mp3')),0); m.out('laugh',-18,.6,.5)
m=Mix(3.2); LA=trim(load(K+'laugh.mp3')); m.add(LA,0,-1,-.2).add(speed(LA,1.05),.12,-7,.4); m.out('laugh2',-18,.6,.6)
OO=trim(load(K+'ooh.mp3')); m=Mix(3.4); m.add(OO,0,0,-.1,.1).add(speed(OO,.95),.05,-6,.3); m.out('ooh',-18,.8,.8)
m=Mix(2.0); G=trim(load(M+'shock gasp.mp3')); m.add(G,0,0,-.1,.12).add(speed(G,1.07),.04,-6,.35,.1).add(speed(G,.94),.06,-7,-.4,.1); m.out('gasp',-18,.8,.5)
m=Mix(4.0); m.add(trim(load(M+'crickets bad joke.mp3')),0); m.out('crickets',-22,.3,.8)
m=Mix(2.6); m.add(trim(load(K+'rimshot.mp3')),0,0,0,.1); m.out('rimshot',-17,.7,.6)
m=Mix(5.4); m.add(trim(load(K+'trombone.mp3')),0,0,0,.12); m.out('sad',-18,.8,.6)
m=Mix(2.4); m.add(trim(load(M+'hype air horn.mp3'))[:int(2.2*SR)],0); m.out('horn',-19,.4,.5)
# ---- little things
gl=glob.glob(PC+'Glock/*.wav')
def glock(n):
    c=[]
    for p in gl:
        k=re.search(r'_([A-G]#?)(\d)',os.path.basename(p))
        if k: c.append((N[k[1]]+12*(int(k[2])+1),p))
    k,p=min(c,key=lambda z:abs((z[0]-n)%12)+abs(z[0]-n)/50); return speed(norm(trim(load(p)),-4),2**(((n-k+6)%12-6)/12))
POP=trim(load(SK+'cartoon-pop.wav')[:int(.3*SR)]); POP2=trim(load(SK+'crisp-mouth-pop.wav'))
for i,n in enumerate((72,76,79,84,86)): m=Mix(.75); m.add(speed(norm(POP2,-3),.9+.07*i),0,-3).add(glock(n),.015,-9,0,.15); m.out(f'pop{i}',-19,.5,.35)
m=Mix(1.0); [m.add(glock(n),i*.075,-6,0,.2) for i,n in enumerate((79,84,88))]; m.add(POP2,0,-5); m.out('join',-18,.7,.4)
m=Mix(1.3); m.add(speed(norm(CLV,-2),.82),0,0,0,.08); m.b=m.b[:int(.16*SR)]; m.w=m.w[:int(.16*SR)]; m.out('tick',-21,.2,.05)
m=Mix(.3); m.add(speed(norm(CLV,-2),1.1),0,0,0,.08).add(BD2,0,-9); m.out('tock',-19,.2,.1)
m=Mix(2.0); TB=one('TB_hit_C5'); BZ=trim(load(SK+'game-show-buzzer.wav')); m.add(BZ,0,0,0,.1); m.out('buzzer',-19,.5,.3)
WH=trim(load(SK+'quick-air-whoosh.wav')); WH2=trim(load(SK+'big-whoosh-swipe.wav')); m=Mix(1.1); m.add(WH,0); m.out('whoosh',-23,.3,.2); m=Mix(1.6); m.add(WH2,0).add(POP2,.35,-8); m.out('wipe',-22,.3,.4)
SWH=LV+'bb - Slide Whistle (Aug 2021)/'
for n,p in dict(fall='Fast Drop.wav',rise='Fast Rise.wav',wobble='Wobble Fall.wav').items(): m=Mix(min(3,len(trim(load(SWH+p)))/SR+.4)); m.add(trim(load(SWH+p)),0,0,0,.12); m.out(n,-20,.6,.2)
m=Mix(1.4); m.add(trim(load(M+'boing cartoon.mp3')),0,0,0,.08); m.out('boing',-19,.4,.3)
m=Mix(1.9); m.add(trim(load(M+'money cash register purchase.mp3')),0).add(glock(88),.42,-10,.2,.2); m.out('cash',-18,.5,.4)
m=Mix(1.0); m.add(trim(load(K+'scratch.mp3')),0); m.out('scratch',-19,.3,.1)
m=Mix(3.2); m.add(BT,0,-3,-.3,.3).add(BT2,.3,-7,.4,.3); m.out('sparkle',-22,1.2,.9)
m=Mix(4.4); m.add(GONG,0,-4,0,.2).add(BT,.1,-10,.3,.3).add(trim(load(SK+'shimmering-harp-arpeggio.wav')),.1,-7,-.2,.2); m.out('mystic',-20,1.6,1.4)
m=Mix(3.4); m.add(trim(load(F+'sfx-kit/cinematic-hits/cinematic-thunder-big.wav')),0).add(BD,0,0,0,.2).add(trim(load(SK+'deep-sub-drop.wav')),0,-6).add(CR,0,-12); m.out('boom',-15.5,1.2,1.2)
m=Mix(2.0); [m.add(one('TB_hit_G4'),i*.2,-2,0,.15) for i in range(3)]; m.out('bell',-18,.8,.7)
m=Mix(1.1); m.add(RAT,0,-3).add(COW,.55,-6); m.out('spin',-21,.4,.2)
m=Mix(.7); m.add(BD,0,0,0,.15).add(COW,0,-8); m.out('count',-18,.5,.3); m=Mix(1.7); chord(m,0,.5,'G5 D5 B4|G3 D4|G1',0); m.add(BD,0,0).add(CR2,0,-8); m.out('go',-15.5,1,.7)
json.dump({k:round(v[0],2) for k,v in LOG.items()},open(OUT+'len.json','w')); print({k:(round(a,1),round(b,2)) for k,(a,b) in LOG.items()}); print(subprocess.run(f'du -sh {OUT}',shell=True,capture_output=True,text=True).stdout)
