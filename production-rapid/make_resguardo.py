from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from openpyxl import load_workbook
from openpyxl.drawing.image import Image
from lxml import etree as E
import io,base64,hashlib,sys
from PIL import Image as P
source,macro,out=map(Path,sys.argv[1:4]);out.mkdir(exist_ok=True)
w=load_workbook(source);s=w.worksheets[0]
for ws in list(w.worksheets)[1:]:w.remove(ws)
allowed={'A4','A5','A7','A8','C8','D8','F8','A56','F56','A61','G61','C63','C67','C70','E70','C73','E74','C76'}
for row in s.iter_rows():
 for c in row:
  if c.coordinate not in allowed and c.value is not None:c.value=None
for k in list(s.defined_names):del s.defined_names[k]
for k in list(w.defined_names):del w.defined_names[k]
s.delete_rows(83,s.max_row)
s.title='Resguardo 1';s.print_area='A1:I82';w.active=0
s.sheet_view.showGridLines=False
w.properties.creator='VAT Profesional';w.properties.lastModifiedBy='VAT Profesional';w.properties.title='Vale de resguardo';w.properties.description=''
b=io.BytesIO();w.save(b)
# Restore the original native checkboxes and picture as well as the cell formatting.
with ZipFile(source) as orig,ZipFile(b) as generated:
 files={n:generated.read(n) for n in generated.namelist()}
 d=E.fromstring(orig.read('xl/drawings/drawing1.xml'))
 for a in list(d):
  n=a.xpath('.//*[local-name()="cNvPr"]')
  if not n or not (n[0].get('name') in ['1 Rectángulo','3 Rectángulo','4 Rectángulo','5 Rectángulo','0 Imagen']):d.remove(a)
 for a in d.iter():
  for k in list(a.attrib):
   if 'relationships' in k and a.attrib[k]!='rId1':del a.attrib[k]
 files['xl/drawings/drawing1.xml']=E.tostring(d,encoding='UTF-8',xml_declaration=True)
 # openpyxl image rel points to its own copy of original embedded logo.
 outbuf=io.BytesIO()
 with ZipFile(outbuf,'w',ZIP_DEFLATED) as z:
  for n,v in files.items():z.writestr(n,v)
 raw=outbuf.getvalue()
# Extract exact source logo crop (not a recreated logo).
with ZipFile(macro) as z:
 im=P.open(io.BytesIO(z.read('xl/media/image1.jpg')));a,b=im.size
 im=im.crop((round(a*.05498),round(b*.06878),round(a*(1-.30417)),round(b*(1-.86813))))
 buf=io.BytesIO();im.save(buf,format='JPEG',quality=96);logo=buf.getvalue()
for name,data in [('vale',raw),('logo',logo)]:
 encoded=base64.b64encode(data).decode()
 for p in out.glob(name+'*.b64'):p.unlink()
 for i in range(0,len(encoded),35000):(out/(name+str(i//35000).zfill(2)+'.b64')).write_text(encoded[i:i+35000])
 (out/(name+'.sha256')).write_text(hashlib.sha256(data).hexdigest())
print('Template bytes',len(raw),'logo',len(logo))
