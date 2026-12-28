from scene import *
s=reset(); M=mats(); c=chair(M)
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.8,.88,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
def area(p,e,sz,col=(1,1,1),t=(0,0,.5)):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=sz; l.color=col; o=link(bpy.data.objects.new('a',l)); o.location=p; o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
area((2,2.4,2.6),120,1.4); area((-2.5,.8,1.6),35,1.5,(.8,.9,1)); area((0,-2,2.5),60,1)
k=coin(M,.2,.036,'s','8A3FFC','19E3A5'); k.parent=c; k.location=(0,-.035,.63); k.rotation_euler=(math.radians(72),0,math.pi)
cam=bpy.data.cameras.new('c'); cam.lens=70; o=link(bpy.data.objects.new('c',cam)); o.location=(1.35,2.75,1.25); o.rotation_euler=(Vector((0,-.02,.49))-o.location).to_track_quat('-Z','Y').to_euler(); s.camera=o
s.render.film_transparent=True; s.render.resolution_x=s.render.resolution_y=int(sys.argv[1]); s.cycles.samples=int(sys.argv[2]); s.render.filepath='/home/claude/r3d/'+sys.argv[3]; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; bpy.ops.render.render(write_still=True)
