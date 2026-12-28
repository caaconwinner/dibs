import bpy, math, random, sys
from mathutils import Vector, noise, Matrix
T='/home/claude/r3d/tex/'
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.render.threads_mode='AUTO'
    s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.03; s.cycles.max_bounces=6
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    return s
def mat(n,col=(.8,.8,.8),rough=.5,metal=0,**k):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
    return m
def srgb(h): 
    f=lambda c:((c/255+.055)/1.055)**2.4 if c/255>.04045 else c/255/12.92
    return tuple(f(int(h[i:i+2],16)) for i in (0,2,4))
def fillet(p,r,n=10,cyc=False):
    p=[Vector(q) for q in p]; o=[]; N=len(p)
    for i in range(N):
        if not cyc and i in(0,N-1): o.append(p[i]); continue
        a,b,c=p[i-1],p[i],p[(i+1)%N]; d1=(a-b).normalized(); d2=(c-b).normalized(); t=min(r,(a-b).length*.49,(c-b).length*.49); s,e=b+d1*t,b+d2*t
        for k in range(n+1): u=k/n; o.append((1-u)**2*s+2*u*(1-u)*b+u*u*e)
    return o
def link(o,par=None):
    bpy.context.scene.collection.objects.link(o)
    if par: o.parent=par
    return o
def tube(pts,r,m,par=None,cyc=False):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=5; c.use_fill_caps=True; s=c.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=cyc
    for q,p in zip(s.points,pts): q.co=(*p,1)
    c.materials.append(m); return link(bpy.data.objects.new('tube',c),par)
def mesh(n,v,f,m,par=None,uv=None,smooth=True):
    d=bpy.data.meshes.new(n); d.from_pydata(v,[],f); d.materials.append(m)
    if uv:
        l=d.uv_layers.new()
        for lp in d.loops: l.data[lp.index].uv=uv[lp.vertex_index]
    if smooth: d.polygons.foreach_set('use_smooth',[True]*len(d.polygons))
    return link(bpy.data.objects.new(n,d),par)
def ramp(m,stops,scale=1):
    nt=m.node_tree; uv=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.interpolation='CONSTANT'; e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for q,(p,c) in zip(e,stops): q.position=p; q.color=(*srgb(c),1)
    nt.links.new(uv.outputs['UV'],sx.inputs[0]); nt.links.new(sx.outputs[0],r.inputs[0]); b=nt.nodes['Principled BSDF']
    # woven threads: fine ribs along and across
    w=nt.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value=1; mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(9,0,0); nt.links.new(uv.outputs['UV'],mp.inputs[0]); nt.links.new(mp.outputs[0],w.inputs[0])
    w2=nt.nodes.new('ShaderNodeTexWave'); w2.bands_direction='Y'; mp2=nt.nodes.new('ShaderNodeMapping'); mp2.inputs['Scale'].default_value=(0,75,0); nt.links.new(uv.outputs['UV'],mp2.inputs[0]); nt.links.new(mp2.outputs[0],w2.inputs[0]); w2.inputs['Scale'].default_value=1
    ad=nt.nodes.new('ShaderNodeMath'); ad.operation='MULTIPLY'; nt.links.new(w.outputs['Fac'],ad.inputs[0]); nt.links.new(w2.outputs['Fac'],ad.inputs[1])
    bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.35; bp.inputs['Distance'].default_value=.002; nt.links.new(ad.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.35; nt.links.new(r.outputs[0],mx.inputs[6]); nt.links.new(ad.outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],b.inputs['Base Color'])
def mats():
    M={}
    M['alu']=mat('alu',(.72,.73,.74),.28,1); M['arm']=mat('arm',(.82,.82,.8),.35); M['cap']=mat('cap',(.02,.02,.02),.6)
    M['wa']=mat('wa',rough=.5); ramp(M['wa'],[(0,'0E9A58'),(.16,'F6F5EE'),(.3,'0E9A58'),(.44,'F2C21B'),(.56,'0E9A58'),(.7,'F6F5EE'),(.84,'0E9A58')])
    M['wb']=mat('wb',rough=.5); ramp(M['wb'],[(0,'F6F5EE'),(.14,'0E9A58'),(.3,'F6F5EE'),(.7,'0E9A58'),(.86,'F6F5EE')])
    return M
