from kit import *
import sys
if sys.argv[1]=='wing': X,Y=back(1.35)
L=lambda h:(hexc(h)**2.2).astype(np.float32)
def gauss(a,m,s): return np.exp(-((a-m)/s)**2)
def wing():
    # veins fan out of a root beyond the corner at the top right; r: from it, a: which way
    dx,dy=2.05-X,Y+.62;r=np.hypot(dx,dy);a=np.arctan2(dy,dx)+.10*np.sin(r*2.0+.4)+.022*S(X,Y,.6,3)
    at=np.array([.30,.445,.56,.70,.82,.935,1.06,1.20,1.36,1.55]);near=np.full(X.shape,9.);cell=np.zeros(X.shape)
    for k,q in enumerate(at):
        w=q+.020*np.sin(r*3.1+k*1.7)+.006*S(r,r*0+k,1.5,5);d=(a-w)*r;near=np.minimum(near,np.abs(d));cell+=d>0
        if k in (1,3,4,6,8):                                        # it forks on the way out
            f0=1.15+.13*(k%3);u=np.clip(r-f0,0,9);fork=w+.075*(1-np.exp(-u*2.6))*(1 if k%2 else -1);d=np.where(r>f0,(a-fork)*r,9.);near=np.minimum(near,np.abs(d))
    wide=.0021+.0018*sm(2.4,.9,r);vein=np.exp(-(near/wide)**2);side=np.exp(-(near/.012)**2)
    rng=np.random.default_rng(1);g=rng.normal(size=(H,W));iy,ix=np.mgrid[0:H,0:W]
    scale=S(a*r*3.2,r*1.0,26,11)*.55+S(a*r*1.0,r*3,20,12)*.45;grit=G(g,.8);grit/=grit.std()
    pleat=S(a*5.0,r*.45,2.3,13)*.62+S(a*12,r*.5,2.0,14)*.38+.25*np.clip(near/.05,0,1)-.2                 # long soft pleats beside the veins
    t=.24+.13*S(X,Y,.8,15)+.075*pleat+.42*(X/ASP-.42)-.10*(Y-.5)
    c=ramp(t,[(0,'3fc4c0'),(.18,'27adc0'),(.34,'1b93cf'),(.48,'1f7bd6'),(.60,'2a56cc'),(.72,'3a37b0'),(.84,'4d1f8e'),(1,'5a1560')])
    c*=np.exp(.52*pleat+.09*scale+.13*grit)[...,None]*1.12
    c=mixc(c,ramp(t,[(0,'c9f6ee'),(.5,'8fdcf2'),(1,'8f9bf0')]),.5*sm(.5,2.3,pleat+.12*scale+.10*grit))
    pink=gauss(X+.35*Y,.42,.085)*sm(.75,.1,Y)+.8*gauss(a,.50,.05)*sm(.9,1.5,X)*sm(.5,.0,Y);c=mixc(c,np.ones_like(c)*L('d9a0ac'),np.clip(pink*(.55+.16*grit),0,.8))
    fire=gauss((a-at[3]-.012)*r,0,.020)*sm(.10,.35,Y)*sm(1.0,.75,Y)+.55*gauss((a-at[5]-.01)*r,0,.012)*sm(.5,.9,Y);c=mixc(c,ramp(np.clip(fire,0,1),[(0,'b0486a'),(.6,'ea7a5a'),(1,'f6a878')]),np.clip(fire*(.85+.2*grit),0,.92))
    red=sm(1.42,1.80,X+.22*(1-Y));c=mixc(c,ramp(sm(-1,1,pleat),[(0,'2a0f55'),(.6,'54217c'),(1,'8a2f6a')])*np.exp(.2*grit+.15*scale)[...,None],red*.75)
    c*=(1-.42*side)[...,None];c=mixc(c,ramp(sm(-1,1,S(r,a,3,17)),[(0,'2a1026'),(1,'6a2c34')]),np.clip(vein*.95,0,1))
    c=mixc(c,np.ones_like(c)*L('d98a78'),.35*np.exp(-((near-.0062)/.0022)**2)*sm(.0,1.2,S(r,a,2,18)))
    c*=(.62+.5*sm(1.25,.2,np.hypot((X-.7)*.8,Y-.5)))[...,None];save('morpho',c,.05)
