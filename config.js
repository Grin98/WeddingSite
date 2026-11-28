// הגדרות חיבור ל-Supabase.
// ב-localhost: סביבה מקומית (docker compose, nginx מעביר /rest/v1 ל-PostgREST).
// בכל מקום אחר: פרויקט Wedding ב-supabase.com.
// (ה-anon key מיועד להיות ציבורי; ההגנה היא ב-RLS ולא בהסתרת המפתח).
(function () {
  var isLocal = ["localhost", "127.0.0.1"].indexOf(window.location.hostname) !== -1;
  if (isLocal) {
    window.SUPABASE_URL = window.location.origin;
    window.SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6ImxvY2FsIiwiZXhwIjo0MTAyNDQ0ODAwfQ.OakbgMRjOiRSl1REOEkxLcqpKrCK8RWeo9njW-iyDKQ";
  } else {
    window.SUPABASE_URL = "https://boayzoagrotmoeqssgip.supabase.co";
    window.SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJvYXl6b2Fncm90bW9lcXNzZ2lwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NjMwNzMsImV4cCI6MjExMTQzOTA3M30.sxqOSHE2sg5Mr04DPPF37rJwKOlNKOUYea_nq8JLF8Q";
  }
})();
