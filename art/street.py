from scene import *
import argparse
P=argparse.ArgumentParser(); P.add_argument('--mode',default='wait'); P.add_argument('--w',type=int,default=960); P.add_argument('--h',type=int,default=214); P.add_argument('--spp',type=int,default=32); P.add_argument('--out',default='s.png'); P.add_argument('--cam',default='0,7.2,.95'); P.add_argument('--at',default='-1.15,0,.62'); P.add_argument('--lens',type=float,default=42); P.add_argument('--sign',default='-1.0,-1.25'); P.add_argument('--f',type=float,default=.75); P.add_argument('--th',type=float,default=.03); P.add_argument('--fx',type=int,default=1)
A=P.parse_args(); V3=lambda t:tuple(float(x) for x in t.split(','))
s=reset(); M=mats(); random.seed(7)
def nz(x,y,z=0,o=4): return sum(noise.noise(Vector((x*2**i,y*2**i,z+i*7)))/2**i for i in range(o))
# ---- ground
g=mat('asph',(.05,.05,.052),.75); nt=g.node_tree; b=nt.nodes['Principled BSDF']; tc=nt.nodes.new('ShaderNodeTexCoord')
def N(t,**k):
    n=nt.nodes.new(t)
    for a,v in k.items():
        if a in n.inputs: n.inputs[a].default_value=v
        else: setattr(n,a,v)
    return n
L=lambda a,b:nt.links.new(a,b)
vo=N('ShaderNodeTexVoronoi',Scale=150); n1=N('ShaderNodeTexNoise',Scale=60,Detail=6); n2=N('ShaderNodeTexNoise',Scale=1.1,Detail=5,Roughness=.6)
for q in(vo,n1,n2): L(tc.outputs['Object'],q.inputs['Vector'])
cr=N('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=(.018,.018,.02,1); cr.color_ramp.elements[1].color=(.13,.13,.13,1); L(vo.outputs['Color'],cr.inputs[0]); 
L(cr.outputs[0],b.inputs['Base Color']); rr=N('ShaderNodeMapRange'); rr.inputs[1].default_value=.42; rr.inputs[2].default_value=.6; rr.inputs[3].default_value=.16; rr.inputs[4].default_value=.8; L(n2.outputs[0],rr.inputs[0]); L(rr.outputs[0],b.inputs['Roughness'])
bp=N('ShaderNodeBump',Strength=.55,Distance=.006); ad=N('ShaderNodeMath',operation='ADD'); L(vo.outputs['Distance'],ad.inputs[0]); L(n1.outputs[0],ad.inputs[1]); L(ad.outputs[0],bp.inputs['Height']); L(bp.outputs[0],b.inputs['Normal'])
mesh('g',[(-30,-30,0),(30,-30,0),(30,12,0),(-30,12,0)],[(0,1,2,3)],g)
# ---- worn paint
def paint(x0,y0,x1,y1):
    m=mat('paint',(.75,.75,.72),.6); t=m.node_tree; q=t.nodes['Principled BSDF']; c=t.nodes.new('ShaderNodeTexCoord'); a=t.nodes.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=9; a.inputs['Detail'].default_value=12; a.inputs['Roughness'].default_value=.72; r=t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=.44; r.inputs[2].default_value=.5
    t.links.new(c.outputs['Object'],a.inputs['Vector']); t.links.new(a.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],q.inputs['Alpha']); mesh('paint',[(x0,y0,.002),(x1,y0,.002),(x1,y1,.002),(x0,y1,.002)],[(0,1,2,3)],m)
paint(-2.15,-1.0,-2.03,.95); paint(2.03,-1.0,2.15,.95); paint(-2.5,.9,-1.7,1.02); paint(1.7,.9,2.5,1.02)
# ---- snow
sn=mat('snow',(.86,.89,.93),.55,Subsurface_Weight=.25,Subsurface_Scale=.04); t=sn.node_tree; q=t.nodes.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value=38; q.inputs['Detail'].default_value=8; p=t.nodes.new('ShaderNodeBump'); p.inputs['Strength'].default_value=.45; p.inputs['Distance'].default_value=.02; c=t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Object'],q.inputs['Vector']); t.links.new(q.outputs[0],p.inputs['Height']); t.links.new(p.outputs[0],t.nodes['Principled BSDF'].inputs['Normal'])
def snowfield(x0,x1,y0,y1,st,fn):
    nx=int((x1-x0)/st)+1; ny=int((y1-y0)/st)+1; v=[(x0+i*st,y0+j*st,fn(x0+i*st,y0+j*st)) for j in range(ny) for i in range(nx)]; f=[]
    for j in range(ny-1):
        for i in range(nx-1):
            a=j*nx+i; k=(a,a+1,a+nx+1,a+nx)
            if max(v[z][2] for z in k)>-.01: f.append(k)
    return mesh('snow',v,f,sn)
