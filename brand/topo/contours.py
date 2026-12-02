# usage: contours.py W H BAND out.jpg seed  -> crisp vector topo contours on navy + tri band
import sys, numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
W,H,B=map(int,sys.argv[1:4]); out=sys.argv[4]; seed=int(sys.argv[5]) if len(sys.argv)>5 else 7
rng=np.random.default_rng(seed)
ah=H-B
x=np.linspace(0,W/ah*1.0,1400); y=np.linspace(0,1.0,int(1400*ah/W)+60)
X,Y=np.meshgrid(x,y)
Z=np.zeros_like(X)
# a few broad ridges/hills like the EOP cover field
for _ in range(6):
    cx,cy=rng.uniform(0,x.max()),rng.uniform(-0.5,1.5); s=rng.uniform(1.0,2.4); a=rng.uniform(-1,1)
    Z+=a*np.exp(-((X-cx)**2+(Y-cy)**2)/(2*s*s))
Z+=0.35*np.sin(X*0.9+1.3)*np.cos(Y*1.1)+0.15*X/x.max()
dpi=100
fig=plt.figure(figsize=(W/dpi,ah/dpi),dpi=dpi); ax=fig.add_axes([0,0,1,1]); ax.set_axis_off()
fig.patch.set_facecolor('#0E2033'); ax.set_facecolor('#0E2033')
lw=max(0.9,W/2600)
ax.contour(X,Y,Z,levels=38,colors=[(0.62,0.72,0.86,0.20)],linewidths=lw,antialiased=True,negative_linestyles='solid')
ax.contour(X,Y,Z,levels=8,colors=[(0.62,0.72,0.86,0.32)],linewidths=lw*1.6,antialiased=True,negative_linestyles='solid')
ax.set_xlim(0,x.max()); ax.set_ylim(0,1)
fig.savefig('/tmp/_c.png',dpi=dpi,facecolor=fig.get_facecolor()); plt.close(fig)
from PIL import Image, ImageDraw
c=Image.open('/tmp/_c.png').convert('RGB').resize((W,ah),Image.LANCZOS)
import numpy as np
a=np.asarray(c).astype(float); navy=np.array([14,32,51.])
t=np.clip((np.arange(W)/W-0.08)/0.30,0,1); t=t*t*(3-2*t); f=0.35+0.65*t
a=navy+(a-navy)*f[None,:,None]
c=Image.fromarray(a.clip(0,255).astype('uint8'))
im=Image.new('RGB',(W,H)); im.paste(c,(0,0)); d=ImageDraw.Draw(im)
for i,col in enumerate([(208,33,41),(253,184,51),(46,49,146)]):
    d.rectangle([i*W//3,ah,(i+1)*W//3-1 if i<2 else W,H],fill=col)
im.save(out,quality=90,optimize=True); print(out,W,H)