def tunnel():
    BEND=.85;ex,ey=.93,.500;dx,dy=X-ex,(Y-ey)
    zs=np.geomspace(.55,26,420);ang=np.zeros(X.shape,np.float32);dep=np.full(X.shape,26.,np.float32);sx=np.zeros(X.shape,np.float32);hit=np.zeros(X.shape,bool);fl=np.zeros(X.shape,bool)
    for z in zs:                                                     # follow every line of sight until it meets the wall
        cx,cy=-BEND*min(z/9.,2.2)**2,0;x=dx*z*1.6-cx;y=dy*z*1.6
        out=((np.hypot(x,y*1.02)>1.0)|(y>.62))&~hit
        ang[out]=np.arctan2(y,x)[out];dep[out]=z;sx[out]=x[out];fl[out]=(y>.62)[out];hit|=out
    dep=G(dep,1.0);end=dep>.93*dep.max();gx,gy=float(X[end].mean()),float(Y[end].mean());print('far end',gx/ASP,gy);far=sm(3.,17,dep);lz=np.log(dep)
    run=lambda k,o:S(k,dep*0+o,1,int(31+o))                           # drawn out along the way: nothing in it changes quickly with depth
    slow=lambda k,o,f=1.1:S(k,lz*f+o,1,int(41+o))
    wall=run(ang*9,0)*.45+slow(ang*3.2,1)*.7+run(ang*28,2)*.28;lines=run(ang*46,3)
    c=ramp(.50+.17*wall+.10*(-np.sin(ang))+.07*far,[(0,'031417'),(.2,'083036'),(.38,'115a62'),(.55,'1f8790'),(.7,'4db0b5'),(.85,'9cd8d8'),(1,'e2fbf8')])
    for k,(p,w,d) in enumerate([(-3.05,.030,.8),(-2.86,.012,.7),(-2.62,.045,.75),(-2.45,.012,.5),(-2.12,.06,.85),(-1.92,.02,.6),(-1.05,.030,.6),(-.78,.012,.4),(-.42,.016,.5),(-.10,.030,.7),(.12,.014,.6),(2.95,.020,.7)]): c*=(1-d*gauss(ang,p,w)*(1-far*.7))[...,None]  # the joints between the panels
    c*=np.exp(.10*lines+.05*run(ang*90,4))[...,None]
    c=mixc(c,np.ones_like(c)*L('bdf0ec'),np.clip(.55*gauss(ang,-.62,.20)*sm(-.6,1.4,slow(ang*2,5))+.35*gauss(ang,-2.75,.10)*sm(-.5,1.2,slow(ang*2,6)),0,1)*(1-far))
    lamp=gauss(ang,-1.47,.055)*sm(-.15,.35,np.sin(lz*4.6+.9))+.8*gauss(ang,-1.68,.035)*sm(.1,.6,np.sin(lz*5.5+2.6));c=c+L('e6ffff')*(1.5*lamp*(1-far*.4))[...,None]+L('49c7d6')*(.45*gauss(ang,-1.5,.26)*(1-far))[...,None]
    # floor: rails and sleepers run together into lines
    k=sx;f=ramp(.40+.20*run(k*9,7)+.13*run(k*30,8)+.06*run(k*75,9)+.10*far,[(0,'020d10'),(.25,'07282e'),(.5,'14535a'),(.7,'3a8a90'),(.88,'8fcaca'),(1,'d8f4f0')])
    for p,w,b in [(-.42,.012,1.0),(-.34,.006,.6),(.10,.014,1.1),(.17,.006,.5),(-.08,.008,.35),(.44,.012,.6)]: f=f+L('bfeeee')*(b*gauss(k,p,w)*(.6+.3*slow(k*2,10)))[...,None]
    f=mixc(f,np.ones_like(f)*L('c98d7c'),.6*gauss(k,.32,.09)+.45*gauss(k,-.62,.055));f=mixc(f,np.ones_like(f)*L('b08a35'),.65*gauss(k,-.76,.035))
    c=np.where(fl[...,None],f,c)
    # amber strips along both sides
    st=.62+.38*np.sin(ang*170);left=gauss(ang,2.62,.052);left2=.55*gauss(ang,2.80,.016);right=gauss(ang,.40,.050)*sm(-.05,.35,np.sin(lz*6.2+2.2));am=np.clip((left*(.75+.25*np.sin(lz*2.2+1))+left2+right)*(1-far*.25),0,1.2)
    am=np.where(fl,0,am);c=mixc(c,ramp(np.clip(am*st*1.1,0,1),[(0,'5a3412'),(.4,'d07a1c'),(.75,'ffb040'),(1,'ffe6a0')]),np.clip(am*1.1,0,1))
    c=c+L('ffa030')*(.10*G(am,26))[...,None];glow=np.hypot(X-gx,(Y-gy)*1.2);c=c+L('c8fff8')*(.85*np.exp(-(glow/.045)**1.2)+.18*np.exp(-glow/.16))[...,None]
    # and all of it once more, drawn out from the far end
    out=c.copy();n=9
    for i in range(1,n):
        s=1-.012*i;yy=(gy+(Y-gy)*s)*H-.5;xx=(gx+(X-gx)*s)*H-.5;out+=np.stack([MC(c[...,q],[yy,xx],order=1,mode='nearest') for q in range(3)],-1)
    c=out/n;c*=(.75+.35*sm(1.3,.3,np.hypot((X-ex)*.75,Y-ey)))[...,None];save('tunnel',c,.3)
globals()[sys.argv[1]]()
