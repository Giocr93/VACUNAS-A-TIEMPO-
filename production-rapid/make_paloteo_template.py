from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from lxml import etree as E
import base64,hashlib,sys
root=Path(__file__).parent
macro=next(Path('upload').glob('*.xlsm'))
source=ZipFile(macro)
base=ZipFile('release-dist/assets/templates/rda_invernal_2026_2027.xlsx')
s=E.fromstring(source.read('xl/worksheets/sheet8.xml')); ns=s.nsmap[None]; q=lambda a:'{'+ns+'}'+a
new=E.Element(s.tag,nsmap={**s.nsmap,'x':ns});new.attrib.update(s.attrib);new.extend(list(s));s=new
ss=E.fromstring(source.read('xl/sharedStrings.xml')); vals=[''.join(i.itertext()) for i in ss]
# Strip values from all non-label cells, including source staff and unit names.
labels=set('A4 A5 A6 A7 A9 H9 A10 E10 H10 A11 E11 H11 H13 I13 H62 I62 J62'.split())
for row in s.find(q('sheetData')):
 for c in row:
  r=c.get('r'); col=''.join(filter(str.isalpha,r)); num=int(row.get('r'))
  if c.get('t')=='s' and (r in labels or 13<=num<=77 and col in 'ABCDEFG'):
   val=vals[int(c.find(q('v')).text)]
   for k in list(c):c.remove(k)
   c.set('t','inlineStr'); E.SubElement(E.SubElement(c,q('is')),q('t')).text=val
  else:
   for k in list(c): c.remove(k)
   c.attrib.pop('t',None)
   c.attrib.pop('cm',None);c.attrib.pop('vm',None)
for tag in ['sheetViews','pageSetup','drawing']:
 el=s.find(q(tag))
 if tag=='sheetViews':
  for v in el:
   for child in list(v):v.remove(child)
   v.attrib.pop('topLeftCell',None)
 elif tag=='pageSetup':
  for k in list(el.attrib):
   if k.endswith('}id'):del el.attrib[k]
 else: el.set('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id','rId1')
# Use only certified public logo from winter template; source drawing only used for placement.
d=E.fromstring(source.read('xl/drawings/drawing7.xml'))
for a in list(d)[1:]:d.remove(a)
for blip in d.xpath('//*[local-name()="blip"]'):
 blip.set('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed','rId1')
wb=base.read('xl/workbook.xml').decode().replace('Invernal 1','Paloteo').replace('$A$1:$AP$40','$A$1:$J$77')
import io
buf=io.BytesIO()
with ZipFile(buf,'w',ZIP_DEFLATED) as z:
 for name in base.namelist():
  data=base.read(name)
  if name=='xl/worksheets/sheet1.xml':data=E.tostring(s,xml_declaration=True,encoding='UTF-8')
  if name=='xl/workbook.xml':data=wb
  if name=='xl/drawings/drawing1.xml':data=E.tostring(d,xml_declaration=True,encoding='UTF-8')
  if name=='xl/styles.xml':data=source.read('xl/styles.xml')
  z.writestr(name,data)
raw=buf.getvalue(); print(hashlib.sha256(raw).hexdigest(),len(raw))
p=root/'paloteo-template';p.mkdir(exist_ok=True)
for f in p.glob('*.b64'):f.unlink()
encoded=base64.b64encode(raw).decode()
for i in range(0,len(encoded),24000):(p/f'{i//24000:02}.b64').write_text(encoded[i:i+24000])
(root/'paloteo-template.sha256').write_text(hashlib.sha256(raw).hexdigest())
