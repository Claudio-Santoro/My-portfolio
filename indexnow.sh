#!/bin/sh
# Avvisa Bing, Yandex & co. (IndexNow) che le pagine della sitemap sono cambiate.
# Lancialo dopo il push, quando le modifiche sono online:  sh indexnow.sh
KEY=282b8e0a18b22169a1f01d0a46495820
URLS=$(grep -o '<loc>[^<]*' sitemap.xml | cut -c6- | sed 's/.*/"&"/' | paste -sd, -)
curl -sS -o /dev/null -w 'IndexNow: HTTP %{http_code}\n' -X POST https://api.indexnow.org/indexnow \
  -H 'Content-Type: application/json; charset=utf-8' \
  -d "{\"host\":\"claudiosantoro.dev\",\"key\":\"$KEY\",\"keyLocation\":\"https://claudiosantoro.dev/$KEY.txt\",\"urlList\":[$URLS]}"
