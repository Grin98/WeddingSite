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

// ---------- המגיעים: מצב (state). מספר האורחים = אורך הרשימה ----------
const DIETARY = [
  ["none", "לא"],
  ["vegetarian", "צמחוני"],
  ["vegan", "טבעוני"],
  ["allergy", "רגישות / אלרגיה"],
  ["other", "אחר"],
];
const SHUTTLE = [
  ["no", "לא"],
  ["haifa", "מחיפה"],
  ["tel_aviv_herzliya", "מתל אביב / הרצליה"],
];
const MAX_PEOPLE = 50;   // המגבלה של השרת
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

const guestsText = (n) => (n === 1 ? "אורח אחד" : n + " אורחים");
const isBlank = (p) => !p.name.trim() && !p.child && p.dietary === "none" && p.shuttle === "no";
let removed = null;   // { person, index } של ההסרה האחרונה, כדי שאפשר יהיה לבטל

// בונה את הכרטיסים מחדש מתוך people. הראשון הוא המוזמן: השם ידוע ואי אפשר להסיר אותו
function renderPeople() {
  peopleList.innerHTML = "";
  people.forEach((p, i) => {
    const me = i === 0;
    const card = document.createElement("div");
    card.className = "person";
    card.dataset.index = i;
    card.person = p;
    card.innerHTML =
      '<div class="person-head">' +
        '<div class="person-name"><span class="badge">' + (i + 1) + "</span>" +
        '<input type="text" class="p-name" maxlength="40" autocomplete="off" enterkeyhint="next" placeholder="שם פרטי ושם משפחה" ' +
        'aria-label="שם מלא של אורח ' + (i + 1) + '"></div>' +
        (me ? "" : '<button type="button" class="p-remove"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>') +
      "</div>" +
      '<p class="p-error" id="nameError' + i + '" data-for="name"></p>' +
      '<div class="person-fields">' +
        '<label class="p-field"><span>מנה מיוחדת</span><select class="p-dietary">' + optionsHtml(DIETARY) + "</select></label>" +
        '<label class="p-field"><span>הסעה</span><select class="p-shuttle">' + optionsHtml(SHUTTLE) + "</select></label>" +
      "</div>" +
      '<label class="p-details" hidden><span class="p-details-label"></span><input type="text" class="p-details-input" maxlength="200" autocomplete="off" aria-describedby="detailsError' + i + '"></label>' +
      '<p class="p-error" id="detailsError' + i + '" data-for="details"></p>' +
      (me ? '<button type="button" class="text-button shuttle-all" hidden></button>' : "") +
      (!me || p.child ? '<label class="opt"><input type="checkbox" class="p-child"><span>ילד/ה בגילאי 3–8</span></label>' : "");

    // ממלאים ערכים קיימים (לא דרך HTML, כדי שטקסט שהוקלד לא יפורש כקוד)
    const nameInput = card.querySelector(".p-name");
    nameInput.value = p.name;
    nameInput.readOnly = me;
    nameInput.setAttribute("aria-describedby", "nameError" + i);
    card.querySelector(".p-dietary").value = p.dietary;
    card.querySelector(".p-shuttle").value = p.shuttle;
    card.querySelector(".p-details-input").value = p.details;
    const child = card.querySelector(".p-child");
    if (child) child.checked = p.child;
    syncCard(card, p, i);
    peopleList.appendChild(card);
  });
  if (removed) peopleList.insertBefore(undoBar(), peopleList.children[removed.index] || null);
  syncPeople();
}

// החלקים בכרטיס שתלויים במה שנכתב/נבחר בו
function syncCard(card, p, i) {
  card.querySelector(".p-details").hidden = !needsDetails(p);
  card.querySelector(".p-details-label").textContent =
    p.dietary === "allergy" ? "למה הרגישות או האלרגיה?" : "איזו מנה תרצו?";
  const remove = card.querySelector(".p-remove");
  if (remove) remove.setAttribute("aria-label", "הסרת " + (cleanName(p.name) || "אורח " + (i + 1)));
}

// מה שתלוי בכל הרשימה: המספר, "הסעה לכולם" וכפתור השליחה
function syncPeople() {
  document.getElementById("peopleCount").textContent = guestsText(people.length);
  document.getElementById("addPerson").hidden = people.length >= MAX_PEOPLE;
  const all = peopleList.querySelector(".shuttle-all");
  if (all) {
    const ride = people[0].shuttle;
    all.hidden = ride === "no" || people.every((p) => p.shuttle === ride);
    all.textContent = ride === "haifa" ? "הסעה מחיפה לכולם" : "הסעה מתל אביב / הרצליה לכולם";
  }
  updateSubmitLabel();
}

