# WeddingSite

אתר סטטי (HTML/CSS/JS) עם Supabase כמסד נתונים.

## פיתוח מקומי

דרישה: Docker.

```bash
docker compose up -d      # מרים DB + API + שרת סטטי
```

האתר: http://localhost:8080 (שינויים בקבצים מופיעים ברענון)

| פקודה | מה עושה |
|---|---|
| `docker compose logs -f` | לוגים |
| `docker compose down` | עוצר (הנתונים נשמרים) |
| `docker compose down -v` | עוצר ומוחק את ה-DB (המיגרציות ירוצו מחדש בהרמה הבאה) |
| `docker compose exec db psql -U postgres` | קונסולת SQL (או מבחוץ: `localhost:54322`, סיסמה `postgres`) |

ממשק ניהול ל-DB (Adminer): http://localhost:8081 — System: PostgreSQL, Server: `db`, User/Password/Database: `postgres`

### איך זה בנוי
- `db` – Postgres. מריץ את `local/00-roles.sql` ואת המיגרציות רק ביצירה ראשונה של ה-DB.
- `rest` – PostgREST, אותה שכבת REST ש-Supabase משתמש בה, כך ש-`supabase-js` עובד זהה.
- `web` – nginx: מגיש את קבצי האתר ומעביר `/rest/v1/*` ל-`rest`.

### מיגרציות
קבצי SQL ב-`supabase/migrations/`. מיגרציה חדשה:
1. מוסיפים קובץ `YYYYMMDDHHMMSS_name.sql`.
2. מוסיפים לו שורת volume ב-`docker-compose.yml` (initdb לא קורא תת-תיקיות).
3. `docker compose down -v && docker compose up -d`.

## עלייה לאוויר
1. יוצרים פרויקט ב-supabase.com ומריצים את קבצי המיגרציות ב-SQL editor.
2. ב-`config.js` מחליפים `SUPABASE_URL` ו-`SUPABASE_ANON_KEY` לערכים של הפרויקט (Settings → API).
3. מוחקים את `debug.html`, `debug.js` והקישור אליו מ-`index.html` ואת מדיניות `test anon read/insert`, ומגדירים RLS אמיתי.
