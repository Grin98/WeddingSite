#!/usr/bin/env python3
"""Generate a local HTML page for sending invitations through WhatsApp Web by hand.

Reads the guests (read-only) from the linked Supabase project through the CLI, and writes
resources/sender.html. Each guest row has a button that opens WhatsApp Web in ONE reused
popup window with the message pre-filled. A person still presses send in WhatsApp.

The output contains phone numbers and invite codes: keep it local (resources/ is gitignored).

Usage:  python3 -I scripts/gen_sender.py [--base-url URL] [--out PATH] [--all]
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_BASE_URL = "https://grin98.github.io/WeddingSite/rsvp.html"

QUERY = (
    "select id, name, surname, phone_number, invite_code, category, invited_by, is_attending "
    "from public.guests where created_by is null order by id"
)

DEFAULT_TEMPLATE = (
    "היי {name}! 💍\n"
    "אנחנו מתחתנים ונשמח מאוד לראות אותך.\n"
    "ההזמנה שלנו ואישור ההגעה כאן:\n"
    "{link}"
)


def fetch_guests():
    proc = subprocess.run(
        ["supabase", "db", "query", "--remote", "--read-only", "-o", "json", QUERY],
        cwd=ROOT, capture_output=True, text=True,
    )
    out = proc.stdout
    start = out.find("{")
    if proc.returncode != 0 or start == -1:
        sys.exit(f"supabase query failed:\n{proc.stdout}\n{proc.stderr}")
    data, _ = json.JSONDecoder().raw_decode(out[start:])
    return data["rows"]


def normalize_phone(raw):
    """Return digits in international form (no +), or None if it doesn't look valid."""
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):  # local Israeli number, 05x...
        digits = "972" + digits[1:]
    if not 11 <= len(digits) <= 15:
        return None
    return digits


def first_name(name):
    cleaned = re.sub(r"\(.*?\)", "", name or "").split()
    return cleaned[0] if cleaned else ""


