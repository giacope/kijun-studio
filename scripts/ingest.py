"""Index the in-force revisions in the official e-Gov XML archive, then atomically swap databases."""
import argparse, csv, datetime, io, json, os, pathlib, re, sqlite3, urllib.request, zipfile
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = 'https://laws.e-gov.go.jp/bulkdownload?file_section=1&only_xml_flag=true'
DATA = pathlib.Path(os.environ.get('DATA_DIR', ROOT / 'runtime'))
def text(node):
    return '' if node is None else ''.join(s.strip() for s in node.itertext() if s.strip())

def build(archive, dest):
    tmp = dest.with_suffix('.building'); tmp.unlink(missing_ok=True)
    db = sqlite3.connect(tmp)
    db.executescript('''PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY;
    CREATE TABLE laws(id TEXT PRIMARY KEY,title TEXT,num TEXT,amended TEXT,revision TEXT,source TEXT);
    CREATE TABLE parts(law TEXT,article TEXT,paragraph TEXT,label TEXT,heading TEXT,chapter TEXT,body TEXT,items TEXT);
    CREATE TABLE info(key TEXT PRIMARY KEY,value TEXT);''')
    with zipfile.ZipFile(archive) as z:
        names=set(z.namelist()); rows=list(csv.DictReader(io.StringIO(z.read('all_law_list.csv').decode('utf-8-sig')))); count=0
        current={r['法令ID']:r for r in sorted(rows,key=lambda r:r['本文URL']) if not r['未施行'].strip()}
        for row in current.values():
            law=row['法令ID']; revision=law+'_'+row['本文URL'].rstrip('/').split('/')[-1]; path=revision+'/'+revision+'.xml'
            if path not in names: raise ValueError('Missing revision '+revision)
            root=ET.fromstring(z.read(path)); body=root.find('LawBody')
            db.execute('insert into laws values(?,?,?,?,?,?)',(law,row['法令名'],row['法令番号'],row['改正法令公布日'] or row['公布日'],revision,row['本文URL']))
            parts=[]
            def part(el,a,p,label,head,chapter):
                items=[{'number':v.get('Num'),'text':text(v)} for v in el.findall('Item')]; t=text(el)
                if t: parts.append((law,a,p,label,head,chapter,t,json.dumps(items,ensure_ascii=False) if items else '[]'))
            def walk(el,chapter='',prefix=''):
                group=el.find(el.tag+'Title')
                if group is not None and el.tag not in ('Article','AppdxTable'): chapter=(chapter+' / ' if chapter else '')+text(group)
                if el.tag=='Article':
                    if el.get('Delete')=='true' or el.get('Hide')=='true': return
                    a=prefix+el.get('Num',''); lab=text(el.find('ArticleTitle')); h=text(el.find('ArticleCaption')).strip('（）');
                    for j,p in enumerate(el.findall('Paragraph'),1): part(p,a,p.get('Num',str(j)),lab,h,chapter)
                elif el.tag=='Paragraph': part(el,prefix+'main',el.get('Num','1'),'本則','',chapter)
                elif el.tag.startswith('Appdx') or el.tag.startswith('SupplProvisionAppdx'):
                    a=prefix+'table'+str(1+sum(1 for v in parts if v[1].startswith(prefix+'table'))); g=el.find(el.tag+'Title'); part(el,a,'1',text(g) or '別表',text(g),chapter)
                else:
                    for c in el:
                        if c.tag not in ('TOC','LawTitle'): walk(c,chapter,prefix)
            for idx,c in enumerate(body):
                if c.tag=='MainProvision': walk(c)
                elif c.tag=='SupplProvision': walk(c,'附則','supp'+str(idx)+'-')
                elif c.tag.startswith('Appdx'): walk(c)
                elif c.tag in ['Preamble','EnactStatement']: part(c,c.tag,'1',c.tag,'','')
            db.executemany('insert into parts values(?,?,?,?,?,?,?,?)',parts); count+=1
            if count%500==0: db.commit(); print(f'{count} laws indexed',flush=True)
    db.executescript("CREATE INDEX citation ON parts(law,article,paragraph); CREATE VIRTUAL TABLE fulltext USING fts5(body,heading,content='parts',content_rowid='rowid',tokenize='trigram',detail=none); INSERT INTO fulltext(fulltext) VALUES('rebuild');")
    db.execute('insert into info values(?,?)',('indexed',datetime.date.today().isoformat())); db.commit(); print(f'{count} laws; {db.execute("select count(*) from parts").fetchone()[0]} indexed provisions',flush=True); db.close(); os.replace(tmp,dest)

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--archive'); parser.add_argument('--force',action='store_true'); parser.add_argument('--output',default=str(DATA/'laws.db')); args=parser.parse_args(); dest=pathlib.Path(args.output); dest.parent.mkdir(parents=True,exist_ok=True)
    if not dest.exists() or args.force:
        archive=pathlib.Path(args.archive) if args.archive else DATA/'egov-current.zip'
        if not archive.exists():
            print('Downloading current law XML from e-Gov…',flush=True); partial=archive.with_suffix('.partial'); urllib.request.urlretrieve(URL,partial); os.replace(partial,archive)
        build(archive,dest)
