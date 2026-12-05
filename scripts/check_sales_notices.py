#!/usr/bin/env python3
"""Official page change monitor 1.3. Metadata only; reviewed notices untouched."""
import argparse
import datetime as dt
import hashlib
import email.utils
import json
import pathlib
import re
import urllib.request
import urllib.parse
import urllib.robotparser
import urllib.error
from html.parser import HTMLParser

JST = dt.timezone(dt.timedelta(hours=9))
AGENT = 'TaxiCockpitNoticeCheck/1.0'  # Preserve the declared crawler identity.
MAX = 3_000_000
SOURCES = {
    'road': 'https://www.shutoko.jp/control/large-scale/',
    'event': 'https://www.tokyo-dome.co.jp/dome/event',
    'go': 'https://go.goinc.jp/news',
    'budokan': 'https://www.nipponbudokan.or.jp/event/',
    'ariake': 'https://ariake-arena.tokyo/event/',
    'garden': 'https://www.shopping-sumitomo-rd.com/tokyo_garden_theater/schedule/',
    'forum': 'https://www.t-i-forum.co.jp/visitors/event/',
    'stadium': 'https://jns-e.com/calendar/',
    'yoyogi': 'https://www.jpnsport.go.jp/yoyogi/event/1st.html',
    'bigsight': 'https://spec.api.metro.tokyo.lg.jp/spec/t001001d0000000001-1db9fd22025886d3d5c9607d5c24fdf0-0',
}

class RedirectRejected(ValueError):
    pass

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

OPENER = urllib.request.build_opener(NoRedirect())

def origin(url):
    p = urllib.parse.urlsplit(url)
    if p.scheme != 'https' or not p.hostname or p.username or p.password or p.port not in (None, 443):
        raise RedirectRejected('HTTPS / origin invalid')
    return p.hostname.lower()

def request_once(url):
    return OPENER.open(urllib.request.Request(url, headers={'User-Agent': AGENT, 'Accept': 'text/html,text/plain'}), timeout=18)

def fetch(url, *, robots=False, allowed=None, request=request_once):
    """Follow at most three same-origin HTTPS redirects; recheck robots for page redirects."""
    host = origin(url)
    current = url
    for hop in range(4):
        if not robots and allowed is not None and not allowed(current):
            raise PermissionError('robots.txt により転送先も自動確認対象外')
        try:
            with request(current) as r:
                raw = r.read(MAX + 1)
                if len(raw) > MAX:
                    raise ValueError('response too large')
                return raw.decode(r.headers.get_content_charset() or 'utf-8', errors='strict'), current
        except urllib.error.HTTPError as e:
            if e.code not in (301, 302, 303, 307, 308):
                e.close()
                raise
            location = e.headers.get('Location') if e.headers else None
            e.close()
            if not location or hop == 3:
                raise RedirectRejected('転送先不明または転送回数上限') from e
            target = urllib.parse.urldefrag(urllib.parse.urljoin(current, location)).url
            if origin(target) != host or target == current:
                raise RedirectRejected('別ホスト・不正転送は停止') from e
            current = target
    raise RedirectRejected('転送回数上限')

class Visible(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.parts = []
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'noscript', 'svg'):
            self.skip += 1
    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript', 'svg') and self.skip:
            self.skip -= 1
    def handle_data(self, data):
        if not self.skip and data.strip():
            self.parts.append(' '.join(data.split()))

def fingerprint(html, key):
    p = Visible()
    p.feed(html)
    txt = ' '.join(p.parts)
    if len(txt) < 150 or re.search(r'Access Denied|Just a moment|Request blocked', txt, re.I):
        raise ValueError('page content unconfirmed')
    if key == 'road' and not ('交通規制' in txt and '大規模' in txt):
        raise ValueError('首都高の対象ページ見出し未確認')
    markers = {'budokan': ('行事予定',), 'ariake': ('EVENT',), 'garden': ('開催予定のイベント', 'イベント一覧'), 'forum': ('イベントカレンダー',), 'stadium': ('スケジュール',), 'yoyogi': ('イベント情報', '第一体育館'), 'bigsight': ('東京ビッグサイト', 'イベント情報')}
    if key in markers and not all(m in txt for m in markers[key]):
        raise ValueError('対象ページ見出し未確認')
    return hashlib.sha256(txt.encode()).hexdigest()