function updateSubmitLabel() {
  submitBtn.textContent = radio("attending") === "yes"
    ? "אישור הגעה ל" + (people.length === 1 ? "" : "-") + guestsText(people.length)
    : "שליחת תשובה";
}

const cardAt = (i) => peopleList.querySelector('.person[data-index="' + i + '"]');

function addPerson() {
  if (people.length >= MAX_PEOPLE) return;
  removed = null;
  people.push(newPerson());
  rerender();
  cardAt(people.length - 1).querySelector(".p-name").focus();
}

// הסרה בלי חלון אישור: במקום הכרטיס מופיעה שורה עם "ביטול". כרטיס ריק פשוט נעלם
function removePerson(i) {
  const person = people[i];
  removed = isBlank(person) ? null : { person, index: i };
  people.splice(i, 1);
  rerender();
  (peopleList.querySelector(".undo button") || document.getElementById("addPerson")).focus();
}

function undoBar() {
  const bar = document.createElement("div");
  bar.className = "undo";
  const text = document.createElement("span");
  text.id = "undoText";
  const name = cleanName(removed.person.name);
  text.textContent = name ? "הסרנו את " + name + " מהרשימה." : "הסרנו את האורח מהרשימה.";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "text-button";
  button.textContent = "ביטול";
  button.setAttribute("aria-describedby", "undoText");
  button.addEventListener("click", () => {
    const { person, index } = removed;
    removed = null;
    people.splice(index, 0, person);
    rerender();
    cardAt(index).querySelector(".p-remove").focus();
  });
  bar.append(text, button);
  return bar;
}

// אחרי ניסיון שליחה הכרטיסים מסומנים בשגיאות; בנייה מחדש לא אמורה להעלים אותן מכרטיסים אחרים
function rerender() {
  const marked = new Set(Array.from(peopleList.querySelectorAll(".person.has-error"), (c) => c.person));
  renderPeople();
  marked.forEach((p) => { if (people.includes(p)) checkCard(p); });
  if (!peopleList.querySelector(".has-error")) form.querySelector('[data-error="people"]').textContent = "";
}

// ---------- בדיקה של כרטיס אחד: ההסבר מופיע ליד השדה עצמו ----------
const NAME_ERRORS = {
  empty: "חסר כאן שם.",
  short: "נא לכתוב שם פרטי ושם משפחה.",
  words: "נא לכתוב שם פרטי ושם משפחה.",
  chars: "את השם יש לכתוב בעברית בלבד.",
};

function setError(card, kind, input, text) {
  const el = card.querySelector('.p-error[data-for="' + kind + '"]');
  el.textContent = text;
  input.classList.toggle("invalid", Boolean(text));
  input.setAttribute("aria-invalid", Boolean(text));
  card.classList.toggle("has-error", Boolean(card.querySelector(".invalid")));
  return el;
}

function checkCard(p) {
  const i = people.indexOf(p);
  const card = cardAt(i);
  let problem = i > 0 ? nameProblem(p.name) : null;
  if (problem === "short" && !p.name.trim()) problem = "empty";
  else if (problem === "short" && /[^\s\u05D0-\u05EA]/.test(p.name)) problem = "chars";
  const el = setError(card, "name", card.querySelector(".p-name"), problem ? NAME_ERRORS[problem] : "");
  if (problem === "empty") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "text-button p-remove-inline";
    button.textContent = "לא מגיעים? להסיר מהרשימה";
    el.append(" ", button);
  }
  setError(card, "details", card.querySelector(".p-details-input"),
    needsDetails(p) && !p.details.trim() ? "נא לפרט, כדי שנוכל לעדכן את הקייטרינג." : "");
  return !card.classList.contains("has-error");
}

