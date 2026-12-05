// JS = ההתנהגות: דברים שקורים באתר בזמן שהוא פתוח

// מסמנים ל-CSS שה-JS עובד (כך האנימציות לא יסתירו תוכן אם משהו נכשל)
document.documentElement.classList.add("js");

// ---------- 1. ספירה לאחור ----------
// תחילת האירוע: 5.2.2027 בשעה 11:00. (חודשים ב-JS מתחילים מ-0, לכן פברואר = 1)
const weddingDate = new Date(2027, 1, 5, 11, 0, 0);

const pad = (n) => String(n).padStart(2, "0");   // 7 -> "07"

function updateCountdown() {
  const diff = weddingDate - new Date();          // ההפרש במילישניות

  if (diff <= 0) {                                // התאריך הגיע!
    ["days", "hours", "minutes", "seconds"].forEach((id) => {
      document.getElementById(id).textContent = "00";
    });
    return;
  }

  const days    = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours   = Math.floor(diff / (1000 * 60 * 60)) % 24;
  const minutes = Math.floor(diff / (1000 * 60)) % 60;
  const seconds = Math.floor(diff / 1000) % 60;

  document.getElementById("days").textContent    = days;               // בלי אפסים מובילים: 90 ולא 090
  document.getElementById("hours").textContent   = pad(hours);
  document.getElementById("minutes").textContent = pad(minutes);
  document.getElementById("seconds").textContent = pad(seconds);
}

updateCountdown();                    // מריצים מיד
setInterval(updateCountdown, 1000);   // ואז כל שנייה

// ---------- 1ב. קווים מצוירים ביד: מודדים כל קו כדי שיוכל "להצטייר" ----------
document.querySelectorAll(".drawn path").forEach((path) => {
  path.style.setProperty("--len", Math.ceil(path.getTotalLength()) + 2);
});

// ---------- 2. הופעה עדינה של אלמנטים בזמן גלילה ----------
const revealEls = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);          // מספיק פעם אחת
      }
    });
  }, { threshold: 0.15 });

  revealEls.forEach((el, i) => {
    // בפתיחה: כל אלמנט מופיע קצת אחרי הקודם
    if (el.closest(".hero")) el.style.transitionDelay = `${i * 0.15}s`;
    observer.observe(el);
  });
} else {
  revealEls.forEach((el) => el.classList.add("visible"));
}

// "לעדכון אישור ההגעה": עובד רק למי שכבר פתח את הקישור האישי (rsvp.js שמר את הקוד בדפדפן).
// בלי קוד שמור הכפתור לא יכול לעבוד, ולכן מסתירים את כל הבלוק.
(function () {
  const block = document.querySelector(".update-rsvp");
  if (!block) return;
  let code = null;
  try { code = localStorage.getItem("rsvpCode"); } catch (e) { /* אחסון חסום */ }
  if (code && /^[0-9a-f]{8}$/.test(code)) {
    block.querySelector("a").href = "rsvp.html?code=" + encodeURIComponent(code);
  } else {
    block.style.display = "none";
  }
})();
