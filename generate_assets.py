"""Generate original Vibe Blocks meshes with Blender 4.x.
blender -b -t 4 --python generate_assets.py -- --output . [--render]
No textures, source photos, logos, add-ons or external dependencies.
"""
import argparse,base64,gzip,json,math,sys
from pathlib import Path
import bpy
from mathutils import Vector

args=argparse.ArgumentParser()
args.add_argument('--output',default='.')
args.add_argument('--render',action='store_true')
args.add_argument('--pink-hatchback',action='store_true')
args.add_argument('--only-avatar',action='store_true')
args.add_argument('--walk-rig',action='store_true')
args.add_argument('--walk-preview',action='store_true',help='Save an actual keyframed Blender walk cycle when generating only the avatar')
args.add_argument('--original-avatar-json',type=Path,help='Reorder the existing game mesh byte-exactly for its rig without changing its vertices or baked colors')
o=args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
dest=Path(o.output).resolve();dest.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if not collection.objects and not collection.children:
        bpy.data.collections.remove(collection)
scene=bpy.context.scene
assets={}
materials={}
group=None
alt={}
def material(name,hexcode,accent=False):
    rgb=tuple(int(hexcode[i:i+2],16)/255 for i in [0,2,4])
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*(x**2.2 for x in rgb),1)
    m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=m.diffuse_color
    m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.67
    m['webRGB']=rgb
    if accent:m['webAccent']=True
    materials[name]=m
    return m
fabric=material('Jacket turquoise','31B7AA',True)
sleeve=material('Warm canvas sleeves','FFF2D7')
rib=material('Jacket piping','20877E',True)
shirt=material('Soft apricot shirt','FFBB76')
denim=material('Midnight jeans','445681')
denimedge=material('Turned-up cuffs','667AA4')
skin=material('Warm sienna skin','D28D63')
skinshadow=material('Skin detail','B86A55')
hair=material('Dark brown hair','352B3D')
hairtip=material('Top hair tint','483746')
sole=material('Sneaker soles','E8EFE5')
suede=material('Restrained aqua sneaker','4AAEAD')
iris=material('Warm near-black','252536')
cream=material('Vanilla','F9E9CC')
shade=material('Deep petroleum','243D4C')
tire=material('Rubber charcoal','2A303B')
rim=material('Brushed alloy','D5E4E6')
riminner=material('Alloy shadows','809FAB')
glass=material('Blue glass','385F74')
reflex=material('Glass glint','7CBCC7')
red=material('Tail lights','FF6766')
yellow=material('Warm headlights','FFF1AF')
navy=material('Blue skirt','396779')
mint=material('Rose cab body','EB77AD') if o.pink_hatchback else material('Lagoon hatchback','56CABC')
mint_hi=material('Rose cab bright panels','FFA5C8') if o.pink_hatchback else material('Lagoon panels','82DDD0')
mint_lo=material('Rose cab lower trim','B95786') if o.pink_hatchback else material('Lagoon bumper','36958F')
frost=material('Roof cream','FFECBF')
amber=material('Marigold pickup','F4A454')
amber_hi=material('Marigold curved hood','FFC674')
amber_lo=material('Marigold arch','D57851')
wood=material('Bed planks','A06354')
van=material('Hawthorn delivery lilac','A89BDE')
vanhi=material('Hawthorn roof lilac','C4B9F4')
vanlo=material('Hawthorn skirt','786CAF')
vanstripe=material('Hawthorn stripe','F49FA1')
wall=material('Shop warm chalk','FFDDAF')
trim=material('Shop pale edge','FCEBCB')
shopcoral=material('Shop terra cotta','E47973')
shopred=material('Shop red shade','BE5D63')
shopmint=material('Awning mint','60B6AA')
shopmintdark=material('Awning below','45968D')
pot=material('Clay planter','CC7465')
leaf=material('Olive foliage','77AE66')
leafhi=material('Foliage highlights','A5CE7C')
loam=material('Potted earth','805B51')
pinkflower=material('Pink blossoms','EF9EAE')
bluewall=material('Cottage light blue','8FCBD9')
blueedge=material('Cottage slate trim','4D728B')
roof=material('Cottage violet roof','756A9D')
roofhi=material('Tile ridges','8C80B4')
stagemat=material('Presentation floor','DCECE4')
def use_asset(name,label):
    global group
    group=bpy.data.collections.new(label)
    scene.collection.children.link(group)
    assets[name]={'group':group,'label':label}
def finish_obj(obj,name,mat):
    obj.name=name
    for collection in list(obj.users_collection):collection.objects.unlink(obj)
    group.objects.link(obj)
    obj.data.materials.append(mat)
    return obj
def bevel(obj,width,segments=2):
    if width:
        b=obj.modifiers.new('Softened edges','BEVEL');b.width=width;b.segments=segments;b.limit_method='ANGLE'
    return obj
def block(name,at,dims,mat,r=0,segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at)
    ob=bpy.context.object;ob.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return bevel(finish_obj(ob,name,mat),r,segments)
def ball(name,at,dims,mat,segments=12,rings=6):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=1,location=at)
    ob=bpy.context.object;ob.scale=tuple(x/2 for x in dims)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish_obj(ob,name,mat)
    for face in ob.data.polygons:face.use_smooth=True
    return ob
def rod(name,p1,p2,rad,mat,vertices=10,r2=None,edge=0):
    a=Vector(p1);b=Vector(p2);d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=rad,radius2=rad if r2 is None else r2,depth=d.length,location=(a+b)*.5)
    ob=bpy.context.object;ob.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    return bevel(finish_obj(ob,name,mat),edge,1)
