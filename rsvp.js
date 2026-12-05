// JS של דף אישור ההגעה: בונה כרטיס לכל מגיע, בודק את התשובות ושולח ל-Supabase

const form = document.getElementById("rsvpForm");
const statusEl = document.getElementById("formStatus");
const submitBtn = document.getElementById("submitBtn");
const peopleList = document.getElementById("peopleList");

const field = (name) => form.elements[name];

// ---------- הקוד האישי מהקישור (rsvp.html?code=...) ----------
// הקוד מהקישור, ואם אין: הקוד ששמרנו בדפדפן כשהמוזמן מילא את הטופס בפעם הקודמת
// (כך הכפתור "לעדכון אישור ההגעה" בדף הבית עובד בלי הקישור האישי)
const CODE_KEY = "rsvpCode";
const urlCode = new URLSearchParams(window.location.search).get("code");
const storedCode = (() => { try { return localStorage.getItem(CODE_KEY); } catch (e) { return null; } })();
const code = urlCode || storedCode;
function rememberCode(value) { try { localStorage.setItem(CODE_KEY, value); } catch (e) { /* אחסון חסום: ממשיכים בלי */ } }
function forgetCode() { try { localStorage.removeItem(CODE_KEY); } catch (e) { /* ignore */ } }
const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
let guest = null;   // פרטי המוזמן שהחזיר get_my_rsvp (שם, תשובה קודמת אם יש)
let loadedVersion = null;   // responded_at שהדף טען: אם הוא השתנה בינתיים, השרת דוחה את השליחה (stale)

// הערך של כפתור הבחירה שנבחר בקבוצה (או null אם עוד לא נבחר כלום)
function radio(name) {
  const el = form.querySelector('input[name="' + name + '"]:checked');
  return el ? el.value : null;
}
function show(id, visible) { document.getElementById(id).hidden = !visible; }

// כמה אנשים מגיעים (מספר שלם), או null אם עוד לא נבחר / לא תקין
function getGuests() {
  const value = field("count").value;
  if (!value) return null;
  const n = Number(value === "other" ? field("countOther").value : value);
  const min = value === "other" ? 9 : 1;
  return Number.isInteger(n) && n >= min && n <= 50 ? n : null;
}

// ---------- המגיעים: מצב (state) שנשמר גם כשמשנים את המספר ----------
const DIETARY = [
  ["none", "לא"],
  ["vegetarian", "צמחוני"],
  ["vegan", "טבעוני"],
  ["allergy", "רגישות / אלרגיה למזון"],
  ["other", "אחר"],
];
const SHUTTLE = [
  ["no", "לא"],
  ["haifa", "כן, מחיפה"],
  ["tel_aviv_herzliya", "כן, מתל אביב / הרצליה"],
];
const people = [];   // מערך של { id, name, child, dietary, details, shuttle }. הראשון הוא המוזמן עצמו
const newPerson = () => ({ id: null, name: "", child: false, dietary: "none", details: "", shuttle: "no" });
const needsDetails = (p) => p.dietary === "allergy" || p.dietary === "other";