def H(x,y):
    e=(-1.02+.16*nz(x*.7,3)-y)/.55; bank=max(0,min(1,e)); bank=bank*bank*(3-2*bank)*(.46+.2*nz(x*.6,y*.6,2)+.07*nz(x*2.6,y*2.6,5)); 
    side=max(0,min(1,(abs(x)-2.25+.25*nz(y*1.2,x))/.5))*(.16+.09*nz(x*1.7,y*1.7,9))*max(0,min(1,(1.0-y)/.4))
    patch=(nz(x*.8,y*1.3,4)-.5)*.05-.004
    return max(bank-.012,side-.012,patch)
snowfield(-7,7,-5,2.6,.035,H)
# ---- parked cars, snowed in
body=mat('car',(.05,.09,.16),.25,.3); glass=mat('gl',(.01,.012,.015),.08); tyre=mat('ty',(.015,.015,.015),.8)
def extr(prof,y0,y1,m,bev,sub=2,disp=0):
    n=len(prof); v=[(x,y0,z) for x,z in prof]+[(x,y1,z) for x,z in prof]; f=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    o=mesh('car',v,f,m); mo=o.modifiers.new('b','BEVEL'); mo.width=bev; mo.segments=4; mo.limit_method='ANGLE'; mo.angle_limit=.3
    if disp: 
        r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.03; r.use_smooth_shade=True; tx=bpy.data.textures.new('d','CLOUDS'); tx.noise_scale=.45; d=o.modifiers.new('d','DISPLACE'); d.texture=tx; d.strength=disp; d.mid_level=.35; o.modifiers.new('sm','SMOOTH').iterations=4
    return o
def car(x,d,col):
    m=mat('c',srgb(col),.3,.2); X=lambda q:x+d*q
    fix=lambda pr:[(X(a),z) for a,z in (pr if d>0 else pr[::-1])]
    extr(fix([(0,.32),(0,.78),(.08,.9),(.95,.95),(1.55,1.38),(3.0,1.40),(3.7,.98),(4.5,.86),(4.55,.32)]),-1.0,.62-.0,m,.07)
    extr(fix([(1.08,.98),(1.6,1.33),(2.95,1.35),(3.55,1.0)]),.6,.626,glass,.01)
    extr(fix([(-.05,.86),(-.02,.99),(.9,1.07),(1.5,1.52),(3.05,1.56),(3.75,1.12),(4.5,1.0),(4.52,.88),(3.7,.94),(3.0,1.36),(1.55,1.34),(.95,.9)]),-1.02,.60,sn,.05,disp=.09)
    for w in(.82,3.75):
        for(r,wd,mm,yy) in((.33,.2,tyre,.55),(.2,.215,M['alu'],.55)):
            bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=wd,location=(X(w),yy,.33),rotation=(math.pi/2,0,0),vertices=64); bpy.context.object.data.materials.append(mm); bpy.ops.object.shade_smooth()
    li=mat('li',(.5,.01,.01),.2,Emission_Color=(1,.03,.02,1),Emission_Strength=1.6 if d>0 else .0) if d>0 else mat('hl',(.8,.8,.75),.1)
    extr(fix([(-.015,.62),(-.015,.76),(.2,.78),(.16,.64)]),.36,.635,li,.015)
car(2.75,1,'8E1F1A'); car(-2.75,-1,'2E4A60')
sm=mat('seam',(0,0,0),.9)
for x0,d in((2.75,1),(-2.75,-1)):
    for q in(1.18,2.3,3.3): tube([(x0+d*q,.625,.40),(x0+d*(q+.02),.632,.93)],.005,sm)
    for q in(2.0,3.05): tube([(x0+d*q,.645,.80),(x0+d*(q+.17),.645,.80)],.012,M['alu'])
    tube([(x0-d*.05,-.9,.45),(x0-d*.05,.60,.45),(x0+d*.35,.66,.45)],.045,M['cap'])
