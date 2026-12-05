#!/usr/bin/env python3
"""Monitor official public pages. Publish metadata only; never rewrite reviewed notices."""
import argparse, datetime as dt, hashlib, json, pathlib, re, sys, urllib.request, urllib.parse, urllib.robotparser, urllib.error
from html.parser import HTMLParser
JST=dt.timezone(dt.timedelta(hours=9)); AGENT='TaxiCockpitNoticeCheck/1.0'; MAX=3_000_000
SOURCES={'road':'https://www.shutoko.jp/control/large-scale/?sType=0','event':'https://www.tokyo-dome.co.jp/dome/event','go':'https://go.goinc.jp/news'}
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
OPENER=urllib.request.build_opener(NoRedirect())
def fetch(url):
    with OPENER.open(urllib.request.Request(url,headers={'User-Agent':AGENT,'Accept':'text/html,text/plain'}),timeout=18) as r:
        raw=r.read(MAX+1)
        if len(raw)>MAX: raise ValueError('response too large')
        return raw.decode(r.headers.get_content_charset() or 'utf-8',errors='strict')
class Visible(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.skip=0; self.parts=[]
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','noscript','svg'): self.skip+=1
    def handle_endtag(self,tag):
        if tag in ('script','style','noscript','svg') and self.skip: self.skip-=1
    def handle_data(self,data):
        if not self.skip and data.strip(): self.parts.append(' '.join(data.split()))
def fingerprint(html):
    p=Visible();p.feed(html); txt=' '.join(p.parts)
    if len(txt)<150 or re.search(r'Access Denied|Just a moment|Request blocked',txt,re.I): raise ValueError('page content unconfirmed')
    return hashlib.sha256(txt.encode()).hexdigest()
def inspect(url,old,now,reader=fetch):
    result={'url':url,'state':'error','attemptedAt':now,'lastSuccessAt':old.get('lastSuccessAt'),'fingerprint':old.get('fingerprint'),'detail':'取得未確認'}
    try:
        root=urllib.parse.urlsplit(url); robots=root.scheme+'://'+root.netloc+'/robots.txt'
        try: raw=reader(robots)
        except urllib.error.HTTPError as e:
            if e.code==404: raw='User-agent: *\nDisallow:'
            else: raise
        if '<html' in raw.lower(): raise ValueError('robots.txt format unknown')
        rp=urllib.robotparser.RobotFileParser(); rp.parse(raw.splitlines())
        if not rp.can_fetch(AGENT,url):
            result.update(state='blocked',detail='robots.txt により自動確認対象外'); return result
        fp=fingerprint(reader(url)); prev=old.get('fingerprint')
        result.update(state='baseline' if not prev else 'same' if prev==fp else 'changed',fingerprint=fp,lastSuccessAt=now,detail='ページ可視テキストの比較。予定内容の確認ではない')
    except Exception as e:
        result['detail']='取得・形式確認失敗 ('+type(e).__name__+')'
    return result
def main():
    p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,default=pathlib.Path('.'));p.add_argument('--output',type=pathlib.Path);p.add_argument('--baseline',type=pathlib.Path);args=p.parse_args()
    folder=args.root/'cockpit0451'; out=args.output or folder/'sales_notices_status.json'; prev=args.baseline if args.baseline and args.baseline.exists() else folder/'sales_notices_status.json'
    try: old=json.loads(prev.read_text()); assert old.get('schema')==1; old=old['sources']
    except (OSError,ValueError,KeyError,AssertionError,TypeError): old={}
    now=dt.datetime.now(JST).isoformat(timespec='seconds')
    data={'schema':1,'checkedAt':now,'mode':'change-monitor-only','sources':{k:inspect(u,old.get(k,{}) if isinstance(old.get(k),dict) else {},now) for k,u in SOURCES.items()}}
    out.parent.mkdir(parents=True,exist_ok=True); temp=out.with_suffix('.tmp');temp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n');temp.replace(out)
    for k,v in data['sources'].items(): print(k,v['state'],v['detail'])
    # Notice content and checkedDate are never touched, including on failure.
if __name__=='__main__': main()
