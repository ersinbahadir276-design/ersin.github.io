#!/bin/sh
# Sitemap'teki tüm sayfaları IndexNow ile Bing, Yandex ve diğer katılımcı arama motorlarına bildirir.
# Kullanım (depo kökünden, site yayına alındıktan sonra): sh rehber/_kaynak/indexnow.sh
KEY=85f136a5eaf49ce048335b8f79975fa0
HOST=ersinbahadir276-design.github.io
URLS=$(grep -o '<loc>[^<]*' rehber/sitemap.xml | sed 's/<loc>//' | python3 -c 'import sys,json;print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))')
curl -s -o /dev/null -w 'IndexNow yanıtı: %{http_code}\n' -X POST https://api.indexnow.org/indexnow \
  -H 'Content-Type: application/json; charset=utf-8' \
  -d "{\"host\":\"$HOST\",\"key\":\"$KEY\",\"keyLocation\":\"https://$HOST/ersin.github.io/rehber/$KEY.txt\",\"urlList\":$URLS}"
