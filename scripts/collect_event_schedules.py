#!/usr/bin/env python3
"""CC BY Tokyo Big Sight CSV -> separate public event feed; no reviewed data mutation.
2026-12-05: observed CP932/14-column Tokyo Big Sight header support.
"""
import argparse,collections,csv,datetime as dt,email.utils,io,json,pathlib,re,unicodedata,urllib.request,urllib.error,urllib.robotparser
from check_sales_notices import AGENT,JST,fetch,origin,retry_date
URL='https://www.opendata.metro.tokyo.lg.jp/tokyobigsight/tokyobigsighteventinformation.csv'
CAT='https://spec.api.metro.tokyo.lg.jp/spec/t001001d0000000001-1db9fd22025886d3d5c9607d5c24fdf0-0'
MAX=1_000_000

def norm(x):return unicodedata.normalize('NFKC',x or '').strip()
def key(x):return re.sub(r'[\s_・:：]+','',norm(x)).lower()
def date(s):
    s=re.sub(r'\([月火水木金土日](?:曜(?:日)?)?\)$','',norm(s)).strip()
    s=re.sub(r'\s+00:00(?::00)?$','',s).strip()
    m=re.fullmatch(r'(20\d{2})[年/.-](\d{1,2})[月/.-](\d{1,2})日?',s)
    if not m:return None
    try:return dt.date(*map(int,m.groups()))
    except ValueError:return None

def dates(s):
    s=norm(s);parts=re.split(r'\s*[~〜～]\s*',s)
    if len(parts)==1:return date(s),date(s)
    if len(parts)==2:return date(parts[0]),date(parts[1])
    return None,None

def clock(s):
    m=re.fullmatch(r'(\d{1,2}):(\d{2})(?::00)?',norm(s))
    if not m:return None
    h,mn=map(int,m.groups());return f'{h:02}:{mn:02}' if h<24 and mn<60 else None

def clocks(s):
    # Only a complete unqualified range. Last-day exceptions, door times, etc. are not guessed.
    parts=re.split(r'\s*[~〜～–—−－-]\s*',norm(s))
    if len(parts)!=2:return None,None
    a,b=map(clock,parts);return (a,b) if a and b and a<b else (None,None)