// עדכון ה-state כשכותבים/בוחרים בתוך כרטיס
function onPersonEdit(event) {
  const card = event.target.closest(".person");
  if (!card) return;
  const i = Number(card.dataset.index);
  const p = people[i];
  const t = event.target;
  if (t.classList.contains("p-name")) p.name = t.value;
  else if (t.classList.contains("p-dietary")) p.dietary = t.value;
  else if (t.classList.contains("p-shuttle")) p.shuttle = t.value;
  else if (t.classList.contains("p-details-input")) p.details = t.value;
  else if (t.classList.contains("p-child")) p.child = t.checked;
  syncCard(card, p, i);
  // כשמתקנים שדה, השגיאה שלו נעלמת
  if (event.type === "input" && t.classList.contains("p-name")) setError(card, "name", t, "");
  if (t.classList.contains("p-details-input") || t.classList.contains("p-dietary")) {
    setError(card, "details", card.querySelector(".p-details-input"), "");
  }
  if (!peopleList.querySelector(".has-error")) form.querySelector('[data-error="people"]').textContent = "";
  syncPeople();
}
peopleList.addEventListener("input", onPersonEdit);
peopleList.addEventListener("change", onPersonEdit);

peopleList.addEventListener("click", (event) => {
  if (event.target.closest(".shuttle-all")) {
    people.forEach((p) => { p.shuttle = people[0].shuttle; });
    peopleList.querySelectorAll(".p-shuttle").forEach((s) => { s.value = people[0].shuttle; });
    syncPeople();
    cardAt(0).querySelector(".p-shuttle").focus();
  } else if (event.target.closest(".p-remove, .p-remove-inline")) {
    removePerson(Number(event.target.closest(".person").dataset.index));
  }
});

// Enter בשדה השם עובר לאורח הבא (או פותח אחד חדש) במקום לשלוח את הטופס
peopleList.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || !event.target.classList.contains("p-name")) return;
  event.preventDefault();
  const i = Number(event.target.closest(".person").dataset.index);
  if (i < people.length - 1) cardAt(i + 1).querySelector(".p-name").focus();
  else if (people[i].name.trim()) addPerson();
});
document.getElementById("addPerson").addEventListener("click", addPerson);

// ---------- הצגה והסתרה של שאלות לפי התשובות ----------
function updateVisibility() {
  const attending = radio("attending");        // "yes" / "no" / null
  show("formEnd", attending !== null);         // השליחה והתודה מופיעות אחרי השאלה הראשונה
  show("q-notes", attending !== null);         // מי שלא מגיע: רק הערות (אנחנו מזהים אותם מראש)
  show("q-people", attending === "yes");
  updateSubmitLabel();
}
form.querySelectorAll('input[name="attending"]').forEach((el) => el.addEventListener("change", () => {
  form.querySelector('[data-error="attending"]').textContent = "";
  updateVisibility();
}));
updateVisibility();

// ---------- בדיקת תקינות ----------
function validate() {
  const errors = {};
  const attending = radio("attending");
  const yes = attending === "yes";
  const data = { attending: yes, notes: field("notes").value.trim() || null };

  if (!attending) errors.attending = "נא לבחור אפשרות.";

  if (yes) {
    const bad = people.filter((p) => !checkCard(p));   // filter ולא some: מסמנים את כל הכרטיסים
    if (bad.length) errors.people = "חסרים כמה פרטים. סימנו אותם למעלה.";

    // האיבר הראשון הוא המוזמן עצמו; ל-id יש רק מי שכבר נשמר בעבר
    data.people = people.map((p, i) => ({
      id: i > 0 ? p.id : null,
      name: i > 0 ? cleanName(p.name) : null,
      is_child: p.child,
      food_preference: p.dietary,
      food_preference_notes: needsDetails(p) ? p.details.trim() : null,
      shuttle: p.shuttle,
    }));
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
    if (target) target.focus({ preventScroll: true });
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
    updateSubmitLabel();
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
  }
  field("notes").value = g.notes || "";
  renderPeople();
}

// תשובה חדשה נשמרה בינתיים (לשונית/מכשיר אחר): טוענים אותה מחדש ומבקשים לבדוק לפני שליחה
async function reloadAfterStale() {
  const { data, error } = await db.rpc("get_my_rsvp", { p_code: code });
  if (error || !data) throw error || new Error("invite code not found");
  guest = data;
  loadedVersion = data.responded_at;
  form.querySelectorAll('input[name="attending"]').forEach((r) => { r.checked = false; });
  removed = null;
  prefill(data);
  updateVisibility();
  statusEl.textContent = "התשובה עודכנה בחלון או במכשיר אחר. טענו אותה מחדש, נא לבדוק ולשלוח שוב.";
  submitBtn.disabled = false;
  updateSubmitLabel();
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
    else renderPeople();
    form.hidden = false;
    updateVisibility();
  } catch (err) {
    console.error("Loading invite failed:", err);
    showBlocked("משהו השתבש בטעינה");
  }
})();
