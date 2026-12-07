/* BorrowLoop shared data layer (Firebase Realtime Database with textdb fallback) */

const DB_KEY = "borrowloop_db_v5";
const SESSION_KEY = "borrowloop_session"; // legacy key; persistent login now in localStorage
const PERSIST_SESSION_KEY = "borrowloop_remember";

/* Shared cloud database: any device / browser / user reads and writes the same store.
   FIREBASE_DB_URL: set this to your Realtime Database URL to switch to Firebase, e.g.
     "https://borrowloop-xxxxx-default-rtdb.asia-southeast1.firebasedatabase.app/db.json"
   Until set, the app uses the textdb.dev fallback so the site keeps working. */
const FIREBASE_DB_URL = "https://borrowloop-606b4-default-rtdb.asia-southeast1.firebasedatabase.app/db.json";

const CLOUD_URL = "https://textdb.dev/api/data/borrowloopdb2026";

const FACULTIES = [
  "Faculty of Quranic Studies",
  "Faculty of Syariah & Law",
  "Faculty of Leadership & Management",
  "Faculty of Economics & Muamalat",
  "Faculty of Science & Technology",
  "Faculty of Engineering & Built Environment",
  "Faculty of Medicine & Health Sciences",
  "Faculty of Dentistry",
  "Faculty of Major Languages",
  "Faculty of Al-Quran & Al-Sunnah Studies",
];

function defaultDB() {
  return {
    users: [],
    items: [],
    requests: [],
    chats: [],
    wishes: [],
    nextId: 1,
  };
}

/* ---------- cloud sync ----------
   Firebase Realtime Database REST API when FIREBASE_DB_URL is set;
   textdb.dev fallback otherwise (so the site works before Firebase is configured). */

function dbToLocal(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

async function cloudGet() {
  if (FIREBASE_DB_URL) {
    // Firebase REST read; auth parameter is appended automatically when a token exists
    const token = localStorage.getItem("borrowloop_fb_token") || "";
    const url = FIREBASE_DB_URL + "?t=" + Date.now() + (token ? "&auth=" + token : "");
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("firebase read failed: " + res.status);
    const db = await res.json();
    if (!db || typeof db !== "object") return null;
    // normalise: Firebase drops empty arrays into null
    for (const k of ["users", "items", "requests", "chats", "wishes"]) {
      if (!db[k]) db[k] = [];
    }
    if (!Array.isArray(db.users)) throw new Error("bad firebase db");
    return purgeDummyData(db);
  }
  const res = await fetch(CLOUD_URL + "?t=" + Date.now(), { cache: "no-store" });
  if (!res.ok) throw new Error("cloud read failed");
  const text = await res.text();
  const json = text.startsWith("value=") ? text.slice(6) : text;
  try {
    const db = JSON.parse(json);
    if (!db || !Array.isArray(db.users)) throw new Error("bad cloud db");
    return purgeDummyData(db);
  } catch (e) {
    return null;
  }
}

async function cloudPut(db) {
  if (FIREBASE_DB_URL) {
    const token = localStorage.getItem("borrowloop_fb_token") || "";
    const url = FIREBASE_DB_URL + (token ? "?auth=" + token : "");
    const res = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(db),
    });
    if (!res.ok) throw new Error("firebase write failed: " + res.status);
    return;
  }
  const res = await fetch(CLOUD_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "value=" + encodeURIComponent(JSON.stringify(db)),
  });
  if (!res.ok) throw new Error("cloud write failed");
}

/* Merge two DB copies: primary (this writer's fresh data) always wins per record;
   secondary (cloud/other copy) fills in records the primary doesn't have.
   Records are matched by id (or thread key for chats). */
function mergeDBs(primary, secondary) {
  const merged = defaultDB();
  for (const key of ["users", "items", "requests"]) {
    const map = new Map();
    for (const rec of [...(secondary[key] || []), ...(primary[key] || [])]) {
      if (rec == null || rec.id == null) continue;
      map.set(rec.id, rec); // primary (added last) overwrites
    }
    merged[key] = [...map.values()];
  }
  // chats are keyed by thread key, not numeric id — merge by key, keeping the
  // copy with the most recent message so a stale copy (either side) never
  // hides newer messages (real-time chat relies on this)
  const chatMap = new Map();
  for (const t of [...(secondary.chats || []), ...(primary.chats || [])]) {
    if (!t || !t.key) continue;
    const prev = chatMap.get(t.key);
    if (!prev) { chatMap.set(t.key, t); continue; }
    const pick = (a, b) => {
      const aN = (a.messages || []).length, bN = (b.messages || []).length;
      if (aN !== bN) return aN > bN ? a : b; // more messages = newer conversation state
      const aTs = aN ? a.messages[aN - 1].ts : 0;
      const bTs = bN ? b.messages[bN - 1].ts : 0;
      return aTs >= bTs ? a : b;
    };
    chatMap.set(t.key, pick(prev, t));
  }
  merged.chats = [...chatMap.values()];
  // wishes may use id; merge by id
  const wishMap = new Map();
  for (const w of [...(secondary.wishes || []), ...(primary.wishes || [])]) {
    if (w && w.id != null) wishMap.set(w.id, w);
  }
  merged.wishes = [...wishMap.values()];
  merged.nextId = Math.max(primary.nextId || 1, secondary.nextId || 1);
  return merged;
}