def parse(raw, today):
    for encoding in ('utf-8-sig','cp932'):
        try: txt=raw.decode(encoding);break
        except UnicodeError: pass
    else:raise ValueError('CSV encoding')
    rows=list(csv.reader(io.StringIO(txt,newline='')))
    if not rows or len(rows)>3000:raise ValueError('CSV row count')
    aliases={'title':['イベント名','催事名','催事名称','イベント名称','展示会名','展示会名称','名称','行事名','eventname','title'], 'period':['開催期間','会期','開催日程','開催日','開催年月日','日程','開催日時','period'], 'from':['開催開始日','開催期間開始','開催期間開始日','開催日開始','開催日(開始)','開催期間(開始)','開催期間(開始日)','開催日(初日)','開始日','開催初日','会期開始日','会期開始','会期(開始)','startdate'], 'to':['開催終了日','開催期間終了','開催期間終了日','開催日終了','開催日(終了)','開催期間(終了)','開催期間(終了日)','開催日(最終日)','終了日','開催最終日','会期終了日','会期終了','会期(終了)','enddate'], 'hours':['開催時間','開場時間','時間','開催時間帯','時間帯','開催時間 開催時間が毎日異なる場合','hours'], 'start':['開始時間','開催開始時間','開始時刻','開催開始時刻','開催時間(開始)','開催時間(開始時刻)','starttime'], 'end':['終了時間','開催終了時間','終了時刻','開催終了時刻','開催時間(終了)','開催時間(終了時刻)','endtime'], 'audience':['来場対象者'], 'venue':['利用施設']}
    header=None
    for i,row in enumerate(rows[:8]):
        cols=[key(x) for x in row]; idx={k:next((n for n,x in enumerate(cols) if x in [key(y) for y in vs]),None) for k,vs in aliases.items()}
        if idx['title'] is not None and (idx['period'] is not None or idx['from'] is not None):header=(i,idx);break
    if header is None:
        # Log only a bounded structural preview. This goes to Actions logs,
        # never into the public event JSON. No event values or body dump.
        print('CSV_DIAGNOSTIC: encoding='+encoding+' rows='+str(len(rows)))
        print('CSV_DIAGNOSTIC: column_counts='+str(dict(collections.Counter(map(len,rows[:30])))))
        def safe_label(value):
            v=norm(value)
            # Restrict to short header-like labels; redact links, e-mail,
            # numbers and long/free-text fields.
            if len(v)>48 or not re.fullmatch(r'[A-Za-z_ /()（）・:：.\u3040-\u30ff\u3400-\u9fff]+',v):
                return '[omitted]' if v else '[empty]'
            return v
        # Most CSVs have a single header at row 1. A preamble can precede it;
        # report labels only from that first row and structural counts below.
        print('CSV_DIAGNOSTIC: first_row_columns='+json.dumps([safe_label(v) for v in rows[0][:40]],ensure_ascii=False))
        print('CSV_DIAGNOSTIC: first_8_row_widths='+str([len(r) for r in rows[:8]]))
        print('CSV_DIAGNOSTIC: delimiters first_line commas='+str(txt.splitlines()[0].count(','))+' tabs='+str(txt.splitlines()[0].count('\t'))+' semicolons='+str(txt.splitlines()[0].count(';')))
        raise ValueError('CSV column names unrecognized; see CSV_DIAGNOSTIC in Actions log')
    i,idx=header; out=[];seen=set(); invalid=0; recognized=0
    observed=(key(rows[i][idx['from']])==key('会期(開始)') and idx['to'] is not None and key(rows[i][idx['to']])==key('会期(終了)')) if idx['from'] is not None else False
    # The diagnostic masks one header between the hours and audience fields.
    # Treat any value in that unclassified field as an extra condition; never
    # infer a confirmed time range from only part of the row.
    extra_hours=[]
    if observed and idx['hours'] is not None and idx['audience'] is not None:
        extra_hours=list(range(idx['hours']+1,idx['audience']))
    print('CSV_SCHEMA: encoding='+encoding+' columns='+str(len(rows[i]))+' header_row='+str(i+1)+' mapping='+json.dumps({k:v+1 for k,v in idx.items() if v is not None},ensure_ascii=False)+' extra_hours_columns='+str([v+1 for v in extra_hours]))
    bad_dates=[]; invalid_reasons=collections.Counter()
    for row_number,row in enumerate(rows[i+1:],start=i+2):
        if not any(x.strip() for x in row):continue
        def get(k):return norm(row[idx[k]]) if idx[k] is not None and idx[k]<len(row) else ''
        title=get('title'); a,b=(date(get('from')),date(get('to'))) if get('from') and get('to') else dates(get('period')) if get('period') else (date(get('from')),date(get('to')))
        if not get('period') and idx['to'] is None:b=a
        if not title or len(title)>240 or not a or not b or b<a or (b-a).days>90:
            invalid+=1
            reason='title' if not title or len(title)>240 else 'date_format' if not a or not b else 'date_range'
            invalid_reasons[reason]+=1
            if reason=='date_format' and len(bad_dates)<5:
                # Diagnostic only: preserve date digits/punctuation, mask unrelated text.
                def shape(value):return re.sub(r'[^0-9/ .:~～〜()年月日曜月火水木金土日令和平成元-]','?',norm(value)[:64])
                bad_dates.append({'row':row_number,'from_format':shape(get('from')),'to_format':shape(get('to')),'period_format':shape(get('period'))})
            continue
        recognized+=1
        if b<today-dt.timedelta(days=1) or a>today+dt.timedelta(days=90):continue
        hours=get('hours'); start,end=clocks(hours)
        if not hours and idx['start'] is not None and idx['end'] is not None:
            start,end=clock(get('start')),clock(get('end'))
            if not start or not end or start>=end:start=end=None
        # Never apply a general multi-day timetable to each day.
        if a!=b:start=end=None
        if any(n<len(row) and norm(row[n]) for n in extra_hours):
            start=end=None
            hours=(hours[:210]+' / 別時間欄あり・公式要確認').strip(' /')
        # The JSON uses a fixed Big Sight representative location. A different
        # venue in the same dataset must not activate automatic end-time points.
        if re.search(r'GYM[ -]?EX|有明ジム|別会場|オンライン',get('venue'),re.I):start=end=None
        item={'title':title,'dayStart':a.isoformat(),'dayEnd':b.isoformat(),'start':start,'end':end,'hours':(hours or ' '.join(filter(None,[get('start'),get('end')])) )[:240]}
        ident=(title,a,b)
        if ident in seen:raise ValueError('duplicate event/date')
        seen.add(ident);out.append(item)
    print('CSV_RESULT: recognized='+str(recognized)+' invalid='+str(invalid)+' registered='+str(len(out))+' explicit_single_day_times='+str(sum(bool(x['start'] and x['end']) for x in out)))
    if bad_dates:print('CSV_DATE_DIAGNOSTIC: '+json.dumps(bad_dates,ensure_ascii=False))
    if not recognized or invalid:raise ValueError(f'CSV rows recognized={recognized}, invalid={invalid}, reasons={dict(invalid_reasons)}; refusing partial replacement')
    if len(out)>500:raise ValueError('event count')
    return out

