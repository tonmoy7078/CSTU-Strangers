
/* ==========================================
   CSTU STRANGERS
   Real-time Anonymous Stranger Chat
   ========================================== */

// SUPABASE CONFIGURATION
const SUPABASE_URL = "https://fuvegepbtcghjpnsiwqn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ZhoRmg1WqFyYt-jfmzTCOg_ALi_H4sG";

// INITIALIZATION
let db = null;
let channel = null;
let roomId = null;
let demo = false;
let matching = false;
let matchToken = 0;
let busy = false;

const userId = sessionStorage.getItem("cstu_user_id") || crypto.randomUUID();
sessionStorage.setItem("cstu_user_id", userId);

const $ = id => document.getElementById(id);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const toast = msg => {
    const t = $("toast");
    if (!t) {
        alert(msg);
        return;
    }
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 2600);
};

// CONNECT SUPABASE
if (
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_ANON_KEY.includes("PASTE_") &&
    window.supabase
) {
    db = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    );
}

function system(text) {
    const d = document.createElement("div");
    d.className = "system-msg";
    d.textContent = text;

    $("messages").append(d);
    $("messages").scrollTop = $("messages").scrollHeight;
}

const displayedMessages = new Set();

function bubble(text, mine = true, image = false, messageId = null) {
    if (messageId && displayedMessages.has(messageId)) return;
    if (messageId) displayedMessages.add(messageId);

    const d = document.createElement("div");
    d.className = "bubble" + (mine ? " mine" : "");

    if (image) {
        const img = document.createElement("img");
        img.src = text;
        img.alt = "Shared image";
        img.style.maxWidth = "220px";
        img.style.borderRadius = "12px";
        d.append(img);
    } else {
        d.append(document.createTextNode(text));
    }

    const tm = document.createElement("time");
    tm.textContent = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });

    d.append(tm);
    $("messages").append(d);
    $("messages").scrollTop = $("messages").scrollHeight;
}

function showChat() {
    $("home").classList.add("hidden");
    $("features").classList.add("hidden");
    $("chatPanel").classList.remove("hidden");
    $("messages").innerHTML = "";
    displayedMessages.clear();
}

function setStatus(name, status) {
    $("partnerName").textContent = name;
    $("chatStatus").textContent = status;
}

// ==========================================
// START MATCHING
// ==========================================

async function start() {
    if (matching || busy) return;

    if (!db) {
        toast("Supabase connection is not configured.");
        return;
    }

    matching = true;
    matchToken++;

    const currentToken = matchToken;

    showChat();

    setStatus("Finding a stranger...", "Connecting");

    $("startBtn").disabled = true;

    system("Searching for someone to chat with...");

    try {
        await joinRealRoom(currentToken);
    } catch (error) {
        console.error(error);
        system("Connection error: " + error.message);
        toast("Could not connect to Supabase.");
        matching = false;
        $("startBtn").disabled = false;
    }
}

// ==========================================
// FIND OR CREATE ROOM
// ==========================================

async function joinRealRoom(token) {
    const { data, error } = await db.rpc(
        "find_or_create_stranger_room",
        {
            p_user_id: userId
        }
    );

    if (error) throw error;

    if (token !== matchToken) return;

    if (data?.status === "matched" && data.room_id) {
        await connectRoom(data.room_id, token);
        return;
    }

    system("Waiting for another CSTU student...");

    await waitForMatch(token);
}

// ==========================================
// WAIT FOR MATCH
// ==========================================

async function waitForMatch(token) {
    while (token === matchToken && matching) {

        await sleep(2000);

        if (token !== matchToken) return;

        const { data, error } = await db.rpc(
            "check_stranger_match",
            {
                p_user_id: userId
            }
        );

        if (error) {
            console.error(error);
            await sleep(3000);
            continue;
        }

        if (
            data?.status === "matched" &&
            data.room_id
        ) {
            await connectRoom(data.room_id, token);
            return;
        }
    }
}

// ==========================================
// CONNECT TO ROOM
// ==========================================

