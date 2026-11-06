// JS = ההתנהגות: דברים שקורים באתר בזמן שהוא פתוח

// 1. ספירה לאחור לתאריך החתונה (חודשים ב-JS מתחילים מ-0, לכן פברואר = 1)
const weddingDate = new Date(2027, 1, 5, 20, 0, 0); // פברואר = 1

function updateCountdown() {
  const diff = weddingDate - new Date();   // ההפרש במילישניות
  if (diff <= 0) return;                   // אם התאריך עבר, לא עושים כלום

  document.getElementById("days").textContent    = Math.floor(diff / (1000 * 60 * 60 * 24));
  document.getElementById("hours").textContent   = Math.floor(diff / (1000 * 60 * 60)) % 24;
  document.getElementById("minutes").textContent = Math.floor(diff / (1000 * 60)) % 60;
  document.getElementById("seconds").textContent = Math.floor(diff / 1000) % 60;
}

updateCountdown();                  // מריצים מיד
setInterval(updateCountdown, 1000); // ואז כל שנייה

// 2. כפתור אישור הגעה
document.getElementById("rsvpBtn").addEventListener("click", function () {
  document.getElementById("rsvpMsg").textContent = "איזה כיף! נתראה בחתונה 💛";
});
