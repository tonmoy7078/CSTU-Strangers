
/* CSTU STRANGERS - Anonymous Real-time Text Chat */

const SUPABASE_URL = "https://fuvegepbtcghjpnsiwqn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ZhoRmg1WqFyYt-jfmzTCOg_ALi_H4sG";

let db = null;
let channel = null;
let roomId = null;
let userId = null;
let matching = false;
let busy = false;
let matchToken = 0;

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function toast(msg) {
  const t = $("toast");
  if (!t) {
    alert(msg);
    return;
  }
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

function system(msg) {
  const d = document.createElement("div");
  d.className = "system-msg";
  d.textContent = msg;
  $("messages")?.append(d);
  if ($("messages")) {
    $("messages").scrollTop = $("messages").scrollHeight;
  }
}

const shown = new Set();

function bubble(text, mine = true, id = null) {
  if (id && shown.has(id)) return;
  if (id) shown.add(id);

  const d = document.createElement("div");
  d.className = "bubble" + (mine ? " mine" : "");
  d.append(document.createTextNode(text));

  const tm = document.createElement("time");
  tm.textContent = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });

  d.append(tm);
  $("messages")?.append(d);

  if ($("messages")) {
    $("messages").scrollTop = $("messages").scrollHeight;
  }
}

function status(name, state) {
  if ($("partnerName")) $("partnerName").textContent = name;
  if ($("chatStatus")) $("chatStatus").textContent = state;
}

function openChat() {
  $("home")?.classList.add("hidden");
  $("features")?.classList.add("hidden");
  $("chatPanel")?.classList.remove("hidden");

  if ($("messages")) $("messages").innerHTML = "";
  shown.clear();
}

function home() {
  $("chatPanel")?.classList.add("hidden");
  $("home")?.classList.remove("hidden");
  $("features")?.classList.remove("hidden");
}

/* ANONYMOUS LOGIN */

async function init() {
  if (!window.supabase) {
    toast("Supabase library did not load.");
    return;
  }

  db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );

  const { data, error } = await db.auth.getSession();
  if (error) throw error;

  if (data.session?.user) {
    userId = data.session.user.id;
  } else {
    const login = await db.auth.signInAnonymously();

    if (login.error) throw login.error;
    userId = login.data.user.id;
  }

  const presence = db.channel("cstu-online", {
    config: { presence: { key: userId } }
  });

  presence.on("presence", { event: "sync" }, () => {
    const n = $("onlineCount");
    if (n) {
      n.textContent =
        Object.keys(presence.presenceState()).length + " online";
    }
  });

  presence.subscribe(s => {
    if (s === "SUBSCRIBED") {
      presence.track({
        online_at: new Date().toISOString()
      });
    }
  });
}

/* FIND STRANGER */

async function start() {
  if (matching || busy) return;

  if (!db || !userId) {
    toast("Connecting to server...");
    return;
  }

  matching = true;
  const token = ++matchToken;

  openChat();
  status("Finding a stranger...", "Connecting");

  if ($("startBtn")) $("startBtn").disabled = true;

  system("Searching for someone to chat with...");

  try {
    const { data, error } =
      await db.rpc("find_or_create_stranger_room");

    if (error) throw error;
    if (token !== matchToken) return;

    if (data?.status === "matched" && data.room_id) {
      await connect(data.room_id, token);
      return;
    }

    system("Waiting for someone to join...");

    while (matching && token === matchToken) {
      await sleep(2000);

      const check = await db.rpc("check_stranger_match");

      if (check.error) {
        console.error(check.error);
        continue;
      }

      if (
        check.data?.status === "matched" &&
        check.data.room_id
      ) {
        await connect(check.data.room_id, token);
        return;
      }
    }

  } catch (e) {
    console.error(e);
    system("Connection error: " + e.message);
    toast("Could not connect. Please try again.");

    matching = false;
    if ($("startBtn")) $("startBtn").disabled = false;
  }
}

/* CONNECT TO ROOM */

async function connect(id, token) {
  if (token !== matchToken) return;

  roomId = id;
  matching = false;

  status("Stranger", "Connected · Anonymous");

  if ($("startBtn")) $("startBtn").disabled = false;

  system("You are now connected with a stranger!");

  channel = db.channel("room-" + id)
    .on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "messages",
      filter: "room_id=eq." + id
    }, payload => {
      const m = payload.new;

      if (m.sender_id !== userId) {
        bubble(m.body, false, m.id);
      }
    })
    .subscribe();

  const history = await db
    .from("messages")
    .select("id,sender_id,body,created_at")
    .eq("room_id", id)
    .order("created_at", { ascending: true });

  if (history.error) {
    console.error(history.error);
    return;
  }

  if (token !== matchToken) return;

  (history.data || []).forEach(m => {
    bubble(m.body, m.sender_id === userId, m.id);
  });
}

/* SEND MESSAGE */

async function send() {
  const input = $("messageInput");
  const body = input?.value.trim();

  if (!body) return;

  if (!roomId) {
    toast("You are not connected to a stranger.");
    return;
  }

  if (busy) return;

  busy = true;
  if (input) input.value = "";

  try {
    const result = await db
      .from("messages")
      .insert({
        room_id: roomId,
        sender_id: userId,
        body: body,
        kind: "text"
      })
      .select("id")
      .single();

    if (result.error) throw result.error;

    bubble(body, true, result.data.id);

  } catch (e) {
    console.error(e);
    toast("Message could not be sent.");
    if (input) input.value = body;

  } finally {
    busy = false;
  }
}

/* LEAVE CHAT */

async function leave() {
  const old = roomId;

  roomId = null;
  matching = false;
  matchToken++;

  if (channel) {
    await db.removeChannel(channel);
    channel = null;
  }

  const { error } = await db.rpc(
    "leave_stranger_room",
    { p_room_id: old || null }
  );

  if (error) console.error(error);
}

/* NEXT STRANGER */

async function next() {
  if (!db) return;

  await leave();

  if ($("messages")) $("messages").innerHTML = "";
  shown.clear();

  await start();
}

/* END CHAT */

async function end() {
  if (db) await leave();

  if ($("messages")) $("messages").innerHTML = "";
  shown.clear();

  status("Not connected", "Chat ended");
  home();

  if ($("startBtn")) $("startBtn").disabled = false;

  toast("Chat ended.");
}

/* REPORT */

async function report() {
  if (!roomId) {
    toast("You are not in a chat.");
    return;
  }

  const reason = prompt("Why are you reporting this chat?");

  if (!reason?.trim()) return;

  const { error } = await db
    .from("chat_reports")
    .insert({
      room_id: roomId,
      reporter_id: userId,
      reason: reason.trim()
    });

  if (error) {
    console.error(error);
    toast("Report could not be submitted.");
  } else {
    toast("Report submitted. Thank you.");
  }
}

/* BUTTON EVENTS */

$("startBtn")?.addEventListener("click", start);
$("nextBtn")?.addEventListener("click", next);
$("endBtn")?.addEventListener("click", end);
$("sendBtn")?.addEventListener("click", send);

$("messageInput")?.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    send();
  }
});

$("emojiBtn")?.addEventListener("click", () => {
  const i = $("messageInput");

  if (i) {
    i.value += " 😊";
    i.focus();
  }
});

$("reportBtn")?.addEventListener("click", report);

$("themeBtn")?.addEventListener("click", () => {
  document.body.classList.toggle("light");
});

$("howBtn")?.addEventListener("click", () => {
  $("features")?.scrollIntoView({
    behavior: "smooth"
  });
});

/* START */

init().catch(e => {
  console.error(e);
  toast("Login failed: " + e.message);
});
