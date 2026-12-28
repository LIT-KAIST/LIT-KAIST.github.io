#!/usr/bin/env python3
"""Google Search Console 검색어 → data/search_console.json  (관리자 화면 '방문자 분석'의 검색어 표)

필요한 값 (GitHub 저장소 Settings → Secrets and variables → Actions):
  GSC_SERVICE_ACCOUNT  Secret    Google Cloud 서비스 계정 키(JSON 전체). 그 계정의 이메일을
                                 Search Console → 설정 → 사용자 및 권한 에 '제한됨'으로 추가해야 함
  GSC_SITE             Variable  (선택) 속성 주소. 기본 https://lit.kaist.ac.kr/
                                 도메인 속성이면 sc-domain:lit.kaist.ac.kr
키가 없으면 아무것도 하지 않고 끝납니다.
"""
import datetime as dt
import json
import os
import sys
import urllib.parse

KEY = os.environ.get("GSC_SERVICE_ACCOUNT", "").strip()
SITE = os.environ.get("GSC_SITE", "").strip() or "https://lit.kaist.ac.kr/"
OUT = "data/search_console.json"
DAYS = 28


def main():
    if not KEY:
        print("GSC_SERVICE_ACCOUNT 가 없어 건너뜁니다.")
        return 0
    try:
        from google.oauth2 import service_account
        from google.auth.transport.requests import AuthorizedSession
    except ImportError:
        raise SystemExit("google-auth · requests 가 필요합니다: pip install google-auth requests")
    creds = service_account.Credentials.from_service_account_info(
        json.loads(KEY), scopes=["https://www.googleapis.com/auth/webmasters.readonly"])
    session = AuthorizedSession(creds)
    end = dt.date.today() - dt.timedelta(days=2)          # Search Console 은 2~3일 늦게 집계됨
    start = end - dt.timedelta(days=DAYS - 1)
    url = "https://www.googleapis.com/webmasters/v3/sites/%s/searchAnalytics/query" % urllib.parse.quote(SITE, safe="")

    def query(dimension, limit):
        r = session.post(url, json={"startDate": start.isoformat(), "endDate": end.isoformat(), "dimensions": [dimension], "rowLimit": limit}, timeout=30)
        if r.status_code != 200:
            raise SystemExit("Search Console API → HTTP %s: %s" % (r.status_code, r.text[:300]))
        return [{dimension: row["keys"][0], "clicks": int(row.get("clicks", 0)), "impressions": int(row.get("impressions", 0)),
                 "ctr": round(row.get("ctr", 0), 4), "position": round(row.get("position", 0), 1)} for row in r.json().get("rows", [])]

    out = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "site": SITE,
           "range": {"start": start.isoformat(), "end": end.isoformat()},
           "queries": query("query", 25), "pages": query("page", 25)}
    print("검색어 %d개 · 페이지 %d개 (%s ~ %s)" % (len(out["queries"]), len(out["pages"]), start, end))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