def strap(O,U,V,N,L,x,wid,phase,pitch,off,m,par,sag,rt=.0125):
    """ribbon along V of length L centred at x along U; wraps the tubes at both ends"""
    pts=[]; n=70; A=.0032
    for i in range(15): a=-math.pi*.62+i/14*math.pi*1.12; pts.append((-rt*0+(-math.cos(a) if False else 0)+0,0)) if False else None
    path=[]
    for i in range(14):
        a=math.radians(-120+ i/13*210); path.append((-math.cos(a)*(rt+.002)*1.0, math.sin(a)*(rt+.002)))
    path=[(p,q) for p,q in path]
    for i in range(1,n):
        s=i/n*L; b=min(1,s/.045,(L-s)/.045); b=b*b*(3-2*b); path.append((s,(rt+.002)*(1-b)*.9+b*(A*math.cos(math.pi*(s-off)/pitch+phase*math.pi)+.004)))
    for i in range(14):
        a=math.radians(90-i/13*210); path.append((L+math.cos(a)*(rt+.002), math.sin(a)*(rt+.002)))
    v=[];uv=[];f=[]; d=0; last=None; K=5
    for j,(s,h) in enumerate(path):
        t=min(1,max(0,s/L)); q=(s,h); d+=0 if last is None else math.hypot(q[0]-last[0],q[1]-last[1]); last=q
        for k in range(K):
            c=k/(K-1); xx=x+(c-.5)*wid; ww=sag(xx,t); p=O+U*xx+V*s+N*(h+ww); v.append(p); uv.append((c*.998+.001,d))
    for j in range(len(path)-1):
        for k in range(K-1): a=j*K+k; f.append((a,a+1,a+K+1,a+K))
    o=mesh('strap',v,f,m,par,uv); mo=o.modifiers.new('s','SOLIDIFY'); mo.thickness=.0014; mo.offset=0; return o
def weave(O,U,V,N,W,L,nx,ny,M,par,sag):
    ww=.062; px=(W-.03)/nx; py=(L-.03)/ny; X=[-W/2+.015+px*(i+.5) for i in range(nx)]; Y=[.015+py*(j+.5) for j in range(ny)]
    S=lambda x,t: -sag*(1-(2*x/W)**2)*(1-(2*t-1)**2)
    for i,x in enumerate(X): strap(O,U,V,N,L,x,min(ww,px*.9),i,py,Y[0],M['wa'],par,S)
    O2=O-U*(W/2)
    for j,y in enumerate(Y): strap(O2,V,U,N,W,y,min(ww,py*.9),j+1,px,X[0]+W/2,M['wb'],par,lambda x,t:-sag*(1-(2*t-1)**2)*(1-(2*x/L-1)**2))
def chair(M):
    R=bpy.data.objects.new('chair',None); link(R); a=M['alu']; r=.0125
    tube(fillet([(-.285,.265,.60),(-.285,.335,.0125),(.285,.335,.0125),(.285,.265,.60)],.06),r,a,R)
    tube(fillet([(-.262,-.02,.60),(-.262,-.36,.0125),(.262,-.36,.0125),(.262,-.02,.60)],.06),r,a,R)
    B0,B1=Vector((0,-.165,.345)),Vector((0,-.395,1.0)); bw=.232
    tube(fillet([(-bw,*B0[1:]),(-bw,*B1[1:]),(bw,*B1[1:]),(bw,*B0[1:])],.07),r,a,R)
    F,K=Vector((0,.285,.425)),Vector((0,-.185,.385)); sw=.25
    tube(fillet([(-sw,*F[1:]),(sw,*F[1:]),(sw,*K[1:]),(-sw,*K[1:])],.05,cyc=True),r,a,R,True)
    for s in(-1,1):
        n=26; v=[];f=[]
        for i in range(n):
            t=i/(n-1); y=.36-t*.66; w=.026*math.sqrt(max(0,1-abs(2*t-1)**7))+.002; z=.616+.012*math.sin(t*math.pi); 
            for (u,h) in((-1,0),(-.75,.011),(.75,.011),(1,0),(.7,-.008),(-.7,-.008)): v.append((s*.281+u*w,y,z+h))
        for i in range(n-1):
            for k in range(6): p=i*6+k; q=i*6+(k+1)%6; f.append((p,q,q+6,p+6))
        f.append(tuple(range(5,-1,-1))); f.append(tuple(range((n-1)*6,n*6)))
        o=mesh('arm',v,f,M['arm'],R); o.modifiers.new('b','SUBSURF').render_levels=2
        for(y,z) in((.285,.425),(-.175,.388)):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=.009,location=(s*.268,y,z)); q=bpy.context.object; q.data.materials.append(a); q.parent=R
    V=(B1-B0).normalized(); U=Vector((1,0,0)); N=U.cross(V)*1; N=N if N.y>0 else -N
    weave(B0+V*.045,U,V,N,bw*2,(B1-B0).length-.045,5,7,M,R,.012)
    V=(K-F).normalized(); N=Vector((1,0,0)).cross(V); N=N if N.z>0 else -N
    weave(F,U,V,N,sw*2,(K-F).length,5,5,M,R,.016)
    return R
