// דף דיבוג DB: כל הקוד שקשור ל-Supabase לבדיקות נמצא כאן

// כפתור שמוסיף שורה רנדומלית לטבלת test_rows
const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

async function loadTestRows() {
  const { data, error } = await db
    .from("test_rows").select("*").order("id", { ascending: false }).limit(5);
  if (error) {
    document.getElementById("dbTestMsg").textContent = "שגיאה: " + error.message;
    return;
  }
  const list = document.getElementById("dbTestList");
  list.innerHTML = "";
  data.forEach(function (row) {
    const li = document.createElement("li");
    li.textContent = row.id + " – " + row.value;
    list.appendChild(li);
  });
}

document.getElementById("dbTestBtn").addEventListener("click", async function () {
  const value = "random-" + Math.random().toString(36).slice(2, 8);
  const { error } = await db.from("test_rows").insert({ value: value });
  document.getElementById("dbTestMsg").textContent =
    error ? "שגיאה: " + error.message : "נוספה שורה: " + value;
  loadTestRows();
});

loadTestRows();
