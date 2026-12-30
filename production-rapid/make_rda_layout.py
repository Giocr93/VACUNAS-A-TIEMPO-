"""Extract only layout from the supplied macro, never its actual cell values."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from lxml import etree as E
from copy import deepcopy
import sys, re, hashlib, base64
S='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
X='http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
A='http://schemas.openxmlformats.org/drawingml/2006/main'
q=lambda n:f'{{{S}}}{n}'
read=lambda z,p:E.fromstring(z.read(p))
xml=lambda e:E.tostring(e,encoding='UTF-8',xml_declaration=True)
def main():
 m=ZipFile(sys.argv[1]); b=ZipFile(sys.argv[2]); changes={}
 # Copy only drawing shapes above the data grid. Replace every non-label string.
 labels={'FECHA','ZONA','DELEGACIÓN','FOLIO','INSTITUCIÓN','ESTADO','JURISDICCIÓN','LOCALIDAD','AGEB','MUNICIPIO','SECTOR','MANZANA','CLAVE CLUES','UNIDAD DE SALUD'}
 for j in (1,2,3):
  p=f'xl/drawings/drawing{j}.xml'; d=read(m,p)
  for a in list(d):
   row=a.find(f'{{{X}}}from/{{{X}}}row')
   if row is None or int(row.text)>=13: d.remove(a); continue
   for shape in a.iter(f'{{{X}}}sp'):
    ts=list(shape.iter(f'{{{A}}}t')); old=''.join(t.text or '' for t in ts).strip()
    if old in labels or not old: continue
    field=next((v for k,v in [('SSA','institutionName'),('VEACRUZ','stateName'),('VERACRUZ','stateName'),('JSVIII','jurisdictionName'),('VENUSTIANO CARRANZA','unitName'),('VZIMB000621','clues')] if k in old),'')
    if 'BOCA DEL RIO' in old: field='localityName' if (j==1 and int(row.text)==7) else 'municipalityName'
    # Keep underlines as blank form fields until session data fills them.
    if ts: ts[0].text='VAT_FIELD_'+field if field else ''; 
    for t in ts[1:]: t.text=''
   # Only the official image relation is allowed; no external hyperlinks.
   for e in list(a.iter()):
    for k,v in list(e.attrib.items()):
     if 'relationships' in k and v!='rId1': del e.attrib[k]
  changes[p]=xml(d)
  rp=f'xl/drawings/_rels/drawing{j}.xml.rels'; rel=read(b,rp); rel[0].set('Id','rId1'); changes[rp]=xml(rel)
 # Merge native 06P styles into existing workbook. Import only referenced style dependencies.
 native=read(m,'xl/styles.xml'); dest=read(b,'xl/styles.xml')
 # Resolve original theme color references to exact RGB, since target uses a different theme.
 theme=read(m,'xl/theme/theme1.xml'); clr=theme.find('.//{'+A+'}clrScheme')
 order=['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink']
 palette=[]
 for name in order:
  c=clr.find('{'+A+'}'+name)[0]; palette.append(c.get('lastClr') or c.get('val'))
 def fixcolors(e):
  for x in e.iter():
   if 'theme' in x.attrib and x.get('theme').isdigit() and int(x.get('theme'))<len(palette):
    x.set('rgb','FF'+palette[int(x.attrib.pop('theme'))])
  return e
 maps={}
 def import_item(kind,i):
  key=kind,i
  if key in maps:return maps[key]
  dst=dest.find(q(kind)); src=native.find(q(kind)); item=fixcolors(deepcopy(src[i]))
  if kind in ('cellXfs','cellStyleXfs'):
   for attr,typ in [('fontId','fonts'),('fillId','fills'),('borderId','borders'),('xfId','cellStyleXfs')]:
    if attr in item.attrib and not(kind=='cellStyleXfs' and attr=='xfId'):item.set(attr,str(import_item(typ,int(item.get(attr)))))
   fmt=int(item.get('numFmtId','0'))
   if fmt>=164:
    f=next(x for x in native.find(q('numFmts')) if int(x.get('numFmtId'))==fmt)
    df=dest.find(q('numFmts'))
    if df is None:df=E.Element(q('numFmts'),count='0');dest.insert(0,df)
    found=next((x for x in df if x.get('formatCode')==f.get('formatCode')),None)
    if found is None:
     found=deepcopy(f);found.set('numFmtId',str(max([163]+[int(x.get('numFmtId')) for x in df])+1));df.append(found);df.set('count',str(len(df)))
    item.set('numFmtId',found.get('numFmtId'))
  maps[key]=len(dst);dst.append(item);dst.set('count',str(len(dst)));return maps[key]
 for n,src,end in [(4,16,66),(5,17,57)]:
  p=f'xl/worksheets/sheet{n}.xml'; orig=read(m,f'xl/worksheets/sheet{src}.xml'); d=read(b,p)
  original={c.get('r'):c for c in orig.iter(q('c'))}
  grid=d.find(q('sheetData'))
  for row in grid:
   rr=int(row.get('r'))
   if rr>end:continue
   for c in row:
    o=original.get(c.get('r'))
    if o is not None and o.get('s') is not None:c.set('s',str(import_item('cellXfs',int(o.get('s')))))
    if rr==5 or c.get('r')=='X4':
     for v in list(c):c.remove(v)
     c.attrib.pop('t',None)
  # Explicitly add original styled blank cells so backgrounds and borders survive.
  for row in grid:
   rr=int(row.get('r')); old=orig.find(f"{q('sheetData')}/{q('row')}[@r='{rr}']")
   if old is None or rr>end:continue
   present={c.get('r') for c in row}
   for c in old:
    ref=c.get('r',''); col=re.sub(r'\d','',ref)
    if ref in present or not col or len(col)>1 or col>'Y' or c.get('s') is None:continue
    E.SubElement(row,q('c'),r=ref,s=str(import_item('cellXfs',int(c.get('s')))))
   row[:]=sorted(row,key=lambda c:sum((ord(ch)-64)*26**p for p,ch in enumerate(re.sub(r'\d','',c.get('r'))[::-1])))
  changes[p]=xml(d)
 changes['xl/styles.xml']=xml(dest)
 # Compact shared strings, dropping unused old header values (no raw source strings).
 sp='xl/sharedStrings.xml'; strings=read(b,sp); used=set()
 for i in range(1,6):
  p=f'xl/worksheets/sheet{i}.xml';d=E.fromstring(changes.get(p,b.read(p)))
  for c in d.iter(q('c')):
   if c.get('t')=='s' and c.find(q('v')) is not None:used.add(int(c.find(q('v')).text))
  changes[p]=xml(d)
 order=sorted(used); remap={old:new for new,old in enumerate(order)}
 ss=deepcopy(strings);ss[:]=[deepcopy(strings[i]) for i in order];ss.set('uniqueCount',str(len(ss)));count=0
 for i in range(1,6):
  p=f'xl/worksheets/sheet{i}.xml';d=E.fromstring(changes[p])
  for c in d.iter(q('c')):
   if c.get('t')=='s' and c.find(q('v')) is not None:c.find(q('v')).text=str(remap[int(c.find(q('v')).text)]);count+=1
  changes[p]=xml(d)
 ss.set('count',str(count));changes[sp]=xml(ss)
 target=Path(sys.argv[3]);target.mkdir(exist_ok=True)
 import io
 buffer=io.BytesIO()
 with ZipFile(buffer,'w',ZIP_DEFLATED) as z:
  for p in sorted(changes): z.writestr(p,changes[p])
 raw=buffer.getvalue(); data=base64.b64encode(raw).decode()
 for p in target.glob('*.b64'):p.unlink()
 for i in range(0,len(data),40000):(target/f'{i//40000:02}.b64').write_text(data[i:i+40000])
 (target/'sha256').write_text(hashlib.sha256(raw).hexdigest())
 print('Sanitized layout bytes',len(raw),'styles imported',len(maps))
if __name__=='__main__':main()
