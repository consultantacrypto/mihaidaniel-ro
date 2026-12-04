# mihaidaniel.ro

Site-ul lui Mihai Daniel. Pagina care vinde este consultanța 1 la 1: 60 de minute, online, 200 EUR, pe `/consultanta-crypto`, plătită prin Stripe.

## Rulare locală

```bash
npm install
cp .env.example .env.local
npm run dev
```

Deschide [http://localhost:3000](http://localhost:3000).

```bash
npm test
npm run lint
npm run build
```

## Variabile de mediu

Setează-le în Vercel pe proiectul de producție și fă redeploy. Nu redenumi variabilele Stripe deja folosite.

| Variabilă | Obligatoriu | Exemplu | Ce face |
|---|---|---|---|
| `NEXT_PUBLIC_BASE_URL` | da | `https://www.mihaidaniel.ro` | URL-ul de success/cancel la Stripe. Fără slash la final. |
| `STRIPE_SECRET_KEY` | da | `sk_live_...` | Cheia secretă Stripe. Deja setată în producție. |
| `STRIPE_WEBHOOK_SECRET` | da | `whsec_...` | Semnătura webhook-ului `checkout.session.completed`. |
| `STRIPE_PRICE_ID_CONSULTANCY` | nu | `price_...` | Prețul din catalog. Dacă lipsește, rămâne 200 EUR în cod. |
| `STRIPE_PRICE_ID_COURSE` | nu | `price_...` | Prețul din catalog. Dacă lipsește, rămâne 250 EUR în cod. |
| `RESEND_API_KEY` | da, pentru email | `re_...` | Email după plată, ghid, parteneriate și formularul de contact. |
| `BOOKING_URL` | nu | `https://cal.com/mihai/consultanta` | Calendar după plată. Dacă lipsește sau nu e https, butonul și embed-ul nu apar. |
| `WHATSAPP_NUMBER` | nu | `40731490099` | Număr pentru linkul `wa.me`, doar cifre. Dacă lipsește, se folosește `40731490099`. |
| `CONTACT_EMAIL` | nu | `contact@stirilecrypto.ro` | Inbox pentru formular, reply-to la emailuri. Dacă lipsește, se folosește adresa de mai sus. |
| `AFF_STATS_KEY` | nu, pentru citire | secret lung | Protejează `GET /api/r/stats`. Fără ea, ruta răspunde 404. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | nu, pentru log durabil | URL + token | Clickurile `/r/{slug}` și jurnalul reminder-ului de plată (trimis, dezabonat, plată). Pe proiectul Vercel sunt deja setate. Merge și perechea `UPSTASH_REDIS_REST_*`. |
| `RECOVERY_EMAIL_ENABLED` | nu | `true` | Doar valoarea exactă `true` trimite reminder-ul. Lipsește sau orice altceva: dry-run în log, fără Resend. |
| `RECOVERY_UNSUBSCRIBE_SECRET` | da, ca să poată pleca reminder-ul | secret lung | Cheie HMAC pentru linkul de dezabonare. Nu are valoare în cod. Fără ea, trimiterea rămâne în coadă. |

Adresa afișată în footer, pe `/contact` și în datele structurate este `contact@stirilecrypto.ro`. Dacă `CONTACT_EMAIL` este setată, ea schimbă inbox-ul formularului, reply-to și adresa din mesajul de după plată. Dacă lipsește, se folosește aceeași adresă.

Un `BOOKING_URL` sau un număr greșit nu produce un link stricat: opțiunea respectivă e ascunsă. WhatsApp-ul și emailul au valorile de mai sus ca rezervă doar când variabila lipsește, nu când e setată greșit.

## După plată

Stripe rămâne pe același checkout: aceleași produse, prețuri, `mode: payment`, coduri promo, același `cancel_url`. La success se păstrează `success=true` și `type`, și se adaugă `session_id={CHECKOUT_SESSION_ID}` ca să putem verifica plata.

Cumpărătorul rămâne pe pagină. Fără `BOOKING_URL`, butonul mare este WhatsApp, cu un mesaj în română gata scris. Emailul de confirmare (webhook-ul existent) spune același lucru și adaugă calendarul doar dacă `BOOKING_URL` e setat.

## Măsurare

UTM-urile `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` se salvează în `localStorage` și în cookie-ul `md_utm` (90 de zile, last touch). La checkout intră în `metadata` pe sesiunea Stripe și în `client_reference_id` (`source:x|medium:bio|campaign:consult|content:pin-v1`). Webhook-ul le are pe `session.metadata` și le scrie în log.

## Reminder de plată

Checkbox-ul de pe formularul de consultanță este nebifat. Plata merge și fără el. Dacă e bifat, sesiunea primește `metadata.recovery_consent=true`, `recovery_consent_at` (ISO) și `metadata.locale` (`ro` sau `en`). `consent_collection` rămâne nesetat.

La `checkout.session.expired`, webhook-ul existent pune sesiunea într-o coadă în KV-ul deja folosit (aceeași pereche Upstash / Vercel KV). Nu pleacă email pe loc. Cron-ul `/api/recovery-email/cron` (oră, minutul 17, același `CRON_SECRET` ca la verificarea de adrese) trimite o singură dată, la cel puțin 24 de ore după expirare, doar dacă toate condițiile sunt adevărate: acord, URL de recovery, adresa nu e dezabonată, n-a mai primit reminder în ultimele 30 de zile și nu are între timp o plată de consultanță reușită. Linkul de dezabonare e semnat HMAC. În log apare doar adresa mascată.

Cât timp `RECOVERY_EMAIL_ENABLED` nu este exact `true`, handler-ul scrie dry-run și nu apelează Resend. Previzualizarea textului este `GET /api/recovery-email/preview?locale=ro` sau `locale=en`. Răspunde 404 când `VERCEL_ENV=production`.

La activare, în Stripe Dashboard, pe endpoint-ul existent `/api/webhook`, se adaugă evenimentul `checkout.session.expired`. Nu se pornește emailul de recovery din Stripe și nu se schimbă prețul, Price ID-ul, `allow_promotion_codes` sau `consent_collection`. Apoi se setează `RECOVERY_EMAIL_ENABLED=true` și `RECOVERY_UNSUBSCRIBE_SECRET` în Vercel și se face redeploy. Dacă planul Vercel acceptă doar cron zilnic, programul din `vercel.json` se schimbă la o dată pe zi: coada tot așteaptă 24 de ore, iar trimiterea pleacă la rularea următoare.

Evenimentul GA4 `purchase` pleacă doar după `GET /api/checkout/verify`, când Stripe spune că sesiunea e `paid`. `value` este suma încasată (200 pentru consultanță la preț întreg, mai puțin dacă există cupon), `currency` EUR, `transaction_id` este id-ul sesiunii. Se trimite o singură dată per sesiune în browser (`localStorage`). O vizită la `?success=true` fără sesiune plătită nu trimite evenimentul.

GA4 (`G-ZYYJ251HYH`) se încarcă și acum fără banner de consimțământ și fără Consent Mode. Asta rămâne de verificat juridic; bannerul nu e în acest schimb.

Limba implicită este româna. `Accept-Language: en` nu mai redirecționează spre `/en`. Comutatorul RO/EN rămâne și păstrează query string-ul, inclusiv UTM.

## Linkuri de afiliat

`/r/bybit`, `/r/okx`, `/r/redotpay` și `/r/tangem` înregistrează clickul și răspund cu 302 către partener. Canalul scurt `?s=` (de exemplu `x`, `yt`, `tt`, `qe`, `sc`) ține loc de `utm_source` când acesta lipsește. Pe URL-ul de promoție Tangem (`&promocode=` în path, fără `?`) nu se adaugă `utm_*`. De la `2026-12-01T00:00:00Z` destinația este URL-ul de bază și `utm_*` se adaugă la fel ca la celelalte slug-uri, fără redeploy. Taxonomia UTM, exemplele și pașii din Vercel (proiectul `mihaidaniel-ro`) sunt în [docs/affiliate-attribution.md](docs/affiliate-attribution.md).