// שם מגיע: עברית בלבד (אותיות, רווח, מקף, גרש, גרשיים), לפחות שתי אותיות. רצף רווחים הופך לרווח אחד
const cleanName = (value) => value.replace(/\s+/g, " ").trim();
const HEBREW_NAME = /^[\u05D0-\u05EA][\u05D0-\u05EA'\u2019\u05F3"\u05F4 -]*$/;
const hebrewLetters = (value) => (value.match(/[\u05D0-\u05EA]/g) || []).length;
// חייבים שם פרטי ושם משפחה: מילה ראשונה והשאר, לפחות שתי אותיות בכל אחד
const nameProblem = (value) => {
  const n = cleanName(value);
  if (hebrewLetters(n) < 2) return "short";
  if (!HEBREW_NAME.test(n)) return "chars";
  const [first, ...rest] = n.split(" ");
  if (!rest.length) return "words";
  return hebrewLetters(first) < 2 || hebrewLetters(rest.join(" ")) < 2 ? "words" : null;
};

function optionsHtml(list) {
  return list.map(([value, label]) => '<option value="' + value + '">' + label + "</option>").join("");
}

// בונה מחדש את הכרטיסים. כשיש יותר מאדם אחד: שם + תיבת "ילד/ה" לכל אחד
function renderPeople(total) {
  while (people.length < total) people.push(newPerson());
  const multi = total > 1;
  peopleList.innerHTML = "";

  for (let i = 0; i < total; i++) {
    const p = people[i];
    const card = document.createElement("div");
    card.className = "person";
    card.dataset.index = i;
    card.innerHTML =
      (multi
        ? '<div class="person-head"><span class="badge">' + (i + 1) + "</span>" +
          '<input type="text" class="p-name" maxlength="40" autocomplete="off" placeholder="שם פרטי ושם משפחה" ' +
          'aria-label="שם מלא של מגיע/ה ' + (i + 1) + '"></div>'
        : "") +
      '<div class="person-fields">' +
        '<label class="p-field"><span>רגישות למזון / מנה מיוחדת</span><select class="p-dietary">' + optionsHtml(DIETARY) + "</select></label>" +
        '<label class="p-field"><span>הסעה</span><select class="p-shuttle">' + optionsHtml(SHUTTLE) + "</select></label>" +
      "</div>" +
      '<label class="p-details" hidden><span>נא לפרט</span><input type="text" class="p-details-input" maxlength="200" autocomplete="off"></label>' +
      (multi ? '<label class="opt"><input type="checkbox" class="p-child"><span>ילד/ה בגילאי 3–8</span></label>' : "");

    // ממלאים ערכים קיימים (לא דרך HTML, כדי שטקסט שהוקלד לא יפורש כקוד)
    if (multi) {
      const nameInput = card.querySelector(".p-name");
      nameInput.value = p.name;
      if (i === 0) nameInput.readOnly = true;   // השם של המוזמן ידוע לנו מהקישור
    }
    card.querySelector(".p-dietary").value = p.dietary;
    card.querySelector(".p-shuttle").value = p.shuttle;
    card.querySelector(".p-details-input").value = p.details;
    card.querySelector(".p-details").hidden = !needsDetails(p);
    if (multi) card.querySelector(".p-child").checked = p.child;
    peopleList.appendChild(card);
  }

  document.getElementById("peopleTitle").textContent = multi ? "פרטי המגיעים" : "עוד כמה פרטים";
  document.getElementById("peopleHint").textContent =
    multi ? "נא למלא שם מלא ולבחור את ההעדפות של כל אחד מהמגיעים." : "";
}

// עדכון ה-state כשכותבים/בוחרים בתוך כרטיס
function onPersonEdit(event) {
  const card = event.target.closest(".person");
  if (!card) return;
  const p = people[Number(card.dataset.index)];
  const t = event.target;
  if (t.classList.contains("p-name")) p.name = t.value;
  else if (t.classList.contains("p-dietary")) {
    p.dietary = t.value;
    card.querySelector(".p-details").hidden = !needsDetails(p);
  }
  else if (t.classList.contains("p-shuttle")) p.shuttle = t.value;
  else if (t.classList.contains("p-details-input")) p.details = t.value;
  else if (t.classList.contains("p-child")) p.child = t.checked;
  t.classList.remove("invalid");
  // כשמתקנים שדה, הודעת השגיאה הכללית נעלמת
  form.querySelector('[data-error="people"]').textContent = "";
}
peopleList.addEventListener("input", onPersonEdit);
peopleList.addEventListener("change", onPersonEdit);

// ---------- הצגה והסתרה של שאלות לפי התשובות ----------
let renderedFor = null;   // לכמה אנשים בנויים הכרטיסים כרגע

function updateVisibility() {
  const attending = radio("attending");        // "yes" / "no" / null
  const yes = attending === "yes";
  const guests = getGuests();

  show("formEnd", attending !== null);         // "שלח" והתודה מופיעים אחרי השאלה הראשונה
  show("q-notes", attending !== null);         // מי שלא מגיע: רק הערות (אנחנו מזהים אותם מראש)

  show("q-count", yes);
  show("q-count-other", yes && field("count").value === "other");

  show("q-people", yes && Boolean(guests));
  if (yes && guests && guests !== renderedFor) { renderPeople(guests); renderedFor = guests; }
  if (!(yes && guests)) renderedFor = null;
}
form.addEventListener("change", updateVisibility);
field("countOther").addEventListener("input", updateVisibility);
updateVisibility();

// ---------- בדיקת תקינות ----------
function validate() {
  const errors = {};
  const attending = radio("attending");
  const yes = attending === "yes";
  const data = { attending: yes, notes: field("notes").value.trim() || null };

  if (!attending) errors.attending = "נא לבחור אפשרות.";

  if (yes) {
    const guests = getGuests();
    if (!field("count").value) errors.count = "נא לבחור כמה אנשים מגיעים.";
    else if (!guests) errors.count = "נא להזין מספר בין 9 ל-50.";

    if (guests) {
      const multi = guests > 1;
      let bad = false;
      let badChars = false;
      let badWords = false;
      Array.from(peopleList.children).forEach((card, i) => {
        const p = people[i];
        const nameInput = card.querySelector(".p-name");
        const detailsInput = card.querySelector(".p-details-input");
        if (nameInput && i > 0) {
          const problem = nameProblem(p.name);
          nameInput.classList.toggle("invalid", Boolean(problem));
          bad = bad || Boolean(problem);
          badWords = badWords || problem === "words";
          badChars = badChars || problem === "chars" || (problem === "short" && /[^\s\u05D0-\u05EA]/.test(p.name));
        }
        const detailsInvalid = needsDetails(p) && !p.details.trim();
        detailsInput.classList.toggle("invalid", detailsInvalid);
        bad = bad || detailsInvalid;
      });
      if (bad) {
        errors.people = "נא למלא את כל השדות המסומנים באדום.";
        if (badWords) errors.people += " יש לכתוב שם פרטי ושם משפחה.";
        if (badChars) errors.people += " את השמות יש לכתוב בעברית בלבד.";
      }

      // האיבר הראשון הוא המוזמן עצמו; ל-id יש רק מי שכבר נשמר בעבר
      data.people = people.slice(0, guests).map((p, i) => ({
        id: i > 0 ? p.id : null,
        name: i > 0 ? cleanName(p.name) : null,
        is_child: multi ? p.child : false,
        food_preference: p.dietary,
        food_preference_notes: needsDetails(p) ? p.details.trim() : null,
        shuttle: p.shuttle,
      }));
    }
  }
  return { errors, data };
}

// מציג את הודעות השגיאה ליד השאלות, וגולל לראשונה
function showErrors(errors) {
  form.querySelectorAll(".error").forEach((el) => {
    el.textContent = errors[el.dataset.error] || "";
  });
  const firstKey = Object.keys(errors)[0];
  if (firstKey) {
    const target = firstKey === "people" ? peopleList.querySelector(".invalid") : null;
    (target || form.querySelector('[data-error="' + firstKey + '"]'))
      .scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// ---------- שליחה ----------
// מסך התודה. מי שמגיע מקבל את האיור שלנו רוקדים + טקסט שמח.
// מי שלא מגיע מקבל את האיור שלנו עושים לב + תודה על העדכון.
function showThanks(attending) {
  const card = document.getElementById("rsvpCard");
  card.classList.add("done");   // מסתיר את המבצבצים (innerHTML מחליף אותם) ומחזיר מרווח רגיל
  card.innerHTML = attending
    ? '<div class="thanks thanks-yes">' +
        '<figure class="ill ill-party">' +
          '<img src="images/ill-party.webp" width="560" height="671" alt="איור של עופרי ורוני רוקדים בטירוף">' +
          '<svg class="drawn" viewBox="0 0 400 30" preserveAspectRatio="none" aria-hidden="true">' +
            '<path d="M14 14 C 90 10, 170 18, 230 13 S 340 9, 386 14"/>' +
            '<path class="thin" d="M70 23 C 150 20, 230 25, 320 21"/>' +
          "</svg>" +
        "</figure>" +
        "<h2>יש! נתראה בחתונה</h2>" +
        "<p>קיבלנו את אישור ההגעה שלכם, ואנחנו כבר סופרים את הימים.</p>" +
        "<p>תבואו רעבים ושמחים, מחכים לכם!</p>" +
        '<p class="signoff-names">עופרי ורוני</p>' +
        '<a class="button ghost" href="index.html">לאתר</a>' +
      "</div>"
    : '<div class="thanks thanks-no">' +
        '<figure class="ill ill-heart">' +
          '<img src="images/ill-heart.webp" width="600" height="466" alt="איור של עופרי ורוני עושים לב עם הידיים">' +
          '<svg class="drawn" viewBox="0 0 400 30" preserveAspectRatio="none" aria-hidden="true">' +
            '<path d="M14 14 C 90 10, 170 18, 230 13 S 340 9, 386 14"/>' +
            '<path class="thin" d="M70 23 C 150 20, 230 25, 320 21"/>' +
          "</svg>" +
        "</figure>" +
        '<h2>תודה שעדכנתם אותנו <svg class="icon heart"><use href="#i-heart"/></svg></h2>' +
        '<p class="signoff-names">עופרי ורוני</p>' +
        '<a class="button ghost" href="index.html">לאתר</a>' +
      "</div>";

  // הקו שמתחת לאיור "מצטייר" (אותה אנימציה כמו בדף הבית, מ-style.css)
  const fig = card.querySelector(".ill");
  if (fig) {
    fig.querySelectorAll(".drawn path").forEach((path) => {
      path.style.setProperty("--len", Math.ceil(path.getTotalLength()) + 2);
    });
    document.documentElement.classList.add("js");
    requestAnimationFrame(() => requestAnimationFrame(() => fig.classList.add("visible")));
  }
  card.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async function (event) {
  event.preventDefault();
  statusEl.textContent = "";

  const { errors, data } = validate();
  showErrors(errors);
  if (Object.keys(errors).length) return;

  // שדה המלכודת מולא = בוט. מציגים תודה אבל לא שומרים כלום.
  if (field("website").value) { showThanks(data.attending); return; }

  submitBtn.disabled = true;
  submitBtn.textContent = "שולח...";
  try {
    const { data: ok, error } = await db.rpc("submit_rsvp", {
      p_code: code,
      p_is_attending: data.attending,
      p_notes: data.notes,
      p_people: data.attending ? data.people : null,
      p_expected_version: loadedVersion,
    });
    if (error && error.message === "stale") { await reloadAfterStale(); return; }
    if (error) throw error;
    if (!ok) throw new Error("invite code not found");
    showThanks(data.attending);
  } catch (err) {
    console.error("RSVP failed:", err);
    statusEl.textContent = "משהו השתבש בשליחה. נא לנסות שוב בעוד רגע.";
    submitBtn.disabled = false;
    submitBtn.textContent = "שלח";
  }
});

// ---------- טעינה: זיהוי המוזמן לפי הקוד, ומילוי תשובה קודמת אם יש ----------
function showBlocked(text) {
  // בלי הזמנה תקינה אין טעם בכותרת "אנחנו שמחים להזמין אתכם": מציגים רק את התיבה עם ההסבר
  document.querySelector(".rsvp-head").style.display = "none";
  const card = document.getElementById("rsvpCard");
  card.classList.add("done");   // אין מבצבצים, אז המרווח מעל התיבה חוזר לרגיל (כמו במסך התודה)
  card.innerHTML =
    '<div class="thanks"><h2>' + text + "</h2>" +
    '<p>בבקשה תשתמשו בקישור האישי ששלחנו אליכם או תפנו אלינו</p>' +
    '<a class="button ghost" href="index.html">לאתר</a></div>';
}

function prefill(g) {
  const row = (o) => ({
    id: o.id || null,
    name: o.name || "",
    child: Boolean(o.is_child),
    dietary: o.food_preference || "none",
    details: o.food_preference_notes || "",
    shuttle: o.shuttle || "no",
  });
  people.length = 0;
  people.push({ ...row(g.me), name: (g.name + " " + g.surname).trim() });
  g.others.forEach((o) => people.push(row(o)));
  if (g.is_attending === false) form.querySelector('input[name="attending"][value="no"]').checked = true;
  if (g.is_attending === true) {
    form.querySelector('input[name="attending"][value="yes"]').checked = true;
    const n = people.length;
    if (n <= 8) field("count").value = String(n);
    else { field("count").value = "other"; field("countOther").value = n; }
  }
  field("notes").value = g.notes || "";
}

// תשובה חדשה נשמרה בינתיים (לשונית/מכשיר אחר): טוענים אותה מחדש ומבקשים לבדוק לפני שליחה
async function reloadAfterStale() {
  const { data, error } = await db.rpc("get_my_rsvp", { p_code: code });
  if (error || !data) throw error || new Error("invite code not found");
  guest = data;
  loadedVersion = data.responded_at;
  form.querySelectorAll('input[name="attending"]').forEach((r) => { r.checked = false; });
  field("count").value = "";
  field("countOther").value = "";
  renderedFor = null;
  prefill(data);
  updateVisibility();
  statusEl.textContent = "התשובה עודכנה בחלון או במכשיר אחר. טענו אותה מחדש, נא לבדוק ולשלוח שוב.";
  submitBtn.disabled = false;
  submitBtn.textContent = "שלח";
  statusEl.scrollIntoView({ behavior: "smooth", block: "center" });
}

(async function init() {
  form.hidden = true;
  if (!code) { showBlocked("אופס, לא זיהינו אותך"); return; }
  try {
    const { data, error } = await db.rpc("get_my_rsvp", { p_code: code });
    if (error) throw error;
    if (!data) { if (code === storedCode) forgetCode(); showBlocked("לא מצאנו את ההזמנה שלכם"); return; }
    rememberCode(code);
    guest = data;
    loadedVersion = data.responded_at;
    people.push({ ...newPerson(), name: (guest.name + " " + guest.surname).trim() });
    if (guest.responded_at) prefill(guest);
    form.hidden = false;
    updateVisibility();
  } catch (err) {
    console.error("Loading invite failed:", err);
    showBlocked("משהו השתבש בטעינה");
  }
})();