# ---- chair and props
def folded():
    R=bpy.data.objects.new('fold',None); link(R); a=M['alu']; r=.0125; w=.285
    tube(fillet([(-.285,.05,.62),(-.285,.055,.0125),(.285,.055,.0125),(.285,.05,.62)],.06),r,a,R); tube(fillet([(-.262,-.03,.66),(-.262,-.04,.07),(.262,-.04,.07),(.262,-.03,.66)],.06),r,a,R)
    B0=Vector((0,-.005,.36)); V=Vector((0,-.02,1)).normalized(); bw=.232; B1=B0+V*.695
    tube(fillet([(-bw,*B0[1:]),(-bw,*B1[1:]),(bw,*B1[1:]),(bw,*B0[1:])],.07),r,a,R); weave(B0+V*.045,Vector((1,0,0)),V,Vector((0,1,.02)),bw*2,.65,5,7,M,R,.006)
    K=Vector((0,.032,.33)); sw=.25; E=K+Vector((0,.004,.47)); tube(fillet([(-sw,*K[1:]),(sw,*K[1:]),(sw,*E[1:]),(-sw,*E[1:])],.05,cyc=True),r,a,R,True); weave(K,Vector((1,0,0)),Vector((0,0,1)),Vector((0,1,0)),sw*2,.47,5,5,M,R,.006)
    for q in(-1,1):
        v=[];f=[];n=26
        for i in range(n):
            t=i/(n-1); z=.44+t*.60; wd=.026*math.sqrt(max(0,1-abs(2*t-1)**7))+.002
            for(u,h) in((-1,0),(-.75,.011),(.75,.011),(1,0),(.7,-.008),(-.7,-.008)): v.append((q*.281+u*wd,.062+h,z))
        for i in range(n-1):
            for k in range(6): p=i*6+k; e=i*6+(k+1)%6; f.append((p,e,e+6,p+6))
        o=mesh('arm',v,f,M['arm'],R); o.modifiers.new('b','SUBSURF').render_levels=2
    return R
SOL=('7A2BFF','12E0A0')
if A.mode in('wait','bond'):
    c=chair(M); c.rotation_euler=(0,0,.30)
if A.mode=='wait':
    k=coin(M,.205,.036,'s',*SOL); k.parent=c; k.location=(0,-.035,.632); k.rotation_euler=(math.radians(71),0,math.pi)
    p=plate('card',.50,.28,None,corner=1); p.location=(.02,.52,.142); p.rotation_euler=(math.radians(74),.03,math.pi+.22)
if A.mode=='bond':
    for i in range(46):
        r=.085; k=coin(M,r,.017,f't{i}','FFB700','FFE27A','?',.66); a=random.random()*6.28; 
        if i<30: d=random.random()**.7*.17; h=.43+max(0,.2-d*1.05)*(i/30)+.012; k.location=(d*math.cos(a),.05+d*math.sin(a)*.9,h); k.rotation_euler=(random.uniform(-.5,.5),random.uniform(-.5,.5),a); k.parent=c
        else: d=random.uniform(.38,.95); k.location=(d*math.cos(a)*1.15,.15+abs(d*math.sin(a))*.8,.012); k.rotation_euler=(0,0,a)
    k=coin(M,.2,.036,'big','FFB700','FFE27A','?',.66); k.parent=c; k.location=(0,-.03,.70); k.rotation_euler=(math.radians(71),0,math.pi)
    p=plate('card',.50,.28,None,corner=1); p.location=(.02,.52,.142); p.rotation_euler=(math.radians(74),.03,math.pi+.22)
if A.mode=='back':
    c=folded(); c.rotation_euler=(math.radians(13),0,.16); c.location=(.12,-.62,0)
    k=coin(M,.205,.036,'s',*SOL); k.location=(-.40,-.50,.186); k.rotation_euler=(math.radians(76),0,math.pi+.12)
    p=plate('card',.50,.28,None,corner=1); p.location=(.62,.25,.012); p.rotation_euler=(.02,.0,math.pi+.5)
