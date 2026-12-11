#!/usr/bin/env python3
"""IMPERIA WIRE IW-018B: additive 1970-era regional emblem expansion.
Run from repository root. Python 3.9+, standard library only.
"""
import argparse, json, os, re, shutil, struct, tempfile, time, urllib.parse, urllib.request, urllib.error
from pathlib import Path
from html.parser import HTMLParser

# Candidate Commons filenames. Historical variants are deliberately preferred;
# no broad search or automatic substitution of modern arms is performed.
# Dates describe the intended selection, not independently verified artwork.
ROSTER = '''
North America|united-states|United States|USA US America|1970; Great Seal|Great Seal of the United States (obverse).svg;Great Seal of the United States.svg
North America|canada|Canada||1970; pre-1994 arms|Coat of arms of Canada (1957–1994).svg;Coat of arms of Canada (1957-1994).svg
North America|mexico|Mexico||1968 design|Coat of arms of Mexico.svg
North America|cuba|Cuba||1970|Coat of arms of Cuba.svg
North America|panama|Panama||1970; pre-2014 arms|Coat of arms of Panama (1941–2014).svg;Coat of arms of Panama (1941-2014).svg
South America|guyana|Guyana||1966 design|Coat of arms of Guyana.svg
South America|brazil|Brazil||1968-era arms|Coat of arms of Brazil (1968–1971).svg;Coat of arms of Brazil (1968-1971).svg
South America|argentina|Argentina||1970|Coat of arms of Argentina.svg
Europe|united-kingdom|United Kingdom|UK Britain|1952-era royal arms|Royal Coat of Arms of the United Kingdom (1952-2022).svg;Royal Coat of Arms of the United Kingdom (1952–2022).svg
Europe|ireland|Ireland||1945 design|Coat of arms of Ireland.svg
Europe|france|France|French Republic|1970; diplomatic emblem, not formal national arms|Arms of the French Republic.svg;Emblem of France.svg
Europe|portugal|Portugal||1911 design|Coat of arms of Portugal.svg
Europe|spain|Spain|Francoist Spain|1945–1977|Coat of arms of Spain (1945–1977).svg;Coat of arms of Spain (1945-1977).svg
Europe|west-germany|West Germany|FRG BRD Federal Republic of Germany|1950 design|Coat of arms of Germany.svg
Europe|austria|Austria||1945 design|Coat of arms of Austria.svg
Europe|east-germany|East Germany|DDR GDR German Democratic Republic|1955–1990|Coat of arms of East Germany.svg;State emblem of the German Democratic Republic.svg
Europe|poland|Poland|Polish People's Republic PRL|1955–1990|Coat of arms of Poland (1955–1990).svg;Coat of arms of Poland (1955-1990).svg;Coat of arms of the Polish People's Republic.svg
Europe|czechoslovakia|Czechoslovakia|CSSR|1960–1990|Coat of arms of Czechoslovakia (1960–1990).svg;Coat of arms of Czechoslovakia (1960-1990).svg
Europe|yugoslavia|Yugoslavia|SFRY SFR Yugoslavia|1963–1992|Emblem of Yugoslavia (1963–1992).svg;Emblem of Yugoslavia (1963-1992).svg;Emblem of the Socialist Federal Republic of Yugoslavia.svg
Europe|bulgaria|Bulgaria|People's Republic of Bulgaria|1968–1971|Coat of arms of Bulgaria (1968–1971).svg;Coat of arms of Bulgaria (1968-1971).svg
Europe|sweden|Sweden||1970; lesser arms|Lesser coat of arms of Sweden.svg;Coat of arms of Sweden (lesser).svg
Europe|finland|Finland||1970|Coat of arms of Finland.svg
Europe|greece|Greece|Kingdom of Greece|1967–1973; historical royal-era variant|Coat of arms of Greece (1967–1973).svg;Coat of arms of Greece (1967-1973).svg;Coat of arms of the Kingdom of Greece.svg
Europe / Asia|turkey|Turkey|Türkiye|1970; de facto crescent and star emblem|Emblem of Turkey.svg;Coat of arms of Turkey.svg
Europe / Asia|ukrainian-ssr|Ukrainian SSR|Ukraine Soviet Ukraine|1949–1991|Emblem of the Ukrainian SSR.svg;Coat of arms of the Ukrainian SSR.svg
Europe / Asia|georgian-ssr|Georgian SSR|Georgia Soviet Georgia|1970|Emblem of the Georgian SSR.svg;Coat of arms of the Georgian SSR.svg
Europe / Asia|azerbaijani-ssr|Azerbaijani SSR|Azerbaijan Soviet Azerbaijan|1970|Emblem of the Azerbaijan SSR.svg;Emblem of the Azerbaijani SSR.svg;Coat of arms of the Azerbaijan SSR.svg
Middle East|israel|Israel||1949 design|Emblem of Israel.svg
Middle East|syria|Syria|Syrian Arab Republic|1963–1972|Coat of arms of Syria (1963–1972).svg;Emblem of Syria (1963–1972) based on Emblem of Syria (1945–1958, 1961–1963).svg
Middle East|iran|Iran|Persia Imperial Iran Pahlavi|Pahlavi era; pre-1979|Coat of arms of Iran (1925–1979).svg;Imperial Coat of Arms of Iran.svg;Coat of arms of the Pahlavi dynasty.svg
Middle East|saudi-arabia|Saudi Arabia||1950 design|Emblem of Saudi Arabia.svg
Middle East|kuwait|Kuwait||1962 design|Emblem of Kuwait.svg;Coat of arms of Kuwait.svg
Africa|libya|Libya|Libyan Arab Republic|1969–1972|Coat of arms of Libya (1969–1972).svg;Coat of arms of Libya-1970.svg
Africa|egypt|Egypt|United Arab Republic UAR|1958–1971|Coat of arms of the United Arab Republic.svg;Coat of arms of Egypt (1958–1971).svg
Africa|nigeria|Nigeria||1960 design|Coat of arms of Nigeria.svg
Africa|ethiopia|Ethiopia|Ethiopian Empire Abyssinia|Imperial era; pre-1974|Coat of arms of Ethiopia (1941–1974).svg;Coat of arms of the Ethiopian Empire.svg;Emblem of the Ethiopian Empire.svg
Africa|kenya|Kenya||1963 design|Coat of arms of Kenya.svg
Africa|drc|Democratic Republic of the Congo|DRC Congo Kinshasa Congo Leopoldville|1965–1971; pre-Zaire|Coat of arms of the Democratic Republic of the Congo (1965–1971).svg;Coat of arms of Congo-Kinshasa (1965–1971).svg;Coat of arms of the Democratic Republic of the Congo (1963–1971).svg
South Asia|india|India||1950 design|Emblem of India.svg;State Emblem of India.svg
South Asia|pakistan|Pakistan||1954 design|State emblem of Pakistan.svg;Coat of arms of Pakistan.svg
East Asia|roc|Republic of China|ROC Taiwan Taipei|1928 design|National Emblem of the Republic of China.svg;Emblem of the Republic of China.svg
East Asia|japan|Japan||1970; imperial chrysanthemum seal|Imperial Seal of Japan.svg;Imperial Seal of Japan (Emperor's Seal).svg
East Asia|north-korea|North Korea|DPRK|1948–1993|Emblem of North Korea (1948–1993).svg;Emblem of North Korea (1948-1993).svg
East Asia|south-korea|South Korea|ROK Republic of Korea|1963-era emblem|Emblem of South Korea (1963–1984).svg;Emblem of South Korea (1963-1984).svg
Southeast Asia|north-vietnam|North Vietnam|DRV Democratic Republic of Vietnam|1955–1976|Emblem of North Vietnam.svg;Coat of arms of North Vietnam.svg;Emblem of North Vietnam (Democratic Republic of Vietnam).png
Southeast Asia|south-vietnam|South Vietnam|RVN Republic of Vietnam Saigon|1967–1975; Saigon government|Coat of arms of the Republic of Vietnam (1967–1975).svg;Coat of arms of South Vietnam 1963-1975.svg
Oceania|australia|Australia||1912 design|Coat of arms of Australia.svg
'''.strip()

