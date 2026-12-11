#!/usr/bin/env python3
"""IMPERIA WIRE IW-018C.1: four missing historical emblems and PRC activation.
Run from repository root. Python 3.9+, standard library only.
"""
import argparse, json, os, re, shutil, struct, tempfile, time, urllib.parse, urllib.request, urllib.error
from pathlib import Path
from html.parser import HTMLParser

# Candidate Commons filenames. Historical variants are deliberately preferred;
# no broad search or automatic substitution of modern arms is performed.
# Dates describe the intended selection, not independently verified artwork.
ROSTER = '''
North America|panama|Panama||1946–2006|Coat of arms of Panama (1925-1941, 1946-2006).svg
Europe|poland|Poland|Polish People's Republic PRL|1955–1980|Coat of arms of Poland (1955-1980).svg
Europe|greece|Greece|Kingdom of Greece|1936–1973; royal arms, not junta insignia|Royal Coat of Arms of Greece.svg
Africa|ethiopia|Ethiopia|Ethiopian Empire Abyssinia|Haile Selassie; pre-1974|Imperial coat of arms of Ethiopia (Haile Selassie).svg
East Asia|prc|People's Republic of China|PRC China Beijing|1950 design; modern SVG rendering|National Emblem of the People's Republic of China.svg
'''.strip()

UA='ImperiaWire-EmblemInstaller/0.3.3 (historical roleplay; https://github.com/Freshpriest1993/imperia-wire)'
API='https://commons.wikimedia.org/w/api.php'
# Wikimedia migrated Commons thumbnails to thumb.wikimedia.org in 2026.
ALLOWED_HOSTS = frozenset(('commons.wikimedia.org', 'upload.wikimedia.org', 'thumb.wikimedia.org'))
PNG=b'\x89PNG\r\n\x1a\n'
MAX=5*1024*1024
SAFE=re.compile(r'(?:[a-z0-9-]+/)*[a-z0-9-]+\.png\Z')

class Plain(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.parts=[]
    def handle_data(self, data): self.parts.append(data)
def plain(value):
    p=Plain(); p.feed(str(value or '')); return ' '.join(' '.join(p.parts).split())
def check_url(url):
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != 'https' or parsed.hostname not in ALLOWED_HOSTS or parsed.username is not None or parsed.password is not None or parsed.port not in (None, 443):
        raise ValueError(f'Unexpected host or URL scheme: {parsed.hostname!r} ({parsed.scheme!r})')

class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)

OPENER = urllib.request.build_opener(SafeRedirect())

def get(url, limit=MAX):
    check_url(url)
    for attempt in range(3):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'*/*'})
            with OPENER.open(req,timeout=25) as res:
                check_url(res.geturl())
                data=res.read(limit+1)
            if len(data)>limit: raise ValueError('Response exceeds size limit')
            return data
        except urllib.error.HTTPError as exc:
            if exc.code not in (429,500,502,503,504) or attempt==2: raise
            delay=exc.headers.get('Retry-After','')
            time.sleep(min(60,int(delay)) if delay.isdigit() else 5*(attempt+1))
        except (urllib.error.URLError,TimeoutError):
            if attempt==2: raise
            time.sleep(2*(attempt+1))
def parse_roster():
    return [dict(zip(('region','id','nation','aliases','years','titles'),line.split('|'))) for line in ROSTER.splitlines()]
def resolve(titles):
    # Query in one batch, retain explicit candidate priority and follow Commons redirects.
    names=['File:'+t for t in titles.split(';')]
    q=dict(action='query',format='json',formatversion=2,redirects=1,titles='|'.join(names),prop='imageinfo',iiprop='url|mime|extmetadata',iiurlwidth=500)
    raw=json.loads(get(API+'?'+urllib.parse.urlencode(q)))
    if 'error' in raw: raise ValueError(str(raw['error']))
    result=raw.get('query',{}); aliases={i['from']:i['to'] for key in ('normalized','redirects') for i in result.get(key,[])}
    pages={p['title']:p for p in result.get('pages',[])}
    for name in names:
        for _ in range(10):
            if name not in aliases: break
            name=aliases[name]
        p=pages.get(name,{})
        if p.get('imageinfo'):
            yield p['title'].removeprefix('File:'),p['imageinfo'][0]