def capsule(name,a,b,r,mat):
    rod(name+' center',a,b,r,mat,10)
    for label,p in [(' upper',a),(' lower',b)]:
        ball(name+label,p,(2*r,2*r,2*r),mat,10,5)
def poly(name,coords,faces,mat):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(coords,[],faces);mesh.update()
    idx=bpy.data.objects.new(name,mesh);group.objects.link(idx);mesh.materials.append(mat)
    return idx
def patch(name,coords,mat):
    return poly(name,coords,[tuple(range(len(coords)))],mat)
def rings(name,sections,mat):
    # Section fields: y, half-width, lower z, shoulder z, middle top z.
    # Sections travel back (-Y) to front (+Y); broad, bevelled shoulder and lower skirt.
    verts=[];faces=[]
    for y,w,lo,shoulder,hi in sections:
        verts.extend([(-w*.86,y,lo),(w*.86,y,lo),(w,y,lo+.09),(w,y,shoulder),(w*.74,y,hi),(-w*.74,y,hi),(-w,y,shoulder),(-w,y,lo+.09)])
    for k in range(len(sections)-1):
        for j in range(8):
            faces.append((k*8+j,(k+1)*8+j,(k+1)*8+(j+1)%8,k*8+(j+1)%8))
    faces.extend((tuple(range(8)),tuple(range(len(verts)-1,len(verts)-9,-1))))
    return poly(name,verts,faces,mat)
def cabin(name,sections,mat):
    # Ring cross-section: y, half-width at belt, belt height, width at roof, roof height.
    verts=[];faces=[]
    for y,bw,bz,tw,tz in sections:
        verts.extend([(-bw,y,bz),(bw,y,bz),(tw,y,tz),(-tw,y,tz)])
    for k in range(len(sections)-1):
        for j in range(4):faces.append((k*4+j,(k+1)*4+j,(k+1)*4+(j+1)%4,k*4+(j+1)%4))
    faces.extend((tuple(range(4)),tuple(range(len(verts)-1,len(verts)-5,-1))))
    return poly(name,verts,faces,mat)
def line(name,points,r,mat):
    for i,(a,b) in enumerate(zip(points,points[1:])):
        rod(name+str(i),a,b,r,mat,7)

use_asset('avatar','01 · Harbour Kid — playable avatar')
ball('Soft jacket body',(0,0,.91),(.61,.42,.67),fabric,14,7)
block('Shoulders',(0,.01,1.08),(.54,.32,.28),fabric,.105,3)
block('Hem',(0,0,.653),(.51,.34,.11),rib,.043)
block('Apricot shirt inset',(0,.201,.999),(.19,.035,.385),shirt,.012)
block('Slim left lapel',(-.107,.22,1.018),(.055,.029,.37),rib,.007)
block('Slim right lapel',(.107,.22,1.018),(.055,.029,.37),rib,.007)
for sign in [-1,1]:
    x=sign
    capsule('Canvas sleeve',(x*.283,.012,1.13),(x*.397,.004,.79),.088,sleeve)
    rod('Sleeve cuff',(x*.395,.005,.81),(x*.408,.006,.743),.085,rib,10,.080,.012)
    ball('Friendly mitten',(x*.411,.019,.692),(.17,.175,.175),skin,10,5)
    ball('Thumb',(x*.367,.081,.695),(.075,.08,.102),skin,8,4)
    capsule('Denim legs',(x*.127,0,.665),(x*.137,0,.176),.119,denim)
    block('Rolled denim cuff',(x*.137,.005,.196),(.24,.23,.087),denimedge,.026)
    block('Shoe outsole',(x*.138,.061,.041),(.245,.347,.071),sole,.027)
    ball('Rounded sneaker',(x*.138,.071,.106),(.228,.322,.16),suede,12,6)
    block('Sneaker toe cap',(x*.138,.186,.095),(.21,.105,.087),sole,.038)
    for k in range(2):
        rod('Lace',(x*.138-.053,.079+.035*k,.176),(x*.138+.053,.08+.035*k,.176),.009,sleeve,7)
    line('Inset pocket',[(x*.222,.155,.852),(x*.166,.183,.798)],.012,rib)
block('Waist seat',(0,-.013,.655),(.47,.32,.155),denim,.07)
rod('Neck',(0,.011,1.176),(0,.011,1.321),.10,skin,10)
ball('Round expressive face',(0,.008,1.447),(.52,.435,.514),skin,16,8)
for x in [-1,1]:
    ball('Rounded ear',(x*.244,.012,1.439),(.093,.099,.151),skin,10,5)
    ball('Ear inner',(x*.258,.058,1.438),(.047,.031,.072),skinshadow,8,4)
ball('Hair back',(0,-.082,1.501),(.548,.4,.429),hair,14,7)
ball('Side-swept crown',(-.018,.007,1.624),(.53,.423,.241),hair,16,7)
f=ball('Asymmetric curl',(-.135,.153,1.597),(.242,.167,.178),hairtip,12,6)
f.rotation_euler.y=-.28
f=ball('Side-swept quiff',(.081,.154,1.653),(.252,.163,.158),hair,12,6)
f.rotation_euler.y=.28
for x in [-1,1]:
    ball('Soft brows',(x*.086,.205,1.515),(.071,.036,.023),hair,8,4)
    ball('Bright eye',(x*.084,.214,1.468),(.052,.026,.067),iris,10,5)
    ball('Eye catchlight',(x*.084-.011,.228,1.482),(.018,.012,.02),sleeve,8,4)
ball('Button nose',(0,.227,1.424),(.092,.082,.067),skin,10,5)
line('Curved smile',[(-.048,.21,1.381),(-.025,.222,1.370),(.026,.222,1.372),(.047,.21,1.384)],.01,skinshadow)
for z in [.766,.832]:
    ball('Snap button',(.042,.23,z),(.031,.02,.031),sleeve,8,4)

