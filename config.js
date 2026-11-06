// הגדרות חיבור ל-Supabase. כאן: סביבה מקומית (docker compose).
// לפני עלייה לאוויר מחליפים ל-URL ול-anon key מהפרויקט ב-supabase.com
// (ה-anon key מיועד להיות ציבורי; ההגנה היא ב-RLS ולא בהסתרת המפתח).
window.SUPABASE_URL = window.location.origin;   // nginx מעביר /rest/v1 ל-PostgREST
window.SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6ImxvY2FsIiwiZXhwIjo0MTAyNDQ0ODAwfQ.OakbgMRjOiRSl1REOEkxLcqpKrCK8RWeo9njW-iyDKQ";