sx,sy=V3(A.sign); tube([(sx,sy-.03,0),(sx+.01,sy-.03,2.6)],.022,M['alu'])
q=plate('sign',.40,.507); q.location=(sx,sy,1.16); q.rotation_euler=(math.pi/2,0,math.pi+.08)
q=plate('red',.40,.267); q.location=(sx,sy,.755); q.rotation_euler=(math.pi/2,0,math.pi+.08)
# shovel
if A.mode!='back':
    wd=mat('wood',(.35,.18,.07),.5); rd=mat('blade',srgb('C81E1E'),.35); bx=1.15; tube([(bx,-1.5,.38),(bx-.16,-1.72,1.32)],.017,wd); tube(fillet([(bx-.23,-1.72,1.32),(bx-.09,-1.72,1.32)],.01),.016,M['cap'])
    v=[(bx+x*.2-.0,-1.42-.05*(1-x*x)-z*.12,.12+z*.4) for z in(0,.5,1) for x in(-1,-.5,0,.5,1)]; o=mesh('bl',v,[(j*5+i,j*5+i+1,j*5+i+6,j*5+i+5) for j in range(2) for i in range(4)],rd); o.modifiers.new('s','SOLIDIFY').thickness=.006
# ---- night
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.10,.16,.32,1); w.node_tree.nodes['Background'].inputs[1].default_value=.42
def lamp(kind,p,e,col,t=(0,0,.4),size=.3,ang=1.2,bl=.6):
    l=bpy.data.lights.new('l',kind); l.energy=e; l.color=col
    if kind=='SPOT': l.spot_size=ang; l.spot_blend=bl; l.shadow_soft_size=size
    if kind=='AREA': l.size=size
    o=link(bpy.data.objects.new('l',l)); o.location=p; o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
lamp('SPOT',(1.6,2.6,5.2),1500,(1,.87,.70),(0,-.2,.3),.12,1.05,.8); lamp('AREA',(-4,3,3.2),110,(.45,.62,1),(0,0,.5),2); lamp('SPOT',(-1,-5,4.5),700,(.7,.82,1),(0,0,.5),.2,1.0)
bl=mat('bld',(.075,.08,.10),.9); X=-26
while X<26:
    wd=random.uniform(4,8); hh=random.uniform(3.2,8); y=-15+random.uniform(-2,1); bpy.ops.mesh.primitive_cube_add(size=1,location=(X+wd/2,y,hh/2)); o=bpy.context.object; o.scale=(wd-.3,3,hh); o.data.materials.append(bl); zz=.9
    while zz<hh-.5:
        xx=X+.6
        while xx<X+wd-.9:
            if random.random()<.42:
                c_=random.choice([(1,.62,.28),(1,.75,.45),(1,.55,.2),(.75,.88,1)]); m=mat('w',(0,0,0),1,Emission_Color=(*c_,1),Emission_Strength=random.uniform(.5,2.6)); mesh('w',[(xx,y+1.52,zz),(xx+.55,y+1.52,zz),(xx+.55,y+1.52,zz+.8),(xx,y+1.52,zz+.8)],[(0,1,2,3)],m)
            xx+=1.05
        zz+=1.35
    X+=wd
for x in(-9,-3.2,4.4,10.5):
    m=mat('bk',(0,0,0),1,Emission_Color=(1,.72,.4,1),Emission_Strength=60); bpy.ops.mesh.primitive_uv_sphere_add(radius=.09,location=(x,-11,3.3)); bpy.context.object.data.materials.append(m)
if A.fx:
    fl=mat('fl',(.95,.97,1),.8,Emission_Color=(.9,.95,1,1),Emission_Strength=.12); bpy.ops.mesh.primitive_ico_sphere_add(radius=1,subdivisions=1); b0=bpy.context.object; b0.data.materials.append(fl); me=b0.data; b0.scale=(0,0,0)
    for i in range(520): o=link(bpy.data.objects.new('f',me)); r=random.uniform(.004,.009); o.scale=(r,r,r); o.location=(random.uniform(-6,6),random.uniform(-3.5,4.6),random.uniform(.05,3))
cam=bpy.data.cameras.new('c'); cam.lens=A.lens; o=link(bpy.data.objects.new('c',cam)); o.location=V3(A.cam); at=Vector(V3(A.at)); cam.sensor_width=36; o.rotation_euler=(at-o.location).to_track_quat('-Z','Y').to_euler(); s.camera=o; cam.dof.use_dof=True; cam.dof.focus_distance=(Vector((0,.2,.5))-o.location).length; cam.dof.aperture_fstop=A.f
s.render.resolution_x=A.w; s.render.resolution_y=A.h; s.cycles.samples=A.spp; s.cycles.adaptive_threshold=A.th; s.render.filepath='/home/claude/r3d/'+A.out; s.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