def retry_date(now, header):
    t = dt.datetime.fromisoformat(now)
    minimum = t + dt.timedelta(hours=48)
    try:
        if header and header.strip().isdigit():
            requested = t + dt.timedelta(seconds=int(header))
        elif header:
            requested = email.utils.parsedate_to_datetime(header)
            if requested.tzinfo is None:
                requested = requested.replace(tzinfo=dt.timezone.utc)
        else:
            requested = minimum
        return max(minimum, requested).astimezone(JST).isoformat(timespec='seconds')
    except (ValueError, TypeError, OverflowError):
        return minimum.isoformat(timespec='seconds')

def inspect(key, url, old, now, reader=fetch):
    try:
        if old.get('httpStatus') == 429 and old.get('url') == url:
            retry = old.get('retryNotBefore') or retry_date(old['attemptedAt'], None)
            if dt.datetime.fromisoformat(retry) > dt.datetime.fromisoformat(now):
                return {**old, 'retryNotBefore': retry, 'state': 'error', 'detail': 'HTTP 429：再取得保留（' + retry + '以降）・公式で手動確認'}
    except (KeyError, ValueError, TypeError):
        pass
    result = {'url': url, 'state': 'error', 'attemptedAt': now,
              'lastSuccessAt': old.get('lastSuccessAt'), 'fingerprint': old.get('fingerprint'),
              'fingerprintUrl': old.get('fingerprintUrl') or old.get('url'),
              'detail': '取得未確認'}
    stage = 'robots.txt'
    try:
        root = urllib.parse.urlsplit(url)
        robots_url = root.scheme + '://' + root.netloc + '/robots.txt'
        try:
            raw, _ = reader(robots_url, robots=True)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raw = 'User-agent: *\nDisallow:'
            else:
                raise
        if re.search(r'<\s*(html|!doctype|body|head)\b', raw, re.I):
            raise ValueError('robots.txt format unknown')
        rp = urllib.robotparser.RobotFileParser()
        rp.parse(raw.splitlines())
        allowed = lambda u: rp.can_fetch(AGENT, u)
        if not allowed(url):
            result.update(state='blocked', detail='robots.txt により自動確認対象外・手動確認')
            return result
        stage = '公式ページ'
        html, final_url = reader(url, allowed=allowed)
        stage = 'ページ形式'
        fp = fingerprint(html, key)
        prev = old.get('fingerprint') if result['fingerprintUrl'] == final_url else None
        result.update(state='baseline' if not prev else 'same' if prev == fp else 'changed',
                      fingerprint=fp, fingerprintUrl=final_url, lastSuccessAt=now,
                      detail='ページ可視テキストの比較。予定内容の確認ではない' + ('（転送先確認済）' if final_url != url else ''))
    except urllib.error.HTTPError as e:
        result['httpStatus'] = e.code
        result['stage'] = stage
        if e.code == 429:
            result['retryNotBefore'] = retry_date(now, e.headers.get('Retry-After') if e.headers else None)
        if e.code in (401, 403, 451):
            result.update(state='blocked', detail=f'{stage} HTTP {e.code}：アクセス制限・手動確認')
        else:
            result['detail'] = f'{stage} HTTP {e.code}：取得失敗・手動確認' + ('／再取得は ' + result['retryNotBefore'] + ' 以降' if e.code == 429 else '')
    except PermissionError:
        result.update(state='blocked', stage=stage, detail='robots.txt により転送先も自動確認対象外・手動確認')
    except Exception as e:
        result['stage'] = stage
        result['detail'] = f'{stage}：取得・形式確認失敗 ({type(e).__name__})'
    return result

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--root', type=pathlib.Path, default=pathlib.Path('.'))
    p.add_argument('--output', type=pathlib.Path)
    p.add_argument('--baseline', type=pathlib.Path)
    args = p.parse_args()
    folder = args.root / 'cockpit0451'
    out = args.output or folder / 'sales_notices_status.json'
    prev = args.baseline if args.baseline and args.baseline.exists() else folder / 'sales_notices_status.json'
    try:
        old = json.loads(prev.read_text(encoding='utf-8'))
        if old.get('schema') != 1 or not isinstance(old.get('sources'), dict):
            raise ValueError('baseline schema')
        old = old['sources']
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        old = {}
    now = dt.datetime.now(JST).isoformat(timespec='seconds')
    data = {'schema': 1, 'checkedAt': now, 'mode': 'change-monitor-only',
            'sources': {k: inspect(k, u, old.get(k, {}) if isinstance(old.get(k), dict) else {}, now) for k, u in SOURCES.items()}}
    out.parent.mkdir(parents=True, exist_ok=True)
    temp = out.with_suffix('.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temp.replace(out)
    for k, v in data['sources'].items():
        print(k, v['state'], v['detail'])
    # sales_notices.json and reviewed checkedDate are never modified.

if __name__ == '__main__':
    main()