def download():
    base='https://'+origin(URL); robots=base+'/robots.txt'
    try:raw,_=fetch(robots,robots=True)
    except urllib.error.HTTPError as e:
        if e.code!=404:raise
        raw='User-agent: *\nDisallow:'
    if re.search(r'<\s*(html|!doctype|body|head)\b',raw,re.I):raise ValueError('robots format')
    rp=urllib.robotparser.RobotFileParser();rp.parse(raw.splitlines())
    if not rp.can_fetch(AGENT,URL):raise PermissionError('robots excluded')
    # No automatic redirects for this fixed public CSV endpoint.
    from check_sales_notices import OPENER
    with OPENER.open(urllib.request.Request(URL,headers={'User-Agent':AGENT,'Accept':'text/csv,text/plain,application/octet-stream'}),timeout=20) as r:
        raw=r.read(MAX+1)
        if len(raw)>MAX:raise ValueError('CSV size')
        lm=r.headers.get('Last-Modified'); modified=None
        if lm:
            try:modified=email.utils.parsedate_to_datetime(lm).astimezone(JST).isoformat(timespec='seconds')
            except (ValueError,TypeError,OverflowError):pass
        return raw,modified

def run(old,now,reader=download):
    stamp=now.isoformat(timespec='seconds'); base={'schema':1,'source':'tokyo-bigsight-ccby','url':URL,'catalog':CAT,'checkedAt':stamp,'lastSuccessAt':None,'modifiedAt':None,'state':'error','detail':'未取得','items':[]}
    if isinstance(old,dict) and old.get('schema')==1 and old.get('source')==base['source'] and isinstance(old.get('items'),list):
        for k in ('lastSuccessAt','modifiedAt','items'):base[k]=old.get(k,base[k])
        try:
            if old.get('retryNotBefore') and dt.datetime.fromisoformat(old['retryNotBefore'])>now:
                return {**base,'state':'deferred','detail':'429 再取得保留','retryNotBefore':old['retryNotBefore']}
        except (ValueError,TypeError):pass
    try:
        raw,modified=reader(); items=parse(raw,now.date());base.update(state='ok',detail='CSV取得・形式検証成功（開催実施未確認）',lastSuccessAt=stamp,modifiedAt=modified,items=items)
    except urllib.error.HTTPError as e:
        base.update(detail=f'HTTP {e.code}・前回保持')
        if e.code==429:base['retryNotBefore']=retry_date(stamp,e.headers.get('Retry-After') if e.headers else None)
    except PermissionError:base.update(state='blocked',detail='robots.txt 自動取得対象外・前回保持')
    except Exception as e:base.update(detail=f'{type(e).__name__}: {str(e)[:160]}・前回保持')
    return base