if not o.only_avatar:
    def wheels(width,length):
        for xsign in [-1,1]:
            for y in [-length,length]:
                x=width*xsign
                rod('Rounded rubber tire',(x-.132,y,.312),(x+.132,y,.312),.307,tire,16,edge=.028)
                q=x+.139*xsign
                rod('Inset alloy wheel',(q-.012*xsign,y,.312),(q+.009*xsign,y,.312),.203,riminner,16,edge=.012)
                for i in range(5):
                    a=math.tau*i/5
                    p=(q+.015*xsign,y+.05*math.cos(a),.312+.05*math.sin(a))
                    t=(q+.015*xsign,y+.163*math.cos(a),.312+.163*math.sin(a))
                    rod('Rim spoke',p,t,.026,rim,7)
                rod('Hub cap',(q+.014*xsign,y,.312),(q+.031*xsign,y,.312),.064,rim,12,edge=.01)
    def lights(yfront,yback,trimcolor,frontz=.51,backz=.56,hatch=True):
        for x in [-1,1]:
            block('Front headlamp',(x*.442,yfront,frontz),(.272,.093,.132),yellow,.043)
            block('Back lamp',(x*.48,yback,backz),(.218,.088,.10),red,.033)
        block('Nose grille',(0,yfront+.028,frontz-.018),(.54,.061,.126),shade,.036)
        for z in [frontz-.035,frontz+.007]:
            block('Grille fillet',(0,yfront+.064,z),(.445,.018,.014),riminner,.006)
        block('Front bump-stop',(0,yfront-.015,frontz-.222),(1.23,.117,.103),trimcolor,.049)
        block('Rear bumper',(0,yback+.023,backz-.214),(1.23,.118,.10),trimcolor,.047)
        block('Number plate mount',(0,yback-.045,backz-.075),(.335,.04,.12),shade,.016)
        block('Unmarked number plate',(0,yback-.07,backz-.074),(.264,.021,.077),cream,.012)
    def cabin_glass(back_y,front_y,z0,z1,bottomw,topw,roofback,rooffront,trimcolor,side_ranges,name_is_round_compact=False):
        # Insets are actual surface quads, set just outside the original cabin slope.
        if name_is_round_compact:
            patch('Front windshield',[
              (-bottomw*.86,front_y+.013,z0+.038),(bottomw*.86,front_y+.013,z0+.038),
              (topw*.88,rooffront+.015,z1-.035),(-topw*.88,rooffront+.015,z1-.035)],glass)
            patch('Windshield reflection',[
              (-.28,front_y+.027,z0+.046),(-.24,front_y+.029,z0+.046),
              (.02,rooffront+.032,z1-.041),(-.014,rooffront+.032,z1-.041)],reflex)
        else:
            inset=.02
            low_z,high_z=z0+.038,z1-.035
            def front_at(z):
                return front_y+(rooffront-front_y)*((z-z0)/(z1-z0))+inset
            patch('Front windshield',[
              (-bottomw*.86,front_at(low_z),low_z),(bottomw*.86,front_at(low_z),low_z),
              (topw*.88,front_at(high_z),high_z),(-topw*.88,front_at(high_z),high_z)],glass)
            patch('Windshield reflection',[
              (-.28,front_at(low_z+.006)+.007,low_z+.006),(-.24,front_at(low_z+.006)+.007,low_z+.006),
              (.02,front_at(high_z-.006)+.007,high_z-.006),(-.014,front_at(high_z-.006)+.007,high_z-.006)],reflex)
        patch('Rear windshield',[
          (-bottomw*.84,back_y-.019,z0+.036),(-topw*.84,roofback-.019,z1-.035),
          (topw*.84,roofback-.019,z1-.035),(bottomw*.84,back_y-.019,z0+.036)],glass)
        for x in [-1,1]:
            for lo,hi,blo,bhi in side_ranges:
                patch('Side glazing',[(x*(bottomw+.012),blo,z0+.025),(x*(bottomw+.012),bhi,z0+.025),(x*(topw+.014),hi,z1-.026),(x*(topw+.014),lo,z1-.026)],glass)
            block('Door handle',(x*(bottomw+.064),.235,z0-.087),(.061,.193,.041),shade,.016)
            stem=(x*.661,front_y-.035,z0+.109)
            rod('Mirror stem',(x*(bottomw-.03),front_y-.02,z0+.069),stem,.035,shade,8)
            block('Side mirror',(x*.705,front_y-.019,z0+.109),(.160,.134,.097),trimcolor,.032)

    use_asset('hatchback','02 · Rosa coupé — rounded hatchback' if o.pink_hatchback else '02 · Lagoon — rounded hatchback')
    wheels(.632,.883)
    rings('Rounded two-tone hatchback body',[(-1.43,.57,.327,.573,.644),(-1.29,.695,.276,.683,.757),(-.62,.725,.248,.707,.808),(.52,.711,.256,.690,.805),(1.22,.683,.285,.603,.686),(1.40,.56,.337,.509,.586)],mint)
    rings('Distinct softly rounded hood',[(.62,.597,.639,.725,.783),(1.01,.579,.613,.675,.742),(1.28,.512,.592,.637,.681),(1.37,.46,.566,.601,.623)],mint_hi)
    cabin('Pale compact hatch roof',[(-1.13,.590,.746,.564,.748),(-.93,.607,.746,.526,1.171),(-.72,.612,.746,.531,1.309),(.23,.601,.746,.523,1.309),(.63,.589,.746,.578,.748)],frost)
    cabin_glass(-1.105,.623,.75,1.305,.60,.528,-.75,.252,mint,[(-.666,-.207,-1.05,-.247),(-.133,.251,-.174,.585)],True)
    for x in [-1,1]:
        block('Side rocker',(x*.683,0,.336),(.114,1.084,.111),mint_lo,.04)
        block('Shoulder brightwork',(x*.715,.124,.692),(.043,1.331,.033),mint_hi,.013)
    lights(1.386,-1.414,mint_lo,.525,.590)
    block('Rear spoiler',(0,-1.173,.936),(1.032,.176,.057),frost,.026)

    use_asset('pickup','03 · Marigold — open-bed pickup')
    wheels(.677,.948)
    rings('Pickup chassis',[(-1.59,.65,.309,.606,.681),(-1.46,.747,.268,.678,.743),(-.54,.744,.265,.674,.744),(.67,.723,.267,.673,.758),(1.37,.688,.292,.599,.667),(1.52,.604,.328,.553,.605)],amber)
    rings('Marigold hood',[(.65,.630,.653,.713,.773),(1.23,.612,.619,.674,.745),(1.49,.50,.578,.624,.665)],amber_hi)
    block('Open bed floor',(0,-1.035,.737),(1.188,.879,.077),wood,.035)
    for x in [-.632,.632]:
        block('Bed rail',(x,-1.06,.891),(.237,.965,.35),amber,.081)
        block('Bed edge bright',(x,-1.05,1.053),(.159,.91,.05),amber_hi,.022)
    for i in range(1,6):
        x=-.49+i*.163;block('Bed liner rib',(x,-1.05,.786),(.019,.766,.018),shade,.005)
    block('Tailgate', (0,-1.496,.855),(1.106,.151,.30),amber_hi,.045)
    block('Tailgate handle',(0,-1.578,.943),(.205,.033,.055),amber_lo,.022)
    cabin('Upright two-seat cab',[(-.569,.627,.762,.536,1.290),(-.382,.628,.762,.537,1.398),(.282,.607,.762,.521,1.391),(.715,.591,.762,.555,.766)],amber_hi)
    cabin_glass(-.556,.715,.762,1.391,.608,.526,-.407,.282,amber,[(-.421,.215,-.549,.625)])
    for x in [-1,1]:
        block('Angled rocker',(x*.714,.035,.351),(.122,1.10,.146),amber_lo,.045)
    lights(1.491,-1.591,amber_lo,.549,.618,False)

    use_asset('van','04 · Hawthorn — delivery mini van')
    wheels(.669,.91)
    rings('Rounded van base',[(-1.522,.64,.325,.598,.723),(-1.405,.737,.263,.678,.765),(-.56,.747,.265,.702,.793),(.60,.727,.260,.703,.794),(1.30,.684,.273,.609,.706),(1.48,.57,.311,.548,.619)],van)
    cabin('Tall pastel van canopy',[(-1.375,.623,.724,.512,1.332),(-1.21,.651,.723,.551,1.463),(.31,.625,.724,.524,1.46),(.805,.586,.725,.576,.731)],vanhi)
    cabin_glass(-1.356,.805,.725,1.46,.625,.531,-1.20,.31,van,[(-1.123,-.374,-1.305,-.381),(-.278,.273,-.302,.727)])
    for x in [-1,1]:
        block('Rose coach line',(x*.728,-.05,.620),(.047,2.088,.065),vanstripe,.016)
        block('Low side sills',(x*.713,-.011,.347),(.118,1.133,.11),vanlo,.031)
    lights(1.457,-1.475,vanlo,.550,.614)
    block('Roof freight panel',(0,-.429,1.443),(.912,1.083,.095),vanhi,.032)

    def gable(name,width,depth,basez,peakz,mat,over=.13):
        w=width/2;y=depth/2
        return poly(name,[(-w,-y,basez),(w,-y,basez),(0,-y,peakz),(-w,y,basez),(w,y,basez),(0,y,peakz)],
                   [(0,2,1),(3,4,5),(0,3,5,2),(1,2,5,4),(0,1,4,3)],mat)
    def front_window(name,x,y,z,w,h,border=trim):
        block(name+' frame',(x,y,z),(w,.14,h),border,.036)
        block(name+' glass',(x,y+.082,z),(w-.11,.048,h-.115),glass,.028)
        block(name+' sill',(x,y+.13,z-h/2+.011),(w+.11,.214,.067),border,.022)
        block(name+' crossbar',(x,y+.112,z),(w-.045,.044,.035),border,.008)
        block(name+' mullion',(x,y+.113,z),(.042,.046,h-.042),border,.01)
        patch(name+' reflection',[(x-w*.37,y+.138,z-h*.27),(x-w*.29,y+.138,z-h*.27),(x-w*.06,y+.138,z+h*.38),(x-w*.13,y+.138,z+h*.38)],reflex)
    def side_window(name,x,y,z,w,h,border=trim):
        block(name+' frame',(x,y,z),(.133,w,h),border,.036)
        block(name+' glass',(x+math.copysign(.082,x),y,z),(.046,w-.11,h-.113),glass,.026)
        block(name+' sill',(x+math.copysign(.084,x),y,z-h/2),(.188,w+.118,.07),border,.022)
        block(name+' divider',(x+math.copysign(.108,x),y,z),(.039,.039,h-.035),border,.01)
    def door(name,x,y,height,w,paint,border=trim):
        block(name+' frame',(x,y,height/2),(w+.14,.158,height),border,.045)
        block(name+' door',(x,y+.095,height/2),(w,.08,height-.096),paint,.039)
        block(name+' glass',(x,y+.154,height*.65),(w*.66,.031,height*.49),glass,.022)
        block(name+' mullion',(x,y+.179,height*.65),(.045,.037,height*.492),border,.008)
        block(name+' lower inset',(x,y+.164,height*.22),(w*.69,.037,height*.245),border,.027)
        ball(name+' brass handle',(x+w*.353,y+.19,height*.478),(.077,.076,.075),yellow,9,4)
    def planter(x,y,size=1):
        rod('Terracotta planter',(x,y,.03),(x,y,.4*size),.23*size,pot,10,.31*size,.027)
        rod('Planter lip',(x,y,.367*size),(x,y,.418*size),.315*size,pot,10,edge=.016)
        rod('Visible potting soil',(x,y,.414*size),(x,y,.428*size),.268*size,loam,10)
        for dx,dy,z,rr,m in [(0,0,.49,.42,leaf),(.13,0,.65,.29,leafhi),(-.088,.08,.70,.29,leaf),(.045,-.071,.81,.234,leafhi)]:
            ball('Soft round leaves',(x+dx*size,y+dy*size,z*size),(rr*size,rr*size,rr*size),m,8,4)
        for dx,dy,z in [(-.093,.097,.753),(.13,.105,.739),(.066,-.066,.867)]:
            ball('Pastel blossom',(x+dx*size,y+dy*size,z*size),(.121*size,.122*size,.109*size),pinkflower,7,4)

    use_asset('storefront','05 · Apricot Corner — pastel café storefront')
    block('Setback limestone curb',(0,0,.111),(5.10,4.35,.221),trim,.086)
    block('Rounded shop structure',(0,-.078,1.695),(4.77,3.98,3.30),wall,.134)
    block('Side frieze',(0,-.078,3.171),(4.94,4.06,.228),shopcoral,.062)
    block('Roof architrave',(0,-.08,3.357),(5.07,4.26,.196),trim,.052)
    block('Terracotta roof parapet',(0,-.078,3.545),(4.96,4.1,.252),shopcoral,.05)
    block('Roof surface',(0,-.1,3.643),(4.56,3.752,.069),shopred,.025)
    block('Central setback rooftop cap',(0,-.45,3.776),(1.5,1.05,.17),shopcoral,.06)
    block('Colonade left',(-2.141,1.986,1.48),(.217,.158,2.52),shopcoral,.034)
    block('Colonade right',(2.141,1.986,1.48),(.217,.158,2.52),shopcoral,.034)
    front_window('Large left display window',-1.29,1.989,1.442,1.555,1.655)
    front_window('Large right display window',1.30,1.989,1.442,1.555,1.655)
    door('Apricot shop entry',0,1.968,2.4,.849,shopmint)
    block('Shop threshold',(0,2.197,.169),(1.052,.42,.153),trim,.045)
    block('Decorative coral fascia',(0,2.012,2.981),(3.99,.137,.37),shopcoral,.049)
    block('Pale inset on fascia',(0,2.095,2.983),(1.502,.034,.231),cream,.042)
    for i in [-1,0,1]:
        ball('Painted fascia ornaments',(i*.22,2.12,2.981),(.087,.027,.087),shopcoral,8,4)
    for i in range(13):
        x=-2.055+i*.319;y1=2.04;y2=2.682
        poly('Striped canvas canopy',[(x,y1,2.765),(x+.322,y1,2.765),(x+.322,y2,2.527),(x,y2,2.527),(x,y1,2.727),(x+.322,y1,2.727),(x+.322,y2,2.489),(x,y2,2.489)],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(3,2,6,7)],shopmint if i%2==0 else cream)
        block('Awning scallop',(x+.159,y2-.019,2.466),(.32,.08,.19),shopmint if i%2==0 else cream,.035)
    for x in [-2.397,2.397]:
        side_window('Side café window',x,.349,1.584,1.315,1.42)
        side_window('Side frosted service window',x,-1.069,1.558,.81,1.29)
    for x in [-2.09,2.075]:planter(x,2.245,.84)

    use_asset('cottage','06 · Bluebell — seaside cottage')
    block('Cottage foundation',(0,0,.121),(4.755,4.406,.238),trim,.085)
    block('Cottage clapboard mass',(0,-.033,1.733),(4.515,4.173,3.321),bluewall,.119)
    gable('Gable end walls',4.49,4.12,3.31,5.08,bluewall)
    for i in range(1,8):
        z=.385+i*.354
        block('Front clapboard seam',(0,2.054,z),(4.42,.073,.043),trim,.011)
    for x in [-2.194,2.194]:
        block('Vertical corner board',(x,2.084,1.75),(.132,.137,3.065),trim,.022)
    for x in [-1.34,1.36]:
        front_window('Cottage ground window',x,2.105,1.627,1.22,1.435)
        for xx in [x-.727,x+.727]:
            block('Pastel shutter',(xx,2.189,1.627),(.195,.1,1.391),blueedge,.031)
            for i in range(5):block('Shutter louver',(xx,2.247,1.136+i*.239),(.161,.041,.046),bluewall,.011)
    door('Cottage front door',0,2.105,2.20,.839,shopcoral)
    block('Sunlit door step',(0,2.275,.135),(1.227,.527,.141),trim,.044)
    front_window('Gable window',0,2.119,3.86,.88,.79)
    # Two broad bevelled roof panels follow the gable and overhang the walls.
    pitch=math.atan2(1.765,2.42)
    for side in [-1,1]:
        ob=block('Violet roof slope',(side*1.181,-.033,4.223),(math.hypot(2.42,1.766),4.585,.226),roof,.043)
        ob.rotation_euler.y=side*pitch
        def roofz(x):return 5.075-(abs(x)/2.42)*1.77
        for i in range(1,7):
            x=side*.337*i
            block('Raised roof standing seam',(x,-.035,roofz(x)+.126),(.058,4.568,.066),roofhi,.019)
    block('Covered roof ridge',(0,-.033,5.128),(.185,4.607,.146),roofhi,.051)
    block('Cozy chimney',(1.202,-.811,4.753),(.481,.478,1.20),shopcoral,.033)
    block('Cozy chimney cap',(1.202,-.811,5.364),(.619,.598,.132),trim,.025)
    for x in [-2.269,2.269]:
        side_window('Cottage side window',x,.50,1.712,1.295,1.385)
    for p in [(-1.95,2.267,.72),(1.93,2.303,.82)]:planter(*p)

    # Organic curbside props, each once in the Blender source and instanced in game.
    bark=material('Plum-brown street tree bark','9D7964')
    barkdark=material('Roots in partial shade','806454')
    canopymid=material('Street tree leafy green','5FAD71')
    canopysun=material('Sunlit new leaves','8FC775')
    canopybase=material('Shaded lower leaves','4C9666')
    pole=material('Street lamp powder gray','758D99')
    polelight=material('Sunlit lantern cap','99ADAF')
    lit=material('Warm amber lamp glass','FFDA83')
    use_asset('tree','07 · Linden — soft leafy street tree')
    rod('Tapered lower trunk',(0,0,.026),(.066,-.012,1.615),.132,bark,9,.087,.018)
    rod('Tapered upper trunk',(.066,-.012,1.604),(-.037,.028,2.77),.086,bark,9,.050,.014)
    for angle in (18,147,252):
        r=math.radians(angle)
        rod('Root flare',(math.cos(r)*.278,math.sin(r)*.278,.036),(0,0,.296),.042,barkdark,7,.082,.014)
    for end in [(-.59,.188,2.583),(.573,.132,2.532),(.18,-.611,2.739)]:
        rod('Upright canopy branch',(.052,-.014,1.694),end,.061,bark,8,.029)
    for i,(pos,dim,mat) in enumerate([
        ((-.50,.18,2.62),(1.22,1.24,1.21),canopybase),
        ((.48,.20,2.66),(1.17,1.19,1.30),canopymid),
        ((.06,-.55,2.70),(1.40,1.06,1.24),canopybase),
        ((-.02,.53,2.99),(1.37,1.07,1.41),canopymid),
        ((-.46,-.20,3.20),(1.22,1.18,1.14),canopymid),
        ((.47,-.22,3.29),(1.23,1.12,1.22),canopysun),
        ((.017,.054,3.404),(1.34,1.33,1.19),canopysun)
    ]):ball('Organic foliage cluster '+str(i),pos,dim,mat,11,5)
    use_asset('streetlamp','08 · Beacon — neat gray lantern')
    rod('Grounded lamp shoe',(0,0,0),(0,0,.102),.237,pole,12,.206,.023)
    rod('Trim collar',(0,0,.074),(0,0,.313),.129,pole,12,.083,.012)
    rod('Slim powder-coated pole',(0,0,.26),(0,0,2.456),.058,pole,10,.041,.013)
    rod('Upper socket',(0,0,2.392),(0,0,2.592),.079,polelight,10,.059,.011)
    rod('Glass shade frame',(0,0,2.541),(0,0,2.604),.175,pole,12,.175,.012)
    rod('Pale warm glass',(0,0,2.591),(0,0,2.815),.128,lit,12,.159,.010)
    for a in [0,math.tau/3,math.tau*2/3]:
        rod('Thin protective strip',(math.cos(a)*.123,math.sin(a)*.123,2.605),(math.cos(a)*.149,math.sin(a)*.149,2.79),.013,pole,7)
    rod('Top lantern cap',(0,0,2.788),(0,0,2.871),.194,polelight,12,.120,.022)
    ball('Lantern finial',(0,0,2.877),(.064,.064,.05),pole,8,4)