/* Load DB: cloud-first (so everyone sees everyone's data), local as fallback.
   Mirrors the old synchronous loadDB when offline. */
async function loadDB() {
  let local = null;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      local = JSON.parse(raw);
      if (!local || !Array.isArray(local.users)) local = null;
      else purgeDummyData(local); // strip seed/demo leftovers from the offline cache
    }
  } catch (e) {
    local = null;
  }

  try {
    const cloud = await cloudGet();
    if (cloud) {
      // cloud is the source of truth; local is an offline cache — cloud wins on load
      const db = local ? mergeDBs(cloud, local) : cloud;
      dbToLocal(db);
      return db;
    }
    // cloud intentionally empty (data cleaned for fresh start): discard any stale
    // local copy so old data never resurrects, and return an empty db.
    // Auto-seeding is disabled so real user-entered data is never mixed with demo data.
    const db = defaultDB();
    dbToLocal(db);
    return db;
  } catch (e) {
    // offline / blocked: fall back to local, empty db if none
    const db = local || defaultDB();
    dbToLocal(db);
    return db;
  }
}

/* Save DB: write-through to cloud + local. Old sync callers still work offline
   because the local write is synchronous. */
async function saveDB(db) {
  dbToLocal(db);
  try {
    // re-read cloud and merge to avoid clobbering concurrent writes from other users
    let cloud = null;
    try { cloud = await cloudGet(); } catch (e) { cloud = null; }
    if (cloud) {
      const merged = mergeDBs(db, cloud); // db (primary) wins on conflicts
      await cloudPut(merged);
    } else {
      await cloudPut(db);
    }
  } catch (e) {
    // offline: local copy already saved; will merge on next successful load
  }
}

/* Password must be 8+ chars with 1 uppercase, 1 lowercase, 1 number, 1 special */
function passwordError(pw) {
  if (!pw || pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Z]/.test(pw)) return "Password needs at least 1 uppercase letter.";
  if (!/[a-z]/.test(pw)) return "Password needs at least 1 lowercase letter.";
  if (!/[0-9]/.test(pw)) return "Password needs at least 1 number.";
  if (!/[^A-Za-z0-9]/.test(pw)) return "Password needs at least 1 special character.";
  return null;
}

/* USIM student email: matrixnumber@raudah.usim.edu.my */
function universityEmailError(email) {
  if (!/^[a-zA-Z0-9._-]+@raudah\.usim\.edu\.my$/i.test(email)) {
    return "Please use your USIM matrix email in the format matrixnumber@raudah.usim.edu.my (e.g. 2314567@raudah.usim.edu.my).";
  }
  return null;
}

function getWish(db, id) {
  return (db.wishes || []).find((w) => w.id === id) || null;
}

/* ---------- dummy/test data purge ----------
   Permanently removes the old seed/demo records (seed users 1..6 with
   23140xx emails, seed items 7..21, and any leftover test entries) from
   any DB copy — cloud or local — so they never reappear on reload. */
