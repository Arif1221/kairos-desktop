# picture -> layers/<id>0.webp (16:9), layers/<id>1.webp (R,G: which way it slides; B: how much it shines), <id>.webp (small one)
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter as G
# after: ink.py ember, pour and sweep; solid.py sash, coils and holo; flat.py wing and tunnel. Run in the project's folder with the folder of those drawings (o_*.png)
import sys;I=sys.argv[1]+'/o_%s.png';O='public/pics/'
P={'holo':(27,(1,.35)),'sweep':(28,(1,-.5)),'morpho':(29,(-1,.7)),'ember':(30,(1,.25)),'pour':(31,(.35,1)),'tunnel':(32,None),'sash':(33,(1,-.4)),'coils':(34,(1,.4))}
for id,(n,d) in P.items():
    im=Image.open(I%id).convert('RGB');w,h=im.size
    if w/h>16/9: k=round(h*16/9);im=im.crop(((w-k)//2,0,(w-k)//2+k,h))
    else: k=round(w*9/16);im=im.crop((0,(h-k)//2,w,(h-k)//2+k))
    big=im.resize((1280,720),Image.LANCZOS);big.save(O+f'layers/{id}0.webp',quality=90,method=6);im.resize((288,162),Image.LANCZOS).save(O+id+'.webp',quality=82)
    a=np.asarray(im.resize((640,360),Image.LANCZOS)).astype(float)/255;l=a@[.3,.59,.11];s=G(l,2)
    gy,gx=np.gradient(s);k=11;xx,yy,xy=G(gx*gx,k),G(gy*gy,k),G(gx*gy,k)
    if d:
        d=np.array(d)/np.hypot(*d);t=xx+yy+1e-7 # what's left of the direction once the part across the folds is taken away
        coh=np.sqrt((xx-yy)**2+4*xy**2)/t;th=.5*np.arctan2(2*xy,xx-yy);nx,ny=np.cos(th),np.sin(th);dot=(d[0]*nx+d[1]*ny)*coh**.5
        vx,vy=d[0]-dot*nx,d[1]-dot*ny
    else:
        y,x=np.mgrid[0:360,0:640];vx,vy=(x-640*.4596)/640,(y-360*.5)/640
    vx,vy=G(vx,5),G(vy,5);m=np.hypot(vx,vy).max();sh=G(np.clip((l-np.percentile(l,60))/(np.percentile(l,99)-np.percentile(l,60)),0,1),2)
    f=np.stack([.5+.5*vx/m,.5-.5*vy/m,sh],-1) # y goes up in the drawing
    Image.fromarray((f*255).round().astype('uint8')).save(O+f'layers/{id}1.webp',quality=92,method=6)