# Grounded game-space limits; scale proportional original forms unless the avatar
# torso/arms need to be slightly narrower to fit the established walk capsule.
limits={'avatar':(.82,1.65,.55),'hatchback':(1.05,1.,1.95),'pickup':(1.05,1.,1.95),'van':(1.05,1.,1.95),'storefront':(6.6,6.,5.6),'cottage':(6.6,6.,5.6),'tree':(2.2,4.0,2.2),'streetlamp':(.8,2.9,.8)}
paletteLight=Vector((.37,.66,.65)).normalized()
paletteFill=Vector((-.71,-.54,.45)).normalized()
def gamePoint(v,center,scale):
    return ((v.x-center.x)*scale.x,(v.z-center.z)*scale.z,-(v.y-center.y)*scale.y)
# Checked-in neutral, mobile Blender export of the original Harbour Kid.
# Embedding the compressed source fixture retains the exact position/color
# triangles even when Blender's decimator chooses a different tied sleeve edge.
# The --original-avatar-json option can explicitly replace this bind fixture.
NEUTRAL_AVATAR_BIND_GZIP_BASE64=(
    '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'
)

limb_sources={
    'leftLeg':(-.127,0,.662), 'rightLeg':(.127,0,.662),
    'leftArm':(-.280,.012,1.128), 'rightArm':(.280,.012,1.128),
}
def limb_part(obj):
    name=obj.name.split('.')[0]
    side='left' if obj.location.x<0 else 'right'
    if any(name.startswith(p) for p in ['Canvas sleeve','Sleeve cuff','Friendly mitten','Thumb']):return side+'Arm'
    if any(name.startswith(p) for p in ['Denim legs','Rolled denim cuff','Shoe outsole','Rounded sneaker','Sneaker toe cap','Lace']):return side+'Leg'
    return 'body'