# rc1t: CC BY municipal datasets, partial coverage only. Never infer end times or
# publish personal contacts/descriptions. Existing Big Sight feed stays intact.
SOURCES={
 'metro':('東京都総務局','https://www.opendata.metro.tokyo.lg.jp/suisyoudataset/130001_event.csv','https://catalog.data.metro.tokyo.lg.jp/dataset/t000003d0000000027'),
 'koto':('江東区','https://www.opendata.metro.tokyo.lg.jp/koto/131083_012_event.csv','https://spec.api.metro.tokyo.lg.jp/spec/t131083d0000000017-252a3033bb76c746c8ee30c24a3a2b5a-0'),
 'bunkyo':('文京区','https://www.city.bunkyo.lg.jp/documents/9212/131059_event.csv','https://spec.api.metro.tokyo.lg.jp/spec/t131059d0000000001-630186c15946c72991dddc3808cd46dc-0'),
 'chuo':('中央区','https://www.city.chuo.lg.jp/documents/984/event.csv','https://spec.api.metro.tokyo.lg.jp/spec/t131024d0000000041-e5e6d00248bbe97738bfb80d0d3d3e00-0?lang=en')}
VENUES={
 '東京ドーム':['東京ドーム','Tokyo Dome'], '日本武道館':['日本武道館','Nippon Budokan'],
 '有明アリーナ':['有明アリーナ','Ariake Arena'], '東京ガーデンシアター':['東京ガーデンシアター','Tokyo Garden Theater','Tokyo Garden Theatre'],
 '東京国際フォーラム':['東京国際フォーラム','Tokyo International Forum',*[f'東京国際フォーラム ホール{x}' for x in 'ABCDE'],*[f'東京国際フォーラムホール{x}' for x in 'ABCDE']], '国立競技場':['国立競技場','新国立競技場','Japan National Stadium'],
 '代々木第一体育館':['代々木第一体育館','国立代々木競技場第一体育館','国立代々木競技場 第一体育館','代々木競技場第一体育館','代々木競技場 第一体育館','Yoyogi National Gymnasium First Gymnasium']}
def municipal_parse(raw,today):
    for enc in ('utf-8-sig','cp932'):
        try:txt=raw.decode(enc);break
        except UnicodeError:continue
    else:raise ValueError('encoding')
    reader=csv.DictReader(io.StringIO(txt,newline='')); fields=reader.fieldnames or []
    if not fields or len(fields)>100:raise ValueError('header')
    def col(*names):return next((f for f in fields if key(f) in {key(n) for n in names}),None)
    title=col('イベント名','イベント名称','名称','催事名','行事名'); venue=col('場所名称','場所・名称','開催場所','会場名','会場','開催場所名称','施設名','場所','会場名称','場所名'); start=col('開始日','開催開始日','開催日','開始年月日','開催年月日','開催日（開始）','開催期間（開始）'); end=col('終了日','開催終了日','終了年月日','開催日（終了）','開催期間（終了）'); st=col('開始時間','開始時刻','開催開始時間'); et=col('終了時間','終了時刻','開催終了時間')
    if not all((title,venue,start)):raise ValueError('required columns missing')
    def dval(v):
        v=norm(v); m=re.fullmatch(r'(20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2}日?)(?:[ T]00:00(?::00)?)?',v);return date(m[1]) if m else None
    out=[]; seen=set(); scanned=0; relevant=0; outdated=0
    for row in reader:
        scanned+=1
        if scanned>15000:raise ValueError('row cap')
        v=key(row.get(venue)); matches=[n for n,aliases in VENUES.items() if v in {key(a) for a in aliases}]
        if len(matches)!=1:continue
        relevant+=1
        name=norm(row.get(title)); a=dval(row.get(start)); end_raw=norm(row.get(end)) if end else ''; b=dval(end_raw) if end_raw else a
        if not name or len(name)>240 or not a or not b or b<a or (b-a).days>90:raise ValueError('matched venue row invalid')
        if b<today or a>today+dt.timedelta(days=90):outdated+=1;continue
        sa=clock(row.get(st)) if st else None; sb=clock(row.get(et)) if et else None
        if a!=b:sa=sb=None
        if not sa or not sb or sb<=sa:sb=None
        ident=(matches[0],name,a,b,sa,sb)
        if ident in seen:continue
        seen.add(ident);out.append({'venue':matches[0],'title':name,'dayStart':a.isoformat(),'dayEnd':b.isoformat(),'start':sa,'end':sb})
    if not scanned:raise ValueError('empty dataset')
    if len(out)>200:raise ValueError('event cap')
    print(f'MUNICIPAL_DIAGNOSTIC: rows={scanned} venue_matches={relevant} outside_period={outdated} registered={len(out)}')
    return out,scanned