const DUMMY_USER_IDS = new Set([1, 2, 3, 4, 5, 6]);
const DUMMY_ITEM_IDS = new Set([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
const DUMMY_TEST_ITEM_NAMES = ["kertas", "phone", "camera digital", "headphone fpbu"];
const SEED_EMAIL_RE = /^23140\d\d@raudah\.usim\.edu\.my$/i;

function isDummyUser(u) {
  if (!u) return false;
  return DUMMY_USER_IDS.has(u.id) || SEED_EMAIL_RE.test(u.email || "") || u.password === "Password1!";
}

function isDummyItem(i) {
  if (!i) return false;
  const name = (i.name || "").trim().toLowerCase();
  return DUMMY_ITEM_IDS.has(i.id) ||
    (i.lenderId != null && DUMMY_USER_IDS.has(i.lenderId)) ||
    DUMMY_TEST_ITEM_NAMES.includes(name);
}

function purgeDummyData(db) {
  if (!db || typeof db !== "object") return db;
  const dummyUserIds = new Set((db.users || []).filter(isDummyUser).map((u) => u.id));
  const dummyItemIds = new Set((db.items || []).filter(isDummyItem).map((i) => i.id));
  if (!dummyUserIds.size && !dummyItemIds.size) return db;
  db.users = (db.users || []).filter((u) => !dummyUserIds.has(u.id));
  db.items = (db.items || []).filter((i) => !dummyItemIds.has(i.id));
  db.requests = (db.requests || []).filter(
    (r) => r && !dummyUserIds.has(r.borrowerId) && !dummyUserIds.has(r.lenderId) && !dummyItemIds.has(r.itemId)
  );
  db.chats = (db.chats || []).filter((t) => {
    if (!t || !t.key) return false;
    const parts = t.key.split("_");
    const a = parseInt(parts[1]), b = parseInt(parts[2]);
    if (dummyUserIds.has(a) || dummyUserIds.has(b)) return false;
    return !(t.messages || []).some((m) => dummyUserIds.has(m.fromId));
  });
  db.wishes = (db.wishes || []).filter((w) => w && !dummyUserIds.has(w.requesterId));
  for (const u of db.users) {
    if (u.favourites) u.favourites = u.favourites.filter((f) => !dummyItemIds.has(f));
  }
  db.nextId = Math.max(1, db.nextId || 1);
  return db;
}

/* ---------- helpers ---------- */

function getUser(db, id) {
  return db.users.find((u) => u.id === id) || null;
}

function getItem(db, id) {
  return db.items.find((i) => i.id === id) || null;
}

/* Login now persists across browser restarts (localStorage, not sessionStorage). */
function setSession(userId) {
  localStorage.setItem(PERSIST_SESSION_KEY, JSON.stringify(userId));
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(userId)); // backward compat
}

function clearSession() {
  localStorage.removeItem(PERSIST_SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

async function currentUser() {
  const db = await loadDB();
  let uid = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
  if (uid == null) {
    uid = JSON.parse(localStorage.getItem(PERSIST_SESSION_KEY) || "null");
    if (uid != null) sessionStorage.setItem(SESSION_KEY, JSON.stringify(uid)); // re-hydrate tab
  }
  if (uid == null) return null;
  return getUser(db, uid);
}

/* Browseable without login? Allow guests to view, block on actions. */
function requireLoginForAction() {
  const uid = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null") ||
    JSON.parse(localStorage.getItem(PERSIST_SESSION_KEY) || "null");
  if (!uid) {
    if (confirm("Please sign in first to continue with this action. Go to the sign-in page?")) {
      sessionStorage.setItem("borrowloop_after_login", location.pathname.split("/").pop() + location.search);
      window.location.href = "index.html";
    }
    return false;
  }
  return true;
}

async function requireLogin() {
  const user = await currentUser();
  if (!user) {
    window.location.href = "index.html";
    return false;
  }
  return true;
}

function initials(name) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function avatarHTML(user, size) {
  const s = size || 36;
  if (user.profilePic) {
    return `<span class="avatar" style="width:${s}px;height:${s}px;background:${user.profileColor};font-size:${Math.round(s / 2.6)}px"><img src="${user.profilePic}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%"></span>`;
  }
  return `<span class="avatar" style="width:${s}px;height:${s}px;background:${user.profileColor};font-size:${Math.round(s / 2.6)}px">${initials(user.fullName)}</span>`;
}

function itemPicHTML(item, cls) {
  const icon = { Electronics: "🔌", Stationery: "✏️", Academic: "📚", Sports: "🏸", Attire: "🥼", Daily: "☂️", Instruments: "🎹", Other: "📦" }[item.category] || "📦";
  if (item.picture) {
    return `<div class="${cls}"><img src="${item.picture}" alt="${item.name}" style="width:100%;height:100%;object-fit:cover;display:block"></div>`;
  }
  return `<div class="${cls}">${icon}</div>`;
}

function toggleFavourite(db, userId, itemId) {
  const user = getUser(db, userId);
  if (!user) return false;
  user.favourites = user.favourites || [];
  const idx = user.favourites.indexOf(itemId);
  if (idx >= 0) user.favourites.splice(idx, 1);
  else user.favourites.push(itemId);
  return idx < 0;
}

function isFavourite(user, itemId) {
  return !!(user && user.favourites && user.favourites.includes(itemId));
}

/* Store chat threads so all conversations survive reloads and sync across users */
function chatThreadKey(meId, otherId, itemId) {
  return `chat_${Math.min(meId, otherId)}_${Math.max(meId, otherId)}_${itemId}`;
}

function getThread(db, key) {
  db.chats = db.chats || [];
  return db.chats.find((t) => t.key === key) || null;
}

function getOrCreateThread(db, key) {
  let t = getThread(db, key);
  if (!t) {
    t = { key, messages: [] };
    db.chats.push(t);
  }
  return t;
}

/* ---------- real-time chat helpers ----------
   Messages now carry the real senderId, so borrower and lender both see
   who actually wrote each line. Unread tracking: each user keeps a
   lastRead timestamp per thread; anything newer from the OTHER side
   counts as unread and drives the navbar badge. */

async function sendChatMessage(tKey, senderId, text, attachment) {
  const db = await loadDB();
  const thread = getOrCreateThread(db, tKey);
  const msg = { fromId: senderId, text, ts: Date.now() };
  if (attachment) msg.attachment = attachment; // { type: "image"|"file", name, dataUrl }
  thread.messages.push(msg);
  await saveDB(db);
}

/* lastRead store: { [threadKey]: timestamp } — in localStorage per user */
function readLastRead() {
  try { return JSON.parse(localStorage.getItem("borrowloop_lastread") || "{}"); }
  catch (e) { return {}; }
}
function writeLastRead(map) {
  localStorage.setItem("borrowloop_lastread", JSON.stringify(map));
}

function markThreadRead(tKey) {
  const map = readLastRead();
  map[tKey] = Date.now();
  writeLastRead(map);
}

/* Count messages from the other user that I haven't read yet */
function unreadCount(db, meId) {
  const lastRead = readLastRead();
  let total = 0;
  for (const t of db.chats || []) {
    const parts = t.key.split("_");
    const idA = parseInt(parts[1]);
    const idB = parseInt(parts[2]);
    const mine = idA === meId || idB === meId;
    if (!mine) continue;
    const last = lastRead[t.key] || 0;
    for (const m of t.messages || []) {
      if (m.fromId !== meId && m.ts > last) total++;
    }
  }
  return total;
}

/* Live sync: poll the cloud and call back when the db changes.
   Returns a stop function. Uses Firebase's shallow etag polling when
   available, else a simple content compare. */
function watchDB(onChange, intervalMs) {
  let stopped = false;
  let lastSig = null;
  const tick = async () => {
    if (stopped) return;
    try {
      const db = await cloudGet();
      if (db) {
        const sig = JSON.stringify(db.chats || []) + "|" + (db.nextId || 0);
        if (lastSig !== null && sig !== lastSig) onChange(db);
        lastSig = sig;
      }
    } catch (e) { /* offline: skip this tick */ }
  };
  tick();
  const timer = setInterval(tick, intervalMs || 4000);
  return () => { stopped = true; clearInterval(timer); };
}

function lenderScore(db, lenderId) {
  const completed = db.requests.filter((r) => r.lenderId === lenderId && r.status === "completed").length;
  const listed = db.items.filter((i) => i.lenderId === lenderId).length;
  return completed * 10 + listed * 2;
}

function fmtDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}

/* ---------- borrowing status helpers ---------- */

/* "due" = a pending/active borrow whose return date has passed.
   Overdue borrows show red; in-due borrows show green. */
function isRequestOverdue(r) {
  if (!r || (r.status !== "pending" && r.status !== "active" && r.status !== "returning")) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const ret = new Date(r.returnDate + "T23:59:59");
  return ret < today;
}

/* Is this borrow still ongoing (not completed/rejected)? */
function isBorrowCurrent(r) {
  return r && (r.status === "pending" || r.status === "active" || r.status === "returning");
}

/* Favourites: which users saved an item, and the total count.
   Stored as the item's `savedBy` array of user ids (migrated from
   each user's `favourites` list on read). */
function itemSavers(db, itemId) {
  const savers = new Set();
  for (const u of db.users || []) {
    if (u.favourites && u.favourites.includes(itemId)) savers.add(u.id);
  }
  for (const id of (getItem(db, itemId) || {}).savedBy || []) savers.add(id);
  return [...savers];
}

function saverCount(db, itemId) {
  return itemSavers(db, itemId).length;
}

/* How many pending (unanswered) borrow requests a lender has */
function pendingRequestCount(db, meId) {
  return (db.requests || []).filter(
    (r) => r.lenderId === meId && r.status === "pending"
  ).length;
}

/* Requests for a specific item (lender view) */
function requestsForItem(db, itemId) {
  return (db.requests || []).filter((r) => r.itemId === itemId && isBorrowCurrent(r));
}

/* ---------- borrow approval & return lifecycle ----------
   pending  → (lender approves) → active → (borrower submits proof) → returning
           → (lender confirms) → completed
   Penalty: a completed request whose returnDate was in the past at
   completion time counts as a LATE return strike for the borrower. */

function approveRequest(db, requestId) {
  const r = (db.requests || []).find((x) => x.id === requestId);
  if (!r || r.status !== "pending") return { error: "Request not found or already processed." };
  const item = getItem(db, r.itemId);
  if (!item) return { error: "Item no longer exists." };
  if (!item.available) return { error: "Item is currently not available." };
  r.status = "active";
  r.approvedAt = Date.now();
  // cancel other pending requests on the same item (they lost the race)
  for (const other of db.requests || []) {
    if (other.itemId === r.itemId && other.id !== r.id && other.status === "pending") {
      other.status = "rejected";
    }
  }
  // item becomes borrowed/unavailable on the dashboard
  item.available = false;
  item.borrowedBy = r.borrowerId;
  return { ok: true };
}

function rejectRequest(db, requestId) {
  const r = (db.requests || []).find((x) => x.id === requestId);
  if (!r || r.status !== "pending") return { error: "Request not found or already processed." };
  r.status = "rejected";
  r.rejectedAt = Date.now();
  return { ok: true };
}

function submitReturnProof(db, requestId, photos, video, note) {
  const r = (db.requests || []).find((x) => x.id === requestId);
  if (!r || r.status !== "active") return { error: "Borrow not active." };
  if (!Array.isArray(photos) || photos.length < 1) return { error: "Please attach 1 photo." };
  if (!video) return { error: "Please attach 1 video as proof of return." };
  r.status = "returning";
  r.returnProof = { photos, video, note: note || "", submittedAt: Date.now() };
  return { ok: true };
}

function confirmReturn(db, requestId) {
  const r = (db.requests || []).find((x) => x.id === requestId);
  if (!r || r.status !== "returning") return { error: "No return awaiting confirmation." };
  const item = getItem(db, r.itemId);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const ret = new Date(r.returnDate + "T23:59:59");
  r.status = "completed";
  r.completedAt = Date.now();
  // late return → strike for the borrower
  r.lateReturn = ret < today;
  if (r.lateReturn) {
    const borrower = getUser(db, r.borrowerId);
    if (borrower) {
      borrower.lateReturns = (borrower.lateReturns || 0) + 1;
      // 3-strike penalty: blocked from requesting for 3 days
      if (borrower.lateReturns > 3) {
        borrower.blockedUntil = Date.now() + 3 * 86400000;
      }
    }
  }
  // item becomes available again on the dashboard
  if (item) {
    item.available = true;
    delete item.borrowedBy;
  }
  return { ok: true, late: r.lateReturn };
}

/* Delete an item the lender no longer wants to lend. Blocks deletion
   while someone is actively borrowing it (wait for the return first),
   and cleans up favourites pointing at the deleted item. */
function deleteItem(db, itemId, lenderId) {
  const item = getItem(db, itemId);
  if (!item) return { error: "Item not found." };
  if (item.lenderId !== lenderId) return { error: "You can only delete your own items." };
  const active = (db.requests || []).filter(
    (r) => r.itemId === itemId && (r.status === "active" || r.status === "returning")
  );
  if (active.length) {
    return { error: "Someone is currently borrowing this item. Wait until it is returned before deleting." };
  }
  db.items = db.items.filter((i) => i.id !== itemId);
  // remove pending requests and favourites pointing at this item
  db.requests = (db.requests || []).filter((r) => !(r.itemId === itemId && r.status === "pending"));
  for (const u of db.users || []) {
    if (u.favourites) u.favourites = u.favourites.filter((f) => f !== itemId);
  }
  return { ok: true };
}

/* Penalty check: is this user currently blocked from requesting? */
function requestBlockInfo(db, userId) {
  const u = getUser(db, userId);
  if (!u) return { blocked: false };
  if (u.blockedUntil && u.blockedUntil > Date.now()) {
    return {
      blocked: true,
      until: u.blockedUntil,
      strikes: u.lateReturns || 0,
    };
  }
  return { blocked: false, strikes: u.lateReturns || 0 };
}
