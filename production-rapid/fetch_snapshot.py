import hashlib,json,sys,urllib.request,urllib.parse,concurrent.futures,pathlib,shutil,time
URL='https://6b16ee1cf02d9db2c97aaf5f--vacunasatiempo.netlify.app/'
root=pathlib.Path(__file__).resolve().parent
manifest=json.loads((root/'snapshot.json').read_text())
out=pathlib.Path(sys.argv[1])
local=pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else None
out.mkdir(parents=True,exist_ok=True)
def fetch(item):
    path,expected=item
    if '..' in pathlib.PurePosixPath(path).parts or path.startswith('/'): raise ValueError(path)
    target=out/path
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest()==expected:return
    for attempt in range(3):
        try:
            if local: content=(local/path).read_bytes()
            else:
                u=URL+urllib.parse.quote(path,safe='/')
                with urllib.request.urlopen(urllib.request.Request(u,headers={'Accept-Encoding':'identity','User-Agent':'VAT-production-pinned'}),timeout=40) as response:
                    if urllib.parse.urlsplit(response.geturl()).netloc!=urllib.parse.urlsplit(URL).netloc:raise ValueError('unexpected redirect')
                    content=response.read()
            if hashlib.sha256(content).hexdigest()!=expected: raise ValueError('SHA mismatch '+path)
            target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(content);return
        except Exception as e:
            if attempt==2:raise RuntimeError(path) from e
            time.sleep(1+attempt)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as p:list(p.map(fetch,manifest.items()))
print('Verified pinned files:',len(manifest))
