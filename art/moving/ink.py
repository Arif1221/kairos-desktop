from kit import *
import sys
if sys.argv[1]!='sweep': X,Y=back(1.55)
def flow(a,b): # ink that was stirred, in ever smaller whirls
    x,y=curl(X,Y,14,.8,.55,a);x,y=curl(x,y,14,1.7,.24,a+8);return curl(x,y,12,3.4,.075,a+18)
def ember():
    x,y=flow(3,0)
    t=F(x,y,.8,41,2)*.42+y*.8                                        # across the layers of ink
    rings=N(t*2.6,x*.12,1,53)*.6+N(t*7,x*.1,1,54)*.4; body=N(t*.55,t*0+.3,1,51)*.6+F(x,y,1.1,52,3)*.55
    c=ramp(sm(-1.7,1.9,body+.42*rings),[(0,'04050d'),(.25,'0a0d2a'),(.42,'191a49'),(.55,'35235f'),(.68,'5e3078'),(.8,'8a4f97'),(.91,'a98bc4'),(1,'cfc4e6')])
    blue=sm(-.3,1.0,N(X,Y,.6,61)*.6+(X-.95)*1.5);c=mixc(c,c*np.array([.42,.85,1.75]),blue*.8)
    c*=(.72+.42*sm(-1.3,1.3,rings))[...,None]; c*=(.28+.72*sm(-1.2,.5,F(X,Y,.9,64,2)-.5*(np.abs(Y-.42)*1.7-.6)))[...,None]
    band=np.exp(-((Y-.40-.10*np.sin(X*3.3+.6))/.27)**2)             # it burns along a belt across the middle
    m=sm(.42,1.15,F(x,y,1.3,71,2)*.5+F(X,Y,1.1,72,2)*.45+band*.75-.25*sm(.7,1.1,X)*sm(1.5,1.2,X))
    f=t*1.7+.05*N(x,y,2,73);e=np.abs((f%1)-.5)/np.maximum(np.hypot(*np.gradient(G(f,1.2)))*H,1.2)      # how far the burning edge is, in parts of the height
    w=.0035+.013*sm(-.4,1.5,N(x,y,1.6,74)+band);hot=np.exp(-(e/w)**1.5)*m;halo=np.exp(-(e/.055)**1.1)*m
    c=mixc(c,ramp(halo,[(0,'3c1238'),(.6,'8f2646'),(1,'d8443f')]),np.clip(halo*.85,0,1)*(.75+.25*sm(-1,1,rings)))
    c=mixc(c,ramp(hot,[(0,'93203f'),(.4,'e23c40'),(.75,'ff6a4c'),(.93,'ff9a5c'),(1,'ffd08a')]),sm(.05,.5,hot))
    r=np.random.default_rng(5);s=np.zeros((H,W))
    for _ in range(520):
        a,b,q=int(r.integers(6,H-6)),int(r.integers(6,W-6)),r.random()**6;k=np.arange(-5,6)**2;s[a-5:a+6,b-5:b+6]=np.maximum(s[a-5:a+6,b-5:b+6],(.2+.8*r.random()**2)*np.exp(-np.add.outer(k,k)/(.6+7*q)))
    save('ember',add(c,'f0a8dc',s*.6*(1-hot)),.55)
def worley(x,y,f,seed):
    i,j=np.floor(x*f).astype(int),np.floor(y*f).astype(int);r=np.random.default_rng(seed).random((64,64,2));a=np.full(x.shape,9.);b=a.copy()
    for u in (-1,0,1):
        for v in (-1,0,1):
            p=r[(j+v)%64,(i+u)%64];d=np.hypot(i+u+.5+.8*(p[...,0]-.5)-x*f,j+v+.5+.8*(p[...,1]-.5)-y*f);b=np.where(d<a,a,np.minimum(b,d));a=np.minimum(a,d)
    return a,b
def pour():
    x,y=flow(103,0)
    t=F(x,y,.9,141,3)*.8; t=t+(.42-Y)*2.0+.8*np.exp(-((X-.45-.75*Y)/.2)**2)-.5*sm(1.05,1.35,X)*sm(1.7,1.45,X)
    rings=N(t*2.4,x*.12,1,143)*.55+N(t*6,x*.1,1,144)*.45; s=t+.5*rings
    c=ramp(sm(-3.0,2.9,s),[(0,'020b22'),(.2,'051f52'),(.36,'0b4690'),(.47,'0f74bf'),(.6,'2399d8'),(.73,'5cbbe8'),(.85,'b4e0f3'),(.94,'f1f8fc'),(1,'ffffff')])
    c*=(.84+.26*sm(-1.3,1.3,N(t*13,x*.3,1,145)))[...,None]
    c=mixc(c,c*np.array([.35,.9,1.0]),sm(.2,1.4,F(X,Y,1.2,149,2))*.5) # some of it greener
    a,b=worley(x*.5+X*.5,y*.5+Y*.5,30,7);a2,b2=worley(X*.6+x*.4,Y*.6+y*.4,62,8)
    near=np.exp(-((s-1.15)/.6)**2)*sm(-.1,.9,N(X,Y,1.7,147)+.3*sm(.5,1.2,X));lace=1-sm(.04,.26,b-a);lace2=1-sm(.03,.3,b2-a2)
    c=mixc(c,ramp(a,[(0,'0d5aa2'),(.7,'4fa9dd')]),near*.6*(1-lace));c=mixc(c,np.ones_like(c)*.97,near*np.maximum(lace,lace2*.7)*.8)
    f=t*.7+.04*N(x,y,2,146);e=np.abs((f%1)-.5)/np.maximum(np.hypot(*np.gradient(G(f,1.2)))*H,1.2);v=np.exp(-(e/(.002+.006*sm(0,1.5,N(x,y,1.4,148))))**1.5)*sm(.1,1.1,F(X,Y,1.4,150,2)+.2)
    save('pour',mixc(c,ramp(v,[(0,'5fb4e2'),(1,'f6fbff')]),v*.9),.1)
