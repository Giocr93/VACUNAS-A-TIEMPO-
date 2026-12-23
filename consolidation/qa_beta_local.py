"""Run the frozen BETA builder against the verified static snapshot, not live patients."""
import sys, pathlib
sys.path.insert(0,'beta')
p=pathlib.Path('beta/build_beta.py')
s=p.read_text()
start=s.index('    u=urljoin(BASE,path)')
end=s.index('    if path in HASHES',start)
s=s[:start]+"    b=(pathlib.Path(sys.argv[1])/path).read_bytes()\n"+s[end:]
s='import pathlib, sys\n'+s
exec(compile(s,str(p),'exec'))