def municipal_download(url):
    from check_sales_notices import OPENER
    try:raw,_=fetch('https://'+origin(url)+'/robots.txt',robots=True)
    except urllib.error.HTTPError as e:
        if e.code!=404:raise
        raw='User-agent: *\nDisallow:'
    if re.search(r'<\s*(html|!doctype|body|head)\b',raw,re.I):raise ValueError('robots format')
    rp=urllib.robotparser.RobotFileParser();rp.parse(raw.splitlines())
    if not rp.can_fetch(AGENT,url):raise PermissionError('robots excluded')
    with OPENER.open(urllib.request.Request(url,headers={'User-Agent':AGENT,'Accept':'text/csv,text/plain,application/octet-stream'}),timeout=18) as r:
        data=r.read(MAX+1)
        if len(data)>MAX:raise ValueError('size')
        return data

def municipal_run(old,now,big,reader=municipal_download):
    out={}; blocked_hosts={}
    if big.get('retryNotBefore'):blocked_hosts[origin(URL)]=big['retryNotBefore']
    previous=old.get('supplement',{}) if isinstance(old,dict) else {}
    if not isinstance(previous,dict):previous={}
    for sid,(label,url,cat) in SOURCES.items():
        prior=previous.get(sid,{}) or {}; stamp=now.isoformat(timespec='seconds'); entry={'label':label,'catalog':cat,'checkedAt':stamp,'lastSuccessAt':prior.get('lastSuccessAt'),'state':'error','detail':'未取得','items':prior.get('items',[]) if isinstance(prior.get('items'),list) else []}
        deadlines=[]
        for candidate in (prior.get('retryNotBefore'),blocked_hosts.get(origin(url))):
            try:
                if candidate and dt.datetime.fromisoformat(candidate)>now:deadlines.append(candidate)
            except (ValueError,TypeError):pass
        if deadlines:
            deadline=max(deadlines,key=dt.datetime.fromisoformat);entry.update(state='deferred',detail='429 再取得保留',retryNotBefore=deadline);out[sid]=entry;print('municipal',sid,entry['state'],entry['detail']);continue
        try:
            items,n=municipal_parse(reader(url),now.date());entry.update(state='ok',detail=f'{n}行照合・一致{len(items)}件（網羅性なし）',lastSuccessAt=stamp,items=items)
        except urllib.error.HTTPError as e:
            entry.update(detail=f'HTTP {e.code}・前回保持'+('・公式掲載先の再確認が必要' if e.code==404 else ''))
            if e.code==429:
                deadline=retry_date(stamp,e.headers.get('Retry-After') if e.headers else None);entry['retryNotBefore']=deadline;blocked_hosts[origin(url)]=deadline
        except PermissionError:entry.update(state='blocked',detail='robots.txt 対象外・前回保持')
        except Exception as e:entry.update(detail=f'{type(e).__name__}・形式/通信未確認・前回保持')
        out[sid]=entry;print('municipal',sid,entry['state'],entry['detail'])
    return out


def main():
    p=argparse.ArgumentParser();p.add_argument('--baseline',type=pathlib.Path);p.add_argument('--output',type=pathlib.Path,required=True);a=p.parse_args()
    try:old=json.loads(a.baseline.read_text()) if a.baseline else {}
    except (OSError,ValueError):old={}
    now=dt.datetime.now(JST);d=run(old,now);d['supplement']=municipal_run(old,now,d);a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8'); print(d['state'],d['detail'],'items',len(d['items']))
if __name__=='__main__':main()