def validate_png(data):
    if len(data)<45 or len(data)>MAX or data[:8]!=PNG or data[12:16]!=b'IHDR' or data[-8:-4]!=b'IEND': raise ValueError('Invalid or incomplete PNG')
    w,h=struct.unpack('>II',data[16:24])
    if not (0<w<=1024 and 0<h<=1024): raise ValueError('PNG dimensions exceed limit')
def atomic(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,tmp=tempfile.mkstemp(prefix='.'+path.name+'-',dir=path.parent)
    try:
        with os.fdopen(fd,'wb') as f: f.write(data)
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
def norm(s): return re.sub(r'[^a-z0-9]','',s.lower())
def license_ok(s):
    return bool(re.fullmatch(r'(?:CC BY(?:-SA)? (?:[1-4]\.0|2\.5)(?: [A-Za-z -]+)?|CC0(?: 1\.0)?|Public domain|PDM(?: 1\.0)?)',s,re.I))
def build(row):
    errors=[]
    for title,info in resolve(row['titles']):
        md=info.get('extmetadata',{})
        val=lambda key: plain(md.get(key,{}).get('value',''))
        license=val('LicenseShortName'); author=val('Artist') or val('Credit')
        # This exact Commons file was reviewed for its stated PD-PRC-exempt status.
        # Preserve the jurisdiction qualification rather than labeling it globally PD.
        prc_source = row['id']=='prc' and title==row['titles']
        prc_pd = prc_source and (not license or re.search(r'public domain|pd.prc.exempt',license,re.I))
        if prc_pd:
            license='PD-PRC-exempt (public domain in mainland China; other jurisdictions may differ)'
            author=author or 'Legislative Assembly of the Macau Special Administrative Region (per Commons)'
        if not (prc_pd or license_ok(license)) or not author:
            errors.append(f'{title}: unsupported or incomplete licensing ({license})'); continue
        if val('Restrictions') and re.search(r'copyright|noncommercial|non-commercial|permission',val('Restrictions'),re.I):
            errors.append(f'{title}: restrictions require review'); continue
        url=info.get('thumburl') or info.get('url')
        try:
            data=get(url); validate_png(data)
        except Exception as e:
            errors.append(f'{title}: {e}'); continue
        region=row['region'].lower().replace(' / ','-').replace(' ','-')
        entry={k:row[k] for k in ('region','id','nation','aliases','years')}
        entry.update(name='Historical emblem',author=author,license=license,licenseUrl=val('LicenseUrl'),source='https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(title.replace(' ','_'),safe=''),commonsTitle=title,file=f'{region}/{row["id"]}.png',reviewRequired=False,artworkReview='Historical period and local insignia rules require human review before redistribution.')
        return entry,data
    raise ValueError('; '.join(errors) or 'No matching Commons filename; manual research required')
def credits(entries):
    lines=['','<!-- IW-018C appended artwork -->','## IW-018C regional artwork additions','', 'Commons raster previews; review historical accuracy, official insignia restrictions and applicable attribution/share-alike terms before distributing. Artwork is not covered by the application license.','']
    for e in entries:
        lines.extend([f"### {e['nation']} — {e['years']}",f"- Artist: {e['author']}",f"- License: {e['license']}",f"- License URL: {e['licenseUrl']}",f"- Source: {e['source']}",f"- Local file: `{e['file']}`",''])
    return '\n'.join(lines)+'\n'
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--list',action='store_true',help='List planned candidates; no changes or downloads')
    parser.add_argument('--region',help='Only expand one region (exact name, case insensitive)')
    parser.add_argument('--only',nargs='+',help='Only these nation IDs, e.g. east-germany libya')
    args=parser.parse_args(); rows=parse_roster()
    if args.region: rows=[r for r in rows if r['region'].casefold()==args.region.casefold()]
    if args.only:
        if set(args.only)-{r['id'] for r in rows}: parser.error('Unknown ID or ID outside selected region')
        rows=[r for r in rows if r['id'] in args.only]
    if not rows: parser.error('No matching nations')
    if args.list:
        for r in rows: print(f"{r['region']:16} {r['id']:18} {r['years']}")
        print(f'{len(rows)} planned candidates'); return 0
    root=Path.cwd(); base=root/'assets/emblems'; cat=base/'catalog.json'; attr=base/'ATTRIBUTIONS.md'
    if not all(p.is_file() for p in (root/'index.html',root/'js/emblems.js',cat,attr)):
        parser.error('Run in the working repository root after IW-018A is installed; no changes made.')
    original=cat.read_bytes(); oldattr=attr.read_bytes(); catalog=json.loads(original.decode('utf-8-sig'))
    if catalog.get('version')!=1 or not isinstance(catalog.get('entries'),list): parser.error('Unsupported catalog format')
    old=catalog['entries']; ids={norm(e['id']) for e in old}; nations={norm(e['nation']) for e in old}
    files={e['file'].casefold() for e in old}; added=[]; activated={}; pending=[]; skipped=0; created=[]
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw018c-'))
    shutil.copy2(cat,backup/'catalog.json'); shutil.copy2(attr,backup/'ATTRIBUTIONS.md')
    print('Backup:',backup,flush=True)
    try:
        for row in rows:
            nation=row['nation']; key=norm(row['id']); aliases={norm(x) for x in (row['nation'],row['id'])}
            placeholder = next((e for e in old if row['id']=='prc' and e['id']=='prc' and e.get('reviewRequired') is True),None)
            if not placeholder and (key in ids or aliases & nations):
                print('ALREADY CATALOGED:',nation,flush=True); skipped+=1; continue
            try:
                entry,data=build(row); rel=entry['file']; path=base/rel
                if not SAFE.fullmatch(rel) or (rel.casefold() in files and not (placeholder and placeholder['file']==rel)):
                    raise ValueError('Local path already in use; preserved')
                if path.exists():
                    # Never overwrite preexisting assets, even for a placeholder.
                    if not placeholder or path.read_bytes()!=data:
                        raise ValueError('Local asset already exists and differs; preserved')
                else:
                    path.parent.mkdir(parents=True,exist_ok=True)
                    try:
                        with path.open('xb') as f:
                            created.append(path); f.write(data)
                    except BaseException:
                        if path in created:
                            path.unlink(missing_ok=True); created.remove(path)
                        raise
                if placeholder:
                    activated[placeholder['id']]=entry
                    print('ACTIVATED:',nation,flush=True)
                else:
                    added.append(entry)
                    print('ADDED:',nation,flush=True)
                ids.add(key); nations.add(norm(nation)); files.add(rel.casefold())
            except Exception as e:
                pending.append((nation,str(e))); print('PENDING:',nation,'—',e,flush=True)
            time.sleep(0.8)
        if added or activated:
            if cat.read_bytes()!=original or attr.read_bytes()!=oldattr: raise RuntimeError('Catalog or credits changed during install; aborted to avoid overwriting changes')
            catalog['entries']=[activated.get(e['id'],e) for e in old]+added
            updated_attr=oldattr
            if 'prc' in activated or any(e['id']=='prc' for e in added):
                updated_attr=updated_attr.replace(b'The PRC entry is reference-only pending review.', b'The PRC entry is enabled for historical roleplay; see the latest IW-018C credits for artwork status and insignia restrictions.')
            atomic(attr,updated_attr+credits(added+list(activated.values())).encode('utf-8'))
            try: atomic(cat,(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n').encode('utf-8'))
            except BaseException:
                atomic(attr,oldattr); raise
    except BaseException:
        for path in created: path.unlink(missing_ok=True)
        raise
    print(f'Finished: {len(added)} added, {len(activated)} activated, {skipped} already cataloged, {len(pending)} pending. Catalog now: {len(old)+len(added)} entries.')
    if pending:
        print('Pending nations can be retried; no broken catalog entries were created.')
        for n,e in pending: print(f' - {n}: {e}')
    print('Refresh localhost; review historical artwork and credits before committing.')
    return 1 if pending else 0

if __name__=='__main__': raise SystemExit(main())