HTML = """<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>שליחת הזמנות</title>
<style>
  :root { --bg:#fafaf7; --fg:#222; --muted:#777; --line:#ddd; --accent:#1f8f4e; --warn:#b45309; --row:#fff; --done:#eef7f0; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#16181a; --fg:#e6e6e6; --muted:#999; --line:#333; --accent:#3ecf7a; --warn:#f59e0b; --row:#1e2124; --done:#1b2a20; }
  }
  body { margin:0; padding:16px; background:var(--bg); color:var(--fg); font:16px/1.4 system-ui, sans-serif; }
  h1 { font-size:20px; margin:0 0 12px; }
  .bar { display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; margin-bottom:12px; }
  textarea { width:100%; min-height:110px; box-sizing:border-box; font:inherit; padding:8px; border:1px solid var(--line); border-radius:6px; background:var(--row); color:var(--fg); }
  .hint { color:var(--muted); font-size:13px; margin:4px 0 12px; }
  .banner { display:none; background:var(--warn); color:#fff; padding:8px 12px; border-radius:6px; margin-bottom:12px; }
  table { width:100%; border-collapse:collapse; }
  th, td { text-align:right; padding:8px; border-bottom:1px solid var(--line); vertical-align:middle; }
  tr.done td { background:var(--done); }
  tr.last td { outline:2px solid var(--accent); outline-offset:-2px; }
  button { font:inherit; padding:6px 12px; border-radius:6px; border:1px solid var(--line); background:var(--row); color:var(--fg); cursor:pointer; }
  button.open { background:var(--accent); color:#fff; border-color:var(--accent); }
  .num { direction:ltr; unicode-bidi:embed; color:var(--muted); font-size:13px; }
  details { margin-top:20px; }
  .preview { white-space:pre-wrap; color:var(--muted); font-size:13px; }
  @media (max-width:640px) { .hide-sm { display:none; } }
</style>
</head>
<body>
<h1>שליחת הזמנות בוואטסאפ</h1>

<label for="tpl">נוסח ההודעה (<code>{name}</code> = שם פרטי, <code>{link}</code> = קישור ההזמנה):</label>
<textarea id="tpl"></textarea>
<div class="hint">הכפתור פותח חלון וואטסאפ אחד (משתמש בו שוב בכל לחיצה) עם ההודעה מוכנה. את השליחה עצמה עושים ידנית. סמנו "נשלח" כדי לזכור, הסימון נשמר בדפדפן.</div>

<div class="bar">
  <label>פלטפורמה
    <select id="platform"><option value="pc">מחשב (חלון וואטסאפ Web)</option><option value="phone">טלפון (אפליקציית וואטסאפ)</option></select>
  </label>
  <label>הוזמן על ידי
    <select id="invitedBy"></select>
  </label>
</div>
<div class="bar">
  <span>נשלחו: <b id="sentCount">0</b> / <span id="total">0</span></span>
  <span>בסבב הנוכחי: <b id="batchCount">0</b></span>
  <label>גודל סבב <input id="batchSize" type="number" min="1" value="20" style="width:4em"></label>
  <button id="resetBatch">סבב חדש</button>
  <label><input type="checkbox" id="hideDone"> הסתר שנשלחו</label>
</div>
<div class="banner" id="banner">הגעתם לסוף הסבב. מומלץ לעצור לכמה דקות (או שעות) לפני שממשיכים. לחצו "סבב חדש" כשתרצו להמשיך.</div>

<table>
  <thead><tr><th>נשלח</th><th>שם</th><th class="hide-sm">קטגוריה</th><th>טלפון</th><th></th></tr></thead>
  <tbody id="rows"></tbody>
</table>

<details id="badBox"><summary>מוזמנים בלי מספר תקין (<span id="badCount">0</span>)</summary><ul id="bad"></ul></details>

<script>
const BASE_URL = __BASE_URL__;
const DEFAULT_TEMPLATE = __TEMPLATE__;
const GUESTS = __GUESTS__;   // {id, name, firstName, phone, code, category, invitedBy}
const BAD = __BAD__;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

const platform = document.getElementById("platform");
const guessPhone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
platform.value = store.get("platform", guessPhone ? "phone" : "pc");
platform.addEventListener("change", () => { store.set("platform", platform.value); render(); });

const invitedBy = document.getElementById("invitedBy");
const ALL = "__all__";
const NONE = "__none__";
const values = [...new Set(GUESTS.map(g => g.invitedBy).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));
function addOpt(value, label) { const o = document.createElement("option"); o.value = value; o.textContent = label; invitedBy.appendChild(o); }
addOpt(ALL, "הכול (" + GUESTS.length + ")");
for (const v of values) addOpt(v, v + " (" + GUESTS.filter(g => g.invitedBy === v).length + ")");
if (GUESTS.some(g => !g.invitedBy)) addOpt(NONE, "ללא ערך (" + GUESTS.filter(g => !g.invitedBy).length + ")");
const savedInvitedBy = store.get("invitedBy", ALL);
invitedBy.value = [...invitedBy.options].some(o => o.value === savedInvitedBy) ? savedInvitedBy : ALL;
invitedBy.addEventListener("change", () => { store.set("invitedBy", invitedBy.value); render(); });

function visibleGuests() {
  const v = invitedBy.value;
  return GUESTS.filter(g => v === ALL || (v === NONE ? !g.invitedBy : g.invitedBy === v));
}

const tpl = document.getElementById("tpl");
tpl.value = store.get("tpl", DEFAULT_TEMPLATE);
tpl.addEventListener("input", () => { store.set("tpl", tpl.value); render(); });

let sent = store.get("sent", {});          // id -> true
let batch = store.get("batch", 0);
let lastId = null;
const batchSize = document.getElementById("batchSize");
batchSize.value = store.get("batchSize", 20);
batchSize.addEventListener("change", () => { store.set("batchSize", +batchSize.value || 20); updateStats(); });
document.getElementById("resetBatch").onclick = () => { batch = 0; store.set("batch", 0); updateStats(); };
document.getElementById("hideDone").onchange = render;

function message(g) {
  const link = BASE_URL + "?code=" + encodeURIComponent(g.code);
  let m = tpl.value.split("{link}").join(link);
  m = g.firstName ? m.split("{name}").join(g.firstName) : m.split(" {name}").join("").split("{name}").join("");
  return m;
}

// pc: WhatsApp Web (opened in a popup). phone: wa.me, which Android/iOS hand to the installed app
function waUrl(g) {
  const text = encodeURIComponent(message(g));
  return platform.value === "phone"
    ? "https://wa.me/" + g.phone + "?text=" + text
    : "https://web.whatsapp.com/send?phone=" + g.phone + "&text=" + text;
}

// one named window, reused on every click; placed on the left edge of the screen
function openWa(g) {
  if (platform.value === "phone") {
    lastId = g.id;
    batch += 1; store.set("batch", batch);
    render();
    window.location.href = waUrl(g);
    return;
  }
  const w = Math.min(560, Math.round(screen.availWidth * 0.4));
  const h = screen.availHeight - 60;
  const features = "popup=yes,width=" + w + ",height=" + h + ",left=0,top=30";
  const win = window.open(waUrl(g), "wa_sender", features);
  if (!win) { alert("הדפדפן חסם את החלון. אפשרו חלונות קופצים לדף הזה."); return; }
  win.focus();
  lastId = g.id;
  batch += 1; store.set("batch", batch);
  render();
}

function updateStats() {
  const vis = visibleGuests();
  document.getElementById("sentCount").textContent = vis.filter(g => sent[g.id]).length;
  document.getElementById("total").textContent = vis.length;
  document.getElementById("batchCount").textContent = batch;
  document.getElementById("banner").style.display = batch >= (+batchSize.value || 20) ? "block" : "none";
}

function render() {
  const hideDone = document.getElementById("hideDone").checked;
  const tbody = document.getElementById("rows");
  tbody.textContent = "";
  for (const g of visibleGuests()) {
    if (hideDone && sent[g.id]) continue;
    const tr = document.createElement("tr");
    if (sent[g.id]) tr.className = "done";
    if (g.id === lastId) tr.classList.add("last");

    const c1 = document.createElement("td");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!sent[g.id];
    cb.onchange = () => { if (cb.checked) sent[g.id] = true; else delete sent[g.id]; store.set("sent", sent); render(); };
    c1.appendChild(cb);

    const c2 = document.createElement("td"); c2.textContent = g.name;
    const c3 = document.createElement("td"); c3.className = "hide-sm"; c3.textContent = g.category || "";
    const c4 = document.createElement("td"); c4.className = "num"; c4.textContent = "+" + g.phone;
    const c5 = document.createElement("td");
    const btn = document.createElement("button"); btn.className = "open"; btn.textContent = "פתח בוואטסאפ";
    btn.title = message(g);
    btn.onclick = () => openWa(g);
    c5.appendChild(btn);

    tr.append(c1, c2, c3, c4, c5);
    tbody.appendChild(tr);
  }
  updateStats();
}

document.getElementById("badCount").textContent = BAD.length;
const badUl = document.getElementById("bad");
for (const b of BAD) { const li = document.createElement("li"); li.textContent = "#" + b.id + " " + b.name + " — " + (b.raw || "אין מספר"); badUl.appendChild(li); }
if (!BAD.length) document.getElementById("badBox").style.display = "none";

render();
</script>
</body>
</html>
"""


