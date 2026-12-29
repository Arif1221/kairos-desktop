from kit import *
import sys
Z={'sash':1.22,'coils':1.45,'holo':1.55}[sys.argv[1]]
if sys.argv[1]=='holo': X,Y=back(Z)
L=lambda h:(hexc(h)**2.2).astype(np.float32)
def unit(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
class Buf: # what is nearest at every dot; z: towards you
    def __init__(s): s.z=np.full(H*W,-1e9,np.float32);s.c=np.zeros((H*W,3),np.float32)
    def put(s,x,y,z,c):
        x=(x-ASP/2)/Z+ASP/2;y=(y-.5)/Z+.5
        i=np.floor(y*H).astype(np.int64);j=np.floor(x*H).astype(np.int64);k=((i>=0)&(i<H)&(j>=0)&(j<W)).ravel();at=(i*W+j).ravel()[k];zz=z.ravel()[k];cc=c.reshape(-1,3)[k]
        o=np.argsort(zz,kind='stable');at,zz,cc=at[o],zz[o],cc[o];top=zz>=s.z[at]-1e-6;at,zz,cc=at[top],zz[top],cc[top];s.z[at]=zz;s.c[at]=cc
    def done(s):
        z=s.z.reshape(H,W);c=s.c.reshape(H,W,3);on=(z>-1e8).astype(np.float32)
        near=G(on,1.);fill=np.stack([G(c[...,i]*on,1.) for i in range(3)],-1)/np.maximum(near,1e-4)[...,None];hole=(on<.5)&(near>.42);c=np.where(hole[...,None],fill,c);z=np.where(hole,G(np.where(on>0,z,0),1.)/np.maximum(near,1e-4),z)
        return c,z,np.maximum(on,hole)
def normal(x,y,z):
    P=np.stack([x,y,z],-1);n=unit(np.cross(np.gradient(P,axis=1),np.gradient(P,axis=0)));return n*np.where(n[...,2:]<0,-1,1)
def gauss(a,m,s): return np.exp(-((a-m)/s)**2)
def shade_under(c,z,on,k,r): # what lies deeper than its surroundings gets less light
    zz=np.where(on>0,z,z[on>0].min());return c*np.exp(-k*(np.clip(G(zz,r)-zz,0,9)+.6*np.clip(G(zz,r*3)-zz,0,9)))[...,None]
def sash():
    bg=ramp(np.clip(.62*X/ASP+.55*Y+.05*N(X,Y,.3,3),0,1),[(0,'fff0ee'),(.3,'f8dbe0'),(.55,'eec3d6'),(.78,'f2a0a8'),(1,'f47f78')]);bg=mixc(bg,np.ones_like(bg)*L('d9bfe6'),.75*np.exp(-(((X-.95)/.45)**2+((Y-.92)/.22)**2)))
    b=Buf()
    u,v=np.meshgrid(np.linspace(-.22,1.22,3400,dtype=np.float32),np.linspace(-1,1,2000,dtype=np.float32));x0=u*ASP
    mid=.70-.40*u+.075*np.sin(u*6.6+.4)-.05*np.cos(u*11+1);w=.185+.05*np.sin(u*5.2+2.6)+.04*np.sin(u*9.3+.6)
    a=v*4.2+u*5.2+1.0*np.sin(u*7.5+v*1.4)+.9*S(u*1.3,v*.35,1,5);  g=v*8.6-u*9+1.2*np.sin(u*6+v*2)+1.0*S(u*1.6,v*.4,1,6)
    y=mid+w*v+.066*np.sin(a)+.030*np.sin(g)*(1-.35*v*v);x=x0+.05*np.cos(a*.9+1)+.03*np.sin(g*.8);z=.13*np.cos(a)+.045*np.cos(g+.6)+.03*np.sin(v*2)
    n=normal(x,y,z);nx,ny,nz=n[...,0],n[...,1],n[...,2]
    h=.46+.34*nx-.30*ny+.16*np.sin(u*8+v*1.5)+.10*S(u,v*.5,1,9)
    c=ramp(h,[(0,'8f6fd8'),(.16,'c58ae0'),(.3,'e85fae'),(.45,'ee4f96'),(.58,'f7728a'),(.7,'ff7d55'),(.82,'ffa052'),(1,'ffd2b4')])
    lit=np.clip(-.35*nx-.62*ny+.70*nz,0,1);c=c*(.50+.72*lit)[...,None];c=mixc(c,c**.6*L('ffc0dc'),.42*np.clip(1-nz,0,1)**1.5)
    r=ny*1.0+nx*.35;c=c+L('ffffff')*(.75*gauss(r,-.52,.055)*nz+.30*gauss(r,-.2,.03)+.38*gauss(r,.55,.06))[...,None]+L('ffd9f0')*(.25*gauss(r,-.35,.16))[...,None]+L('b9a4ff')*(.40*gauss(r,.75,.16))[...,None]
    c=mixc(c,np.ones_like(c)*L('ffe6e6'),.6*sm(.985,1,np.abs(v)));b.put(x,y,z,c)
    c,z,on=b.done();c=shade_under(c,z,on,2.2,14);soft=G(on,.8)
    sh=G(np.roll(np.roll(on,40,0),18,1),45);bg=bg*(1-.20*sh)[...,None]+L('ff9ac0')*(.05*sh)[...,None]
    save('sash',bg*(1-soft)[...,None]+c*soft[...,None],.06)
def coils():
    b=Buf();r=np.random.default_rng(12)
    def band(cx,cy,rx,ry,tilt,a0,a1,wide,z0,zt,lean,seed,warm):
        a,v=np.meshgrid(np.linspace(a0,a1,8400,dtype=np.float32),np.linspace(-1,1,900,dtype=np.float32));w=wide*(1+.55*np.sin(a+seed))
        rr=1+v*w/rx; px=rx*np.cos(a)*rr;py=ry*np.sin(a)*(1+v*w/ry*.8)+.04*np.sin(a*2+seed);  t=np.cos(tilt),np.sin(tilt)
        x=cx+px*t[0]-py*t[1];y=cy+px*t[1]+py*t[0]
        step=np.floor((v+1)*1.999)/2; ins=((v+1)*1.999)%1                       # laid in three plates, each a little lower
        z=z0+zt*np.sin(a+lean)+w*(-1.0*v*v*.55+.35*v*np.sin(a+seed))-.004*step+.0035*sm(0,.3,ins)*sm(1,.7,ins)
        n=normal(x,y,z);nx,ny,nz=n[...,0],n[...,1],n[...,2]
        d=np.clip(-.45*nx-.62*ny+.62*nz,0,1);c=ramp(d*(.55+.45*np.sin(a+seed*2)**2),[(0,'03050b'),(.35,'0b101f'),(.6,'1c263d'),(.8,'3c4968'),(1,'909bb9')])
        c=c+L('93a0c4')*(.42*gauss(ny+.4*nx,-.62,.09)*sm(-.3,.9,np.sin(a*2+seed)))[...,None]
        k=sm(.35,1.0,np.sin(a+warm))**1.7;e=np.clip(.62*ny-.52*nx+.45*nz,0,1)   # something burns below, to the left
        c=c+L('ff6a14')*(k*(1.25*e**3)*(.4+.6*sm(-1,1,v)))[...,None]+L('ffb468')*(k*.95*gauss(v,.955,.05))[...,None]+L('ff8a3c')*(k*.22*gauss(ins,.93,.07)*(v<.9))[...,None]
        c=c+L('aab6d6')*(.30*gauss(v,-.97,.025)*(1-k))[...,None];b.put(x,y,z,c)
    r=np.random.default_rng(int(sys.argv[2]) if len(sys.argv)>2 else 21)
    for k in range(21):
        f=k/20; cx,cy=r.uniform(-.6,ASP+.6),r.uniform(-.5,1.5); long=r.uniform(3.2,5.2);a0=r.uniform(0,6.28)
        band(cx,cy,r.uniform(.95,1.75),r.uniform(.60,1.05),r.uniform(-.7,.9),a0,a0+2*np.pi,r.uniform(.07,.15),-1+f*2.1,.03,r.uniform(0,6.28),r.uniform(0,6.28),r.uniform(0,6.28))
    c,z,on=b.done();bg=ramp(np.clip(1-Y,0,1),[(0,'020308'),(1,'070a14')]);c=np.where(on[...,None]>0,shade_under(c,z*.36,on,4.2,16),bg);m=G(on,.8)[...,None];save('coils',c*m+bg*(1-m),.35)
def holo():
    x,y=X,Y
    for f,am,sd in [(.55,.20,203),(1.1,.10,207),(2.0,.035,211)]: x,y=x+am*S(x,y,f,sd),y+am*S(x,y,f,sd+1)
    a=S(x*.8+y*.35,y*1.25-x*.3,.75,221);b=S(x+.2*a,y,1.35,222);q=S(x,y,2.6,223)
    h=.16*np.sqrt(a*a+.010)+.055*np.sqrt(b*b+.02)+.013*q;h=G(h,1.8)
    gy,gx=np.gradient(h);n=unit(np.stack([-gx*H*1.9,-gy*H*1.9,np.ones_like(h)],-1));nx,ny,nz=n[...,0],n[...,1],n[...,2]
    r=2*nz[...,None]*n-np.array([0,0,1.]);rx,ry=r[...,0],r[...,1]                  # what it mirrors: soft lamps in pink, blue and white
    c=ramp(.5+.5*ry+.10*rx,[(0,'f7a6ea'),(.10,'ee4fc4'),(.22,'b85ae0'),(.36,'6a55d0'),(.55,'5a62d6'),(.70,'6a86ea'),(.84,'86c8f4'),(.92,'c9f3fd'),(1,'ffffff')])
    lamp=lambda u,v,s,t=None:np.exp(-(((rx-u)/s)**2+((ry-v)/(t or s))**2))
    c=mixc(c,np.ones_like(c)*L('3f3fb0'),.55*lamp(.25,.25,.30)+.35*lamp(-.55,.55,.22));c=mixc(c,np.ones_like(c)*L('4fd6f4'),.85*lamp(-.62,-.10,.20,.30)+.7*lamp(.80,.35,.16,.3));c=mixc(c,np.ones_like(c)*L('fb58cc'),.6*lamp(.66,-.42,.17)+.75*lamp(-.25,-.72,.30,.12))
    c=mixc(c,np.ones_like(c)*L('ffe2b0'),.5*lamp(.35,-.80,.12));c=c+(.9*lamp(-.40,-.45,.10,.2)+.75*lamp(.55,.02,.05,.35)+.6*lamp(-.82,.35,.07,.3))[...,None]
    film=.5+.5*np.sin(h*40+rx*5+X*2);c=c*(.62+.38*nz)[...,None];c=c*(1+.16*(film[...,None]*np.array([1,-.3,.5])-.1));c=mixc(c,np.ones_like(c)*L('d9c4f6'),.55*sm(.42,-.05,Y+.10*N(X,Y,.8,230)))
    save('holo',c,.12)
globals()[sys.argv[1]]()