def write_json(name,directory='model-json',mobile=False):
    changed=[];decimators=[]
    if mobile:
        for obj in assets[name]['group'].objects:
            if obj.type!='MESH':continue
            for mod in obj.modifiers:
                if mod.type!='BEVEL':continue
                changed.append((mod,mod.segments,mod.show_viewport))
                mod.segments=1
                if mod.width<(.03 if name in ['storefront','cottage'] else .022):mod.show_viewport=False
            # Keep the character's silhouette and feature shapes, not its redundant surface faces.
            if name=='avatar' and len(obj.data.polygons)>32:
                dec=obj.modifiers.new('Temporary mobile reduction','DECIMATE');dec.decimate_type='COLLAPSE'
                dec.ratio=.52 if 'face' not in obj.name and 'crown' not in obj.name else .78
                decimators.append((obj,dec))
            if name in ['storefront','cottage'] and len(obj.data.polygons)>25:
                dec=obj.modifiers.new('Temporary mobile reduction','DECIMATE');dec.decimate_type='COLLAPSE'
                dec.ratio=.55;decimators.append((obj,dec))
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    objects=[ob for ob in assets[name]['group'].objects if ob.type=='MESH']
    tagged=name=='avatar' and o.walk_rig
    original_object_order=[ob.name for ob in objects]
    sort=['body','leftLeg','rightLeg','leftArm','rightArm']
    if tagged:objects.sort(key=lambda ob:sort.index(limb_part(ob)))
    batches=[];low=Vector((math.inf,)*3);high=Vector((-math.inf,)*3)
    for ob in objects:
        evaluated=ob.evaluated_get(deps)
        mesh=evaluated.to_mesh()
        mesh.calc_loop_triangles()
        verts=[evaluated.matrix_world@v.co for v in mesh.vertices]
        norm=evaluated.matrix_world.to_3x3().inverted_safe().transposed()
        corners=mesh.corner_normals
        entries=[]
        for tri in mesh.loop_triangles:
            m=mesh.materials[tri.material_index]
            rgb=tuple(m['webRGB'])
            ns=[norm@corners[k].vector if corners else norm@tri.normal for k in tri.loops]
            entries.append((tuple(tri.vertices),ns,rgb,bool(m.get('webAccent',False))))
        batches.append((verts,entries,limb_part(ob) if tagged else 'body',ob.name))
        for v in verts:
            for i in range(3):low[i]=min(low[i],v[i]); high[i]=max(high[i],v[i])
        evaluated.to_mesh_clear()
    center=Vector(((low.x+high.x)/2,(low.y+high.y)/2,low.z))
    dx,dy,dz=high-low
    target_x,target_z,target_y=limits[name]
    if name=='avatar':
        scale=Vector((target_x/dx,min(1,target_y/dy),target_z/dz))
    else:
        f=min(1.,target_x/dx,target_y/dy,target_z/dz)
        scale=Vector((f,f,f))
    data=[];accents=[];limbs={}
    for verts,entries,part,_ in batches:
        vertex_start=len(data)//6
        start=None
        for indices,ns,rgb,accent in entries:
            if accent and start is None:start=len(data)//6
            if not accent and start is not None:accents.append([start,len(data)//6-start]); start=None
            for index,n in zip(indices,ns):
                v=gamePoint(verts[index],center,scale)
                n=Vector((n.x/scale.x,n.y/scale.y,n.z/scale.z)).normalized()
                sun=max(0.,n.dot(paletteLight)); fill=max(0.,n.dot(paletteFill))
                shade_amt=.68+.33*sun+.13*fill
                col=tuple(min(1.,c*shade_amt+(.008 if i==2 else .006)) for i,c in enumerate(rgb))
                data.extend(round(q,3) or 0 for q in (*v,*col))
        if start is not None:accents.append([start,len(data)//6-start])
        if part!='body':
            current=limbs.setdefault(part,{'start':vertex_start,'count':0,'pivot':[round(t,3) or 0 for t in gamePoint(Vector(limb_sources[part]),center,scale)]})
            current['count']+=len(data)//6-vertex_start
    if tagged and mobile:
        bind_bytes=o.original_avatar_json.read_bytes() if o.original_avatar_json else gzip.decompress(base64.b64decode(NEUTRAL_AVATAR_BIND_GZIP_BASE64))
        original=json.loads(bind_bytes)
        old_data=original['vertices']
        if len(old_data)!=len(data):raise RuntimeError('Original avatar has different topology length')
        counts={object_name:len(entries)*3 for _,entries,_,object_name in batches}
        natural={};pos=0
        for object_name in original_object_order:
            natural[object_name]=pos
            pos+=counts[object_name]
        data=[];accents=[]
        for _,entries,_,object_name in batches:
            start=natural[object_name]
            count=counts[object_name]
            new=len(data)//6
            data.extend(old_data[start*6:(start+count)*6])
            for old_start,old_count in original['accentVertexRanges']:
                lo=max(start,old_start)
                hi=min(start+count,old_start+old_count)
                if hi>lo:accents.append([new+lo-start,hi-lo])
    path=dest/directory;path.mkdir(exist_ok=True)
    pack={'vertices':data}
    if accents:pack['accentVertexRanges']=accents
    if tagged:pack['limbRanges']=limbs
    (path/(name+'.json')).write_text(json.dumps(pack,separators=(',',':'))+'\n')
    for mod,segments,shown in changed:mod.segments=segments;mod.show_viewport=shown
    for ob,dec in decimators:ob.modifiers.remove(dec)
    return {'name':name,'label':assets[name]['label'],'width':round(dx*scale.x,3),'height':round(dz*scale.z,3),'depth':round(dy*scale.y,3),'triangleCount':len(data)//18}

for directory,mobile in [('model-json',False),('game-meshes',True)]:
    manifest=[write_json(k,directory,mobile) for k in assets]
    (dest/directory/'manifest.json').write_text(json.dumps({'layout':['x','y','z','red','green','blue'],'up':'+Y','facing':'-Z','models':manifest},ensure_ascii=False,indent=2)+'\n')
    print(directory,json.dumps(manifest),flush=True)

if not o.only_avatar:
    # The editable source is arranged on a clean ID-card-style showroom stage;
    # browser exports above are centered at ground level, not stage coordinates.
    group=bpy.data.collections.new('07 · Presentation (excluded from WebGL)');scene.collection.children.link(group)
    positions={'avatar':(-6.40,3.6,.31),'hatchback':(-2.93,3.1,.17),'pickup':(.24,3.14,.155),'van':(3.43,3.18,.15),'storefront':(-3.00,-2.,.15),'cottage':(3.14,-2.,.15),'tree':(-6.40,-1.12,.15),'streetlamp':(6.33,1.04,.15)}
    for name,at in positions.items():
        c=assets[name]['group'];parent=bpy.data.objects.new('Origin · '+name,None);c.objects.link(parent);parent.empty_display_size=.22
        for ob in list(c.objects):
            if ob!=parent:ob.parent=parent
        parent.location=at
        width,depth=(1.68,1.28) if name=='avatar' else (5.45,4.95) if name in ['storefront','cottage'] else (2.43,3.49) if name not in ['tree','streetlamp'] else (1.51,1.51)
        block('Rounded mint display island',(at[0],at[1],at[2]-.075),(width,depth,.15),cream,.072)
    block('Seamless studio sweep',(0,0,-.16),(200,200,.25),stagemat,.04)
    def area(name, at, power, size, target, color):
        dat=bpy.data.lights.new(name,'AREA');dat.energy=power;dat.shape='DISK';dat.size=size;dat.color=color
        obj=bpy.data.objects.new(name,dat);group.objects.link(obj)
        obj.location=at;obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    area('Large warm sun',(-4.3,5.8,12.6),2500,7.3,(0,0,0),(1,.85,.67))
    area('Sky fill',(6.7,1.2,9.0),1640,10,(0,0,1),(.70,.84,1))
    area('Soft backdrop',(0,-7.4,8.5),1250,9.0,(0,0,1),(1,.92,.72))
    cam=bpy.data.objects.new('Town showroom',bpy.data.cameras.new('Town showroom'));group.objects.link(cam);scene.camera=cam
    cam.location=(10.2,15.2,11.9)
    cam.rotation_euler=(Vector((-.5,.09,1.13))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=18.8
    scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False
    scene.render.resolution_x=1500;scene.render.resolution_y=1130;scene.render.resolution_percentage=100
    scene.world.color=(.37,.37,.37)
    scene.view_settings.view_transform='AgX'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(dest/'vibe-blocks-town.blend'))
    if o.render:
        scene.render.filepath=str(dest/'showroom-preview.png')
        bpy.ops.render.render(write_still=True)
if o.only_avatar and o.walk_preview:
    # Preserve the modeled neutral transforms at bind time; animate pivot
    # empties as a real poseable rig while the exported game data stays unskinned.
    avatar_group=assets['avatar']['group']
    body_parts=list(avatar_group.objects)
    body=bpy.data.objects.new('Harbour Kid • root',None)
    avatar_group.objects.link(body)
    parts={}
    for name,pivot in limb_sources.items():
        joint=bpy.data.objects.new(name,None)
        avatar_group.objects.link(joint)
        joint.parent=body;joint.location=pivot;joint.empty_display_size=.10
        parts[name]=joint
    bpy.context.view_layer.update()
    for ob in body_parts:
        bind=ob.matrix_world.copy();ob.parent=parts.get(limb_part(ob),body);ob.matrix_world=bind
    frames=[1,7,13,19,25]
    phases=[1,0,-1,0,1]
    actions={'leftLeg':.56,'rightLeg':-.56,'leftArm':-.34,'rightArm':.34}
    for key,amp in actions.items():
        joint=parts[key]
        for frame,value in zip(frames,phases):
            joint.rotation_euler.x=amp*value
            joint.keyframe_insert('rotation_euler',index=0,frame=frame,group='Opposing walk swing')
        joint.animation_data.action.name='Walk cycle • '+key
    for frame,phase in zip(frames,phases):
        body.location.z=-.064*abs(phase)
        body.keyframe_insert('location',index=2,frame=frame,group='Subtle grounding')
    body.animation_data.action.name='Walk cycle • pelvis height'
    scene.frame_start=1;scene.frame_end=24;scene.render.fps=24
    group=bpy.data.collections.new('Walk preview • presentation');scene.collection.children.link(group)
    block('Presentation floor',(0,0,-.061),(200,200,.12),stagemat,.031)
    cam=bpy.data.objects.new('Front three-quarter view',bpy.data.cameras.new('Front three-quarter view'));group.objects.link(cam);scene.camera=cam
    cam.location=(3.45,5.25,2.38);cam.rotation_euler=(Vector((0,.02,.83))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=2.43
    for label,at,energy,sz in [('Warm key',(-2.,3.,5.),620,4.),('Cool fill',(3.,-.7,4.),390,3.8)]:
        dat=bpy.data.lights.new(label,'AREA');dat.energy=energy;dat.size=sz
        light=bpy.data.objects.new(label,dat);group.objects.link(light);light.location=at
        light.rotation_euler=(Vector((0,0,.7))-light.location).to_track_quat('-Z','Y').to_euler()
    scene.world.color=(.38,.38,.38);scene.render.engine='CYCLES';scene.cycles.samples=24
    scene.cycles.use_denoising=False;scene.render.resolution_x=850;scene.render.resolution_y=850;scene.render.resolution_percentage=100
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(dest/'avatar-walk-preview.blend'))
    if o.render:
        scene.render.filepath=str(dest/'walk-pose.png')
        bpy.ops.render.render(write_still=True)
