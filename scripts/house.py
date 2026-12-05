"""Regenerate our original measured IFC4 and drawing fixtures (ifcopenshell, reportlab)."""
from pathlib import Path
import numpy as np
import ifcopenshell.api as api
from reportlab.pdfgen import canvas

out=Path(__file__).resolve().parents[1]/'public/fixtures'; f=api.run('project.create_file',version='IFC4')
def root(kind,name): return api.run('root.create_entity',f,ifc_class=kind,name=name)
project=root('IfcProject','Kamakura / House 01'); api.run('unit.assign_unit',f)
model=api.run('context.add_context',f,context_type='Model'); ctx=api.run('context.add_context',f,context_type='Model',context_identifier='Body',target_view='MODEL_VIEW',parent=model)
site=root('IfcSite','Kamakura'); house=root('IfcBuilding','House 01'); floor=root('IfcBuildingStorey','1F')
for parent,child in [(project,site),(site,house),(house,floor)]: api.run('aggregate.assign_object',f,products=[child],relating_object=parent)
def box(kind,name,x,y,z,w,d,h):
    e=root(kind,name); rep=api.run('geometry.add_wall_representation',f,context=ctx,length=w,thickness=d,height=h)
    api.run('geometry.assign_representation',f,product=e,representation=rep)
    if kind=='IfcSpace': api.run('aggregate.assign_object',f,products=[e],relating_object=floor)
    else: api.run('spatial.assign_container',f,products=[e],relating_structure=floor)
    m=np.eye(4);m[:3,3]=[x,y,z];api.run('geometry.edit_object_placement',f,product=e,matrix=m);return e
def pset(e,props):
    p=api.run('pset.add_pset',f,product=e,name='Kijun_Review');api.run('pset.edit_pset',f,pset=p,properties=props)
rooms=[('居間',0,0,4.2,4.0,2.55,3.0),('寝室',4.35,0,3.2,4,1.95,1.1),('書斎',4.35,4.15,3.2,2.6,2.35,None)]
for n,x,y,w,d,h,a in rooms:
    s=box('IfcSpace',n,x,y,.12,w,d,h); pset(s,dict(Habitable=True,AverageCeilingHeightM=h,FloorAreaM2=w*d,EffectiveDaylightAreaM2=a,StandardDwellingDaylight=True))
box('IfcSlab','Foundation',-.22,-.22,-.1,7.99,7.19,.22)
for i,(x,y,w,d,h) in enumerate([(-.15,-.15,.15,7.05,2.75),(7.55,-.15,.15,7.05,2.75),(0,6.75,7.55,.15,2.75),(4.2,0,.15,6.75,2.4),(4.35,4,3.2,.15,2.1),(0,4,2.8,.15,2.4)]): box('IfcWall',f'Wall {i+1}',x,y,.12,w,d,h)
for x0,x1 in [(0,.55),(3.65,4.9),(6.9,7.55)]:box('IfcWall','South pier',x0,-.15,.12,x1-x0,.15,2.75)
for x,w in [(.55,3.1),(4.9,2.)]:
    box('IfcWall','Sill',x,-.15,.12,w,.15,.65);box('IfcWindow','South window',x,-.13,.77,w,.08,1.6);box('IfcWall','Lintel',x,-.15,2.37,w,.15,.5)
st=box('IfcStairFlight','屋内階段',.12,4.4,.12,2.8,.85,.15);pset(st,dict(PrivateDwellingStraightStair=True,EffectiveWidthM=.85,RiserM=.19,TreadM=.24));
for i in range(1,11): box('IfcBuildingElementProxy',f'Tread {i}',.12+i*.24,4.4,.12,.24,.85,(i+1)*.19)
f.write(out/'house-01.ifc')
c=canvas.Canvas(str(out/'house-01-plan.pdf'),pagesize=(595,420));c.setTitle('House 01 | Ground floor');c.setFillColorRGB(.12,.18,.27);c.setFont('Helvetica-Bold',19);c.drawString(40,375,'HOUSE 01  /  GROUND FLOOR');c.setFont('Helvetica',9);c.drawString(40,356,'KIJUN STUDIO     /     KAMAKURA     /     DRAWING A-101');c.translate(88,55);c.scale(40,40);c.setLineWidth(.045)
for name,x,y,w,d,h,a in rooms:
    c.rect(x,y,w,d);c.setFont('Helvetica',.24);c.drawString(x+.16,y+d/2,['Living','Bedroom','Study'][[r[0] for r in rooms].index(name)]);c.setFont('Helvetica',.19);c.drawString(x+.16,y+d/2-.32,f'{w*d:.2f} m2 / H {h:.2f} m')
for i in range(12):c.line(.12+i*.24,4.4,.12+i*.24,5.25)
c.showPage();c.save()
