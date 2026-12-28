#!/usr/bin/env python3
"""GoatCounter 방문 기록 → data/visitors.json  (관리자 화면 '방문자 분석'이 읽음)

필요한 값 (GitHub 저장소 Settings → Secrets and variables → Actions):
  GOATCOUNTER_CODE   Variable  사이트 코드 (https://<코드>.goatcounter.com)
  GOATCOUNTER_TOKEN  Secret    GoatCounter [사용자 이름] → API 에서 만든 토큰
둘 중 하나라도 없으면 아무것도 하지 않고 끝납니다.

API: https://www.goatcounter.com/api  (초당 4회 제한 → 호출 사이에 잠깐 쉼)
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

CODE = os.environ.get("GOATCOUNTER_CODE", "").strip()
TOKEN = os.environ.get("GOATCOUNTER_TOKEN", "").strip()
OUT = "data/visitors.json"
PERIODS = [7, 30, 365]


def api(path, **params):
    url = "https://%s.goatcounter.com/api/v0%s?%s" % (CODE, path, urllib.parse.urlencode(params))
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                time.sleep(0.35)
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 3:      # 요청 한도 → 잠깐 쉬고 다시
                time.sleep(2 + attempt * 2)
                continue
            fail("GoatCounter API %s → HTTP %s: %s" % (path, e.code, e.read().decode("utf-8", "replace")[:300]))
        except Exception as e:                      # 연결 실패 · 응답 형식 오류 등
            fail("GoatCounter API %s → %s" % (path, repr(e)[:300]))
    return {}


def fail(msg):
    """오류를 Actions 요약(annotation)에도 남겨 로그를 열지 않아도 보이게 함. (토큰은 들어가지 않음)"""
    msg = " ".join(msg.split())
    print("::error title=방문자 집계 실패::" + msg)
    raise SystemExit(1)


def named(rows, limit):
    return [{"name": (r.get("name") or "").strip(), "code": str(r.get("id") or "").strip(), "count": int(r.get("count") or 0)} for r in (rows or [])[:limit]]


def is_kr(r):
    return str(r.get("id") or "").strip().upper() == "KR" or "korea" in (r.get("name") or "").lower() and "north" not in (r.get("name") or "").lower()


def geo_history(daily, now):
    """날짜별 국내/국외 방문자. API 에 날짜별 국가 값이 없어 하루씩 물어보고 파일에 쌓아 둠.
    이미 쌓인 날은 다시 묻지 않고(최근 2일만 새로 고침), 방문이 없던 날은 건너뜀."""
    try:
        with open(OUT, encoding="utf-8") as f:
            geo = json.load(f).get("geo") or {}
    except Exception:
        geo = {}
    recent = {(now - dt.timedelta(days=i)).strftime("%Y-%m-%d") for i in range(2)}
    asked = 0
    for d in daily:
        day, count = d["day"], d["count"]
        if not count or (day in geo and day not in recent) or asked >= 120:
            continue
        locs = api("/stats/locations", start=day + "T00:00:00Z", end=day + "T23:59:59Z", limit=100).get("stats") or []
        asked += 1
        kr = sum(int(r.get("count") or 0) for r in locs if is_kr(r))
        etc = sum(int(r.get("count") or 0) for r in locs if not is_kr(r) and (r.get("name") or r.get("id")))
        geo[day] = {"kr": kr, "etc": etc}
    print("국내/국외: %d일 새로 확인 · 모두 %d일" % (asked, len(geo)))
    return dict(sorted(geo.items()))


def main():
    if not CODE or not TOKEN:
        print("GOATCOUNTER_CODE / GOATCOUNTER_TOKEN 이 없어 건너뜁니다.")
        return 0
    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    end = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    periods = {}
    for days in PERIODS:
        start = (now - dt.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
        total = api("/stats/total", start=start, end=end)
        hits = api("/stats/hits", start=start, end=end, limit=100)
        refs = api("/stats/toprefs", start=start, end=end, limit=20)
        locs = api("/stats/locations", start=start, end=end, limit=20)
        periods[str(days)] = {
            "total": int(total.get("total") or 0),
            "events": int(total.get("total_events") or 0),
            "daily": [{"day": s.get("day"), "count": int(s.get("daily") or 0)} for s in (total.get("stats") or []) if s.get("day")],
            "pages": [{"path": h.get("path") or "", "title": h.get("title") or "", "count": int(h.get("count") or 0), "event": bool(h.get("event"))}
                      for h in (hits.get("hits") or [])],
            "refs": named(refs.get("stats"), 20),
            "locations": named(locs.get("stats"), 20),
        }
        print("%4d일: 방문자 %d · 페이지 %d개" % (days, periods[str(days)]["total"], len(periods[str(days)]["pages"])))
    geo = geo_history(periods[str(max(PERIODS))]["daily"], now)
    out = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "source": "goatcounter", "periods": periods, "geo": geo}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:
        fail("처리 중 오류: " + repr(e)[:300])
