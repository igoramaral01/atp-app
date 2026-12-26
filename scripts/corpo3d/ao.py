import bpy,sys;from pose import *
V,T,F,FT=load_obj();o=[]
sex=sys.argv[1];X=rest(sex,.3,-.1)[:13380]/100
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.device='CPU'
me=bpy.data.meshes.new('b');me.from_pydata([(a,-c,b) for a,b,c in X.tolist()],[],F);uv=me.uv_layers.new(name='u');uv.data.foreach_set('uv',T[np.array(FT).ravel()].astype('f').ravel());me.polygons.foreach_set('use_smooth',[True]*len(F))
ob=bpy.data.objects.new('b',me);sc.collection.objects.link(ob);im=bpy.data.images.new('ao',1024,1024);im.colorspace_settings.name='Non-Color'
m=bpy.data.materials.new('m');m.use_nodes=True;n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=im;m.node_tree.nodes.active=n;me.materials.append(m)
w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=.35
bpy.context.view_layer.objects.active=ob;ob.select_set(True);sc.render.bake.margin=8
bpy.ops.object.bake(type='AO');im.filepath_raw=f'{D and "."}/ao_{sex}.png';im.file_format='PNG';im.save()