def coin(M,rad,th,label,ca,cb,emb='SOL',size=.55):
    R=bpy.data.objects.new('coin',None); link(R); n=180; v=[];f=[]
    prof=[(0,th*.32),(.80,th*.32),(.83,th*.5),(.95,th*.5),(.99,th*.42),(1,th*.3),(1,-th*.3),(.99,-th*.42),(.95,-th*.5),(.83,-th*.5),(.80,-th*.32),(0,-th*.32)]
    for i in range(n):
        a=i/n*2*math.pi
        for j,(q,z) in enumerate(prof): rr=rad*q*(1-(.012 if j in(5,6) and i%2 else 0)); v.append((rr*math.cos(a),rr*math.sin(a),z))
    P=len(prof)
    for i in range(n):
        for j in range(P-1): p=i*P+j; q=((i+1)%n)*P+j; f.append((p,p+1,q+1,q))
    m=mat('coin'+label,(1,1,1),.22,1); nt=m.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); g=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-rad; mr.inputs[2].default_value=rad; r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(*srgb(ca),1); r.color_ramp.elements[1].color=(*srgb(cb),1); ad=nt.nodes.new('ShaderNodeVectorMath'); ad.operation='DOT_PRODUCT'; ad.inputs[1].default_value=(.75,.66,0)
    nt.links.new(tc.outputs['Object'],ad.inputs[0]); nt.links.new(ad.outputs['Value'],mr.inputs[0]); nt.links.new(mr.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
    o=mesh('coin',v,f,m,R); o.data.set_sharp_from_angle(angle=.5)
    c=bpy.data.curves.new('txt','FONT'); c.body=emb; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=th*.12; c.bevel_depth=th*.04; c.size=rad*size*2; c.font=bpy.data.fonts.load('/home/claude/r3d/tex/o.ttf'); c.materials.append(mat('ink'+label,srgb('FBF9F2' if emb=='SOL' else '5A2E00'),.4)); 
    t=link(bpy.data.objects.new('txt',c),R); t.location=(0,-rad*.06,th*.36)
    return R
def plate(img,w,h,par=None,th=.003,rough=.45,corner=0):
    m=mat('p'+img,(1,1,1),rough); nt=m.node_tree; i=nt.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(T+img+'.png'); b=nt.nodes['Principled BSDF']; nt.links.new(i.outputs['Color'],b.inputs['Base Color']); nt.links.new(i.outputs['Alpha'],b.inputs['Alpha'])
    n=12; v=[];f=[];uv=[]
    for a in range(n+1):
        for c in range(n+1): x,y=c/n,a/n; v.append(((x-.5)*w,(y-.5)*h,.012*corner*math.sin(x*3+y*2))); uv.append((x,y))
    for a in range(n):
        for c in range(n): p=a*(n+1)+c; f.append((p,p+1,p+n+2,p+n+1))
    return mesh(img,v,f,m,par,uv)