async function connectRoom(id, token) {
    if (token !== matchToken) return;

    roomId = id;
    matching = false;

    setStatus("Stranger", "Connected · Anonymous");

    $("startBtn").disabled = false;

    system("You are now connected with a stranger!");

    // Subscribe to real-time messages
    channel = db
        .channel("room-" + id + "-" + userId)
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "messages",
                filter: "room_id=eq." + id
            },
            payload => {
                const m = payload.new;

                if (m.sender_id !== userId) {
                    bubble(
                        m.body,
                        false,
                        m.kind === "image",
                        m.id
                    );
                }
            }
        )
        .subscribe(status => {
            console.log("Realtime status:", status);
        });

    // Load previous messages
    const { data, error } = await db
        .from("messages")
        .select("*")
        .eq("room_id", id)
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Message history:", error);
        return;
    }

    if (token !== matchToken) return;

    (data || []).forEach(m => {
        if (m.sender_id !== userId) {
            bubble(
                m.body,
                false,
                m.kind === "image",
                m.id
            );
        }
    });
}

// ==========================================
// SEND MESSAGE
// ==========================================

async function send(body, kind = "text") {
    if (!body || !body.trim()) return;

    if (!db || !roomId) {
        toast("You are not connected to a stranger.");
        return;
    }

    if (busy) return;
    busy = true;

    try {
        const { data, error } = await db
            .from("messages")
            .insert({
                room_id: roomId,
                sender_id: userId,
                body: body,
                kind: kind
            })
            .select()
            .single();

        if (error) throw error;

        bubble(
            body,
            true,
            kind === "image",
            data?.id
        );

    } catch (error) {
        console.error(error);
        toast("Message could not be sent.");
    } finally {
        busy = false;
    }
}

// ==========================================
// NEXT STRANGER
// ==========================================

async function nextStranger() {
    if (!db || busy) return;

    const oldRoom = roomId;

    matchToken++;
    matching = false;

    if (channel) {
        await db.removeChannel(channel);
        channel = null;
    }

    roomId = null;

    $("messages").innerHTML = "";
    displayedMessages.clear();

    if (oldRoom) {
        await db.rpc("leave_stranger_room", {
            p_user_id: userId,
            p_room_id: oldRoom
        });
    }

    await start();
}

// ==========================================
// END CHAT
// ==========================================

async function endChat() {
    matchToken++;
    matching = false;

    const oldRoom = roomId;

    if (channel) {
        await db.removeChannel(channel);
        channel = null;
    }

    roomId = null;

    if (db && oldRoom) {
        const { error } = await db.rpc(
            "leave_stranger_room",
            {
                p_user_id: userId,
                p_room_id: oldRoom
            }
        );

        if (error) console.error(error);
    }

    $("chatPanel").classList.add("hidden");
    $("home").classList.remove("hidden");
    $("features").classList.remove("hidden");

    $("startBtn").disabled = false;

    toast("Chat ended.");
}

// ==========================================
// BUTTON EVENTS
// ==========================================

$("startBtn").onclick = start;

$("nextBtn").onclick = nextStranger;

$("endBtn").onclick = endChat;

$("sendBtn").onclick = async () => {
    const input = $("messageInput");
    const value = input.value.trim();

    if (!value) return;

    input.value = "";

    await send(value);
};

$("messageInput").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        $("sendBtn").click();
    }
});

// ==========================================
// EMOJI
// ==========================================

$("emojiBtn").onclick = () => {
    $("messageInput").value += " 😊";
    $("messageInput").focus();
};

// ==========================================
// IMAGE SHARING
// ==========================================

$("imageInput").onchange = e => {
    const file = e.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        toast("Please select an image.");
        e.target.value = "";
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        toast("Image must be under 2 MB.");
        e.target.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = async () => {
        await send(reader.result, "image");
        e.target.value = "";
    };

    reader.readAsDataURL(file);
};

// ==========================================
// REPORT
// ==========================================

$("reportBtn").onclick = () => {
    toast("Report feature needs a moderation backend.");
};

// ==========================================
// THEME
// ==========================================

$("themeBtn").onclick = () => {
    document.body.classList.toggle("light");
};

// ==========================================
// HOW IT WORKS
// ==========================================

$("howBtn").onclick = () => {
    $("features").scrollIntoView({
        behavior: "smooth"
    });
};

// ==========================================
// CONNECTION CHECK
// ==========================================

if (!db) {
    console.error(
        "Supabase not initialized. Check URL, publishable key and Supabase JS CDN."
    );
    toast("Supabase configuration missing.");
  }
