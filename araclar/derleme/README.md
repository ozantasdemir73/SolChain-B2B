# Derleme hattı (uygulama/index.html)

`uygulama/index.html` bu dosyalardan üretilir. Sırayla:

```
cp index.orig.html F
node parser.js F      # iki dilli ayrıştırıcı
node sector.js F      # 11 sektör
node chain.js F       # Phantom / Solana programı
node sade.js F        # sade menü, genel bakış ve metinler
node build.js F dict.txt   # TR→EN sözlük ve dil düğmesi
node db.js F          # Supabase: giriş, belgeler, pilot alanı
cp F ../../uygulama/index.html
```

`onkontrol.js`: belgelerin otomatik ön kontrolü; `db.js` sayfaya kendisi ekler. Testi: `node onkontrol.test.js`

`db.js` yalnızca herkese açık (publishable) Supabase anahtarını içerir; gizli anahtar yoktur.
Yerel sunucu: `node serve.js <klasör> 5178`