def sweep(): # light bent by glass: broad soft veils that all meet in one bright point
    px,py=.80,.79; T=sm(0,1,X/ASP)
    c=ramp(np.clip(Y*.95+.10*N(X,Y,.35,5)-.10*X+.05,0,1),[(0,'2f6650'),(.3,'418273'),(.55,'56a5a0'),(.8,'58927f'),(1,'5a6a48')])
    ridge=.80-.02*(X-px)-.62*np.clip(X-px,0,3)**1.22                 # the light that rises to the right
    d=Y-ridge;r=sm(px-.32,px+.45,X)
    veil=np.exp(-(np.clip(-d,0,9)/(.16+.34*np.clip(X-px+.1,0,1.2)))**2)*r*(d<0)+(d>=0)*np.exp(-(d/(.05+.16*np.clip(X-px,0,1)))**2)*r
    c=mixc(c,ramp(sm(-.35,.1,d),[(0,'c4605a'),(.5,'e87468'),(1,'f58a78')]),veil*.97)
    low=sm(.10,.42,d)*sm(1.12,1.6,X+.25*Y);c=mixc(c,ramp(sm(1.1,1.75,X),[(0,'a8584e'),(.6,'e0686a'),(1,'f07a74')]),low*.95)
    dark=np.exp(-((d-.13-.10*(X-px))/.10)**2)*sm(px-.02,px+.2,X)*sm(1.72,1.25,X);c=mixc(c,ramp(T,[(0,'5a5a2c'),(.6,'5d4a30'),(1,'8a4a48')]),dark*.8)
    teal=np.exp(-(((X-1.13)/.17)**2+((Y-.93)/.16)**2));c=mixc(c,ramp(T,[(0,'4f8f80'),(1,'5d9a88')]),teal*.75)
    c=mixc(c,ramp(sm(px,ASP,X),[(0,'ffd9c4'),(.4,'ffc0a0'),(1,'ffd0b0')]),np.exp(-(d/(.012+.05*np.clip(X-px,0,1)))**2)*sm(px-.05,px+.5,X)*.75)
    top=py-.55*np.clip(1-X/px,0,1)**1.45;bot=.93-.14*np.clip(X/px,0,1)**2.2; k=np.clip(px+.05-X,0,2);s=(Y-top)/np.maximum(bot-top,.004) # the fan to the left of it
    wob=s+.085*N(X*.5+Y*.5,Y*1.3-X*.5,.9,9)*np.clip(k*2,0,1)
    f=ramp(np.clip(wob,-.2,1.2),[(-.2,'b05a50'),(-.02,'c85a5a'),(.05,'7a78b8'),(.13,'b9a6dc'),(.2,'86c4d4'),(.33,'7df0ea'),(.42,'93c8d4'),(.56,'c080ae'),(.66,'cf94c0'),(.8,'b8a8c8'),(.9,'8ff6ea'),(.97,'a8b4cc'),(1.05,'c086b6'),(1.2,'9a6a94')])
    streak=.78+.3*sm(-1,1.2,N(s*1.5,X*.35,1.4,10));f=f*streak[...,None]
    ins=sm(-.10,.02,s)*sm(1.35,.98,s)*sm(px+.10,px-.12,X);c=mixc(c,f,np.clip(ins*(.55+.6*np.clip(k*1.4,0,.7)),0,1))
    rim=np.exp(-((s+.05)/.05)**2)*sm(px,px-.35,X)*sm(-.1,.1,X+.12);c=mixc(c,ramp(T,[(0,'e0483c'),(.3,'b8443c'),(1,'8a4a3a')]),rim*.75)
    under=np.exp(-(((X-.86)/.13)**2+((Y-1.0)/.17)**2));c=mixc(c,ramp(T,[(0,'d0545e'),(1,'d85a5e')]),under*.8);und=np.exp(-(((X-.62)/.2)**2+((Y-1.03)/.11)**2));c=mixc(c,ramp(T,[(0,'8a78c0'),(1,'9a80c4')]),und*.7)
    q=np.hypot((X-px)*.35,(Y-(py+.0-.10*(X-px)))*2.2);c=mixc(c,ramp(T,[(0,'c8fff8'),(1,'d8fff8')]),np.exp(-(q/.035)**1.3)*.9)
    c=np.stack([G(c[...,i],7) for i in range(3)],-1);save('sweep',c,.05)
for n in sys.argv[1:]: globals()[n]()