def js(value):
    # safe to embed inside <script>: no raw "</"
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default=DEFAULT_BASE_URL)
    ap.add_argument("--out", default=str(ROOT / "resources" / "sender.html"))
    ap.add_argument("--all", action="store_true",
                    help="include guests who already answered (default: only those with no answer yet)")
    args = ap.parse_args()

    rows = fetch_guests()
    good, bad = [], []
    for r in rows:
        if not args.all and r.get("is_attending") is not None:
            continue
        full = " ".join(p for p in (r.get("name"), r.get("surname")) if p and p.strip())
        phone = normalize_phone(r.get("phone_number"))
        if not phone:
            bad.append({"id": r["id"], "name": full, "raw": r.get("phone_number")})
            continue
        good.append({
            "id": r["id"], "name": full, "firstName": first_name(r.get("name")),
            "phone": phone, "code": r["invite_code"], "category": r.get("category"),
            "invitedBy": (r.get("invited_by") or "").strip() or None,
        })

    page = (HTML.replace("__BASE_URL__", js(args.base_url))
                .replace("__TEMPLATE__", js(DEFAULT_TEMPLATE))
                .replace("__GUESTS__", js(good))
                .replace("__BAD__", js(bad)))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print(f"wrote {out}: {len(good)} guests, {len(bad)} without a valid number")


if __name__ == "__main__":
    main()
