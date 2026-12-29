import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates as MC, zoom
W,H=1600,900
Y,X=np.mgrid[0:H,0:W].astype(np.float32);X=(X+.5)/H;Y=(Y+.5)/H   # x 0..1.778, y 0..1 down
ASP=W/H
def back(z): return (X-ASP/2)*z+ASP/2,(Y-.5)*z+.5               # the same, seen from z times as far
_c={}
def tex(seed):
    if seed not in _c:
        r=np.random.default_rng(seed).normal(size=(1024,1024));t=G(r,16,mode='wrap');_c[seed]=(t/t.std()).astype(np.float32)
    return _c[seed]
def N(x,y,f=1.,seed=0):              # smooth noise, about -1..1; f: how many features over the height
    return MC(tex(seed),[(y*f*70+seed*14.6)%1024,(x*f*70+seed*6.2)%1024],order=1,mode='grid-wrap')
from scipy.ndimage import spline_filter
_d={}
def S(x,y,f=1.,seed=0):              # the same noise, smooth enough to light
    if seed not in _d: _d[seed]=spline_filter(tex(seed).astype(np.float64),3,mode='grid-wrap').astype(np.float32)
    return MC(_d[seed],[(y*f*70+seed*14.6)%1024,(x*f*70+seed*6.2)%1024],order=3,mode='grid-wrap',prefilter=False)
def F(x,y,f=1.,seed=0,o=4,g=.5):
    v=0;a=1;s=0
    for i in range(o): v=v+a*N(x,y,f*2**i,seed+i);s+=a*a;a*=g
    return v/np.sqrt(s)
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def hexc(h): return np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
def ramp(t,stops):                    # stops: [(at,'rrggbb')]
    p=[s[0] for s in stops];c=np.array([hexc(s[1])**2.2 for s in stops]);return np.stack([np.interp(t,p,c[:,i]) for i in range(3)],-1).astype(np.float32)
def mixc(a,b,t): return a+(b-a)*t[...,None]
def add(c,h,a): return c+(hexc(h)**2.2)[None,None]*a[...,None]
def curl(x,y,steps,f,amp,seed):       # carries every point along a whirling flow
    e=.01
    for k in range(steps):
        d=k*.02;p=lambda u,v:N(u+d,v-d,f,seed)
        dy=(p(x,y+e)-p(x,y-e))/(2*e*f*3);dx=(p(x+e,y)-p(x-e,y))/(2*e*f*3)
        x,y=x+dy*amp/steps,y-dx*amp/steps
    return x,y
def save(name,c,bloom=0,size=(1280,720)):
    if bloom:
        b=np.clip(c-.55,0,3);c=c+bloom*(np.stack([G(b[...,i],14) for i in range(3)],-1)+np.stack([G(b[...,i],50) for i in range(3)],-1))
    c=np.where(c>.8,.8+.2*np.tanh((c-.8)/.4),c)
    im=Image.fromarray((np.clip(c,0,1)**(1/2.2)*255).round().astype('uint8')).resize(size,Image.LANCZOS);im.save(f'o_{name}.png')
