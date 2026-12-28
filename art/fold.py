import sys,re
src=open('/home/claude/r3d/street.py').read(); a=src.index('def folded():'); b=src.index("SOL=('7A2BFF'"); 
from scene import *
s=reset(); M=mats(); exec(src[a:b]); c=folded(); c.rotation_euler=(math.radians(9),0,0)
i=open('/home/claude/r3d/icon.py').read(); x=i.index("w=bpy.data.worlds"); y=i.index("k=coin("); z=i.index("cam=bpy"); exec(i[x:y]+i[z:].replace("(1.35,2.75,1.25)","(.95,2.7,1.15)"))