UA='ImperiaWire-EmblemInstaller/0.3.1 (historical roleplay; https://github.com/Freshpriest1993/imperia-wire)'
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
        if not license_ok(license) or not author:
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
    lines=['','<!-- IW-018B appended artwork -->','## IW-018B regional artwork additions','', 'Commons raster previews; review historical accuracy, official insignia restrictions and applicable attribution/share-alike terms before distributing. Artwork is not covered by the application license.','']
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
    files={e['file'].casefold() for e in old}; added=[]; pending=[]; skipped=0; created=[]
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw018b-'))
    shutil.copy2(cat,backup/'catalog.json'); shutil.copy2(attr,backup/'ATTRIBUTIONS.md')
    print('Backup:',backup,flush=True)
    try:
        for row in rows:
            nation=row['nation']; key=norm(row['id']); aliases={norm(x) for x in (row['nation'],row['id'])}
            if key in ids or aliases & nations:
                print('ALREADY CATALOGED:',nation,flush=True); skipped+=1; continue
            try:
                entry,data=build(row); rel=entry['file']; path=base/rel
                if not SAFE.fullmatch(rel) or rel.casefold() in files or path.exists(): raise ValueError('Local path already in use; preserved')
                path.parent.mkdir(parents=True,exist_ok=True)
                try:
                    with path.open('xb') as f:
                        created.append(path); f.write(data)
                except BaseException:
                    if path in created:
                        path.unlink(missing_ok=True); created.remove(path)
                    raise
                added.append(entry); ids.add(key); nations.add(norm(nation)); files.add(rel.casefold())
                print('ADDED:',nation,flush=True)
            except Exception as e:
                pending.append((nation,str(e))); print('PENDING:',nation,'—',e,flush=True)
            time.sleep(0.8)
        if added:
            if cat.read_bytes()!=original or attr.read_bytes()!=oldattr: raise RuntimeError('Catalog or credits changed during install; aborted to avoid overwriting changes')
            catalog['entries']=old+added
            atomic(attr,oldattr+credits(added).encode('utf-8'))
            try: atomic(cat,(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n').encode('utf-8'))
            except BaseException:
                atomic(attr,oldattr); raise
    except BaseException:
        for path in created: path.unlink(missing_ok=True)
        raise
    print(f'Finished: {len(added)} added, {skipped} already cataloged, {len(pending)} pending. Catalog now: {len(old)+len(added)} entries.')
    if pending:
        print('Pending nations can be retried; no broken catalog entries were created.')
        for n,e in pending: print(f' - {n}: {e}')
    print('Refresh localhost; review historical artwork and credits before committing.')
    return 1 if pending else 0

if __name__=='__main__': raise SystemExit(main())
