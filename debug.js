// דף דיבוג DB: בודק את הפונקציות get_my_rsvp / submit_rsvp לפי קוד הזמנה
// הקוד נלקח מ-?c=... ב-URL או מהשדה בדף
const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
const $ = function (id) { return document.getElementById(id); };

$("code").value = new URLSearchParams(location.search).get("c") || "";

function show(msg, data) {
  $("dbTestMsg").textContent = msg;
  $("dbTestOut").textContent = data === undefined ? "" : JSON.stringify(data, null, 2);
}

async function load() {
  const { data, error } = await db.rpc("get_my_rsvp", { p_code: $("code").value.trim() });
  if (error) return show("שגיאה: " + error.message);
  if (!data.length) return show("קוד לא נמצא");
  const g = data[0];
  $("arrivals").value = g.number_of_arrivals ?? "";
  $("food").value = g.food_preference || "";
  $("ride").checked = !!g.is_need_a_ride;
  $("rideFrom").value = g.ride_from || "";
  show("נטען: " + g.name + " " + g.surname, g);
}

async function submit() {
  const arrivals = $("arrivals").value;
  const { data, error } = await db.rpc("submit_rsvp", {
    p_code: $("code").value.trim(),
    p_number_of_arrivals: arrivals === "" ? null : Number(arrivals),
    p_food_preference: $("food").value || null,
    p_is_need_a_ride: $("ride").checked,
    p_ride_from: $("rideFrom").value || null,
  });
  if (error) return show("שגיאה: " + error.message);
  show(data ? "נשמר" : "קוד לא נמצא");
  if (data) load();
}

$("loadBtn").addEventListener("click", load);
$("submitBtn").addEventListener("click", submit);
if ($("code").value) load();
