// JS של דף אישור ההגעה: בונה כרטיס לכל מגיע, בודק את התשובות ושולח ל-Supabase

const form = document.getElementById("rsvpForm");
const statusEl = document.getElementById("formStatus");
const submitBtn = document.getElementById("submitBtn");
const peopleList = document.getElementById("peopleList");

const field = (name) => form.elements[name];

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
const people = [];   // מערך של { name, child, dietary, details, shuttle }
const newPerson = () => ({ name: "", child: false, dietary: "none", details: "", shuttle: "no" });
const needsDetails = (p) => p.dietary === "allergy" || p.dietary === "other";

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
    if (multi) card.querySelector(".p-name").value = p.name;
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
      Array.from(peopleList.children).forEach((card, i) => {
        const p = people[i];
        const nameInput = card.querySelector(".p-name");
        const detailsInput = card.querySelector(".p-details-input");
        if (nameInput) {
          const invalid = p.name.trim().length < 2;
          nameInput.classList.toggle("invalid", invalid);
          bad = bad || invalid;
        }
        const detailsInvalid = needsDetails(p) && !p.details.trim();
        detailsInput.classList.toggle("invalid", detailsInvalid);
        bad = bad || detailsInvalid;
      });
      if (bad) errors.people = "נא למלא את כל השדות המסומנים באדום.";

      data.guests_count = guests;
      data.guests = people.slice(0, guests).map((p) => ({
        name: multi ? p.name.trim() : null,
        child: multi ? p.child : false,
        dietary: p.dietary,
        dietary_details: needsDetails(p) ? p.details.trim() : null,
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
function showThanks(attending) {
  const card = document.getElementById("rsvpCard");
  const heading = attending ? "תודה רבה!" : "תודה שעדכנתם אותנו";
  const line1 = attending ? "קיבלנו את אישור ההגעה שלכם." : "נחסר אתכם בחתונה.";
  const line2 = attending ? "מחכים לראות אתכם ולחגוג יחד!" : "מאחלים לכם הרבה אושר ובריאות.";
  card.innerHTML =
    '<div class="thanks">' +
      '<svg class="icon divider-flower"><use href="#i-flower"/></svg>' +
      "<h2>" + heading + "</h2>" +
      "<p>" + line1 + "</p><p>" + line2 + "</p>" +
      '<p class="signoff-names">עופרי ורוני</p>' +
      '<a class="button ghost" href="index.html">חזרה לאתר</a>' +
    "</div>";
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
    const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
    const { error } = await db.from("rsvps").insert(data);
    if (error) throw error;
    showThanks(data.attending);
  } catch (err) {
    console.error("RSVP failed:", err);
    statusEl.textContent = "משהו השתבש בשליחה. נא לנסות שוב בעוד רגע.";
    submitBtn.disabled = false;
    submitBtn.textContent = "שלח";
  }
});
