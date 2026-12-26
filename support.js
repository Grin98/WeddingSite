// כפתור תמיכה טכנית צף (פינה ימנית תחתונה). לחיצה פותחת חלון עם הודעה ומספר טלפון.
// אותו קובץ אפשר לטעון בכל דף: הוא יוצר את הכפתור והחלון בעצמו (העיצוב ב-support.css).
(function () {
  const PHONE = "+972544598822";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "support-fab";
  btn.setAttribute("aria-label", "תמיכה טכנית");
  btn.title = "תמיכה טכנית";
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.4" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/>' +
    '<rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/>' +
    '<path d="M20 19c0 1.7-1.8 3-4 3h-2"/></svg>';

  const dlg = document.createElement("dialog");
  dlg.className = "support-dialog";
  dlg.setAttribute("aria-labelledby", "supportText");
  dlg.innerHTML =
    '<button type="button" class="support-close" aria-label="סגירה">&times;</button>' +
    '<img class="support-img" src="images/ill-support.webp" width="640" height="596" ' +
    'alt="איור של רוני עובד מול המחשב, מוקף בכוסות קפה ותה" decoding="async">' +
    '<p id="supportText"><strong class="support-title">למקרה ומצאתם תקלה</strong> ' +
    '<span class="support-sub">בבקשה תכתבו לקוף שעשה את זה:</span></p>' +
    '<p>טלפון <a class="support-phone" dir="ltr" href="tel:' + PHONE + '">' + PHONE + "</a></p>";

  btn.addEventListener("click", () => dlg.showModal());
  dlg.querySelector(".support-close").addEventListener("click", () => dlg.close());
  // לחיצה על הרקע האפור (מחוץ לחלון) סוגרת
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  document.body.append(btn, dlg);
})();
