// Demo mode works immediately in one browser. For real strangers across devices,
// add Supabase URL + anon key below and run the SQL in supabase.sql.
const SUPABASE_URL = "";
const SUPABASE_ANON_KEY = "";
let db = null, channel = null, roomId = null, userId = crypto.randomUUID(), demo = true;
const $ = id => document.getElementById(id);
const toast = msg => { const t=$("toast"); t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600); };
if (SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase) {
  db = window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY); demo=false;
}
function system(text){const d=document.createElement("div");d.className="system-msg";d.textContent=text;$("messages").append(d);$("messages").scrollTop=$("messages").scrollHeight;}
function bubble(text,mine=true,image=false){const d=document.createElement("div");d.className="bubble"+(mine?" mine":"");if(image){const img=document.createElement("img");img.src=text;d.append(img);}else d.append(document.createTextNode(text));const tm=document.createElement("time");tm.textContent=new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});d.append(tm);$("messages").append(d);$("messages").scrollTop=$("messages").scrollHeight;}
async function start(){
  $("home").classList.add("hidden");$("features").classList.add("hidden");$("chatPanel").classList.remove("hidden");$("messages").innerHTML="";
  $("partnerName").textContent="Searching for a stranger…";$("chatStatus").textContent="Please wait";$("startBtn").disabled=true;
  if(db){await joinRealRoom();}else{
    system("Searching for someone to chat with…");
    setTimeout(()=>{ $("partnerName").textContent="Stranger";$("chatStatus").textContent="Demo chat · only visible in this browser";system("You're in demo mode. Connect Supabase to chat with people worldwide.");$("startBtn").disabled=false;},1100);
  }
}
async function joinRealRoom(){
  // Queue-based matching: claim the oldest waiting user, otherwise wait in queue.
  const {data: found,error}=await db.rpc("find_or_create_stranger_room",{p_user_id:userId});
  if(error){toast("Could not connect. Check Supabase setup.");system(error.message);$("startBtn").disabled=false;return;}
  roomId=found.room_id;$("partnerName").textContent="Stranger";$("chatStatus").textContent="Connected · anonymous";
  channel=db.channel("room-"+roomId).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"room_id=eq."+roomId},payload=>{
    const m=payload.new;if(m.sender_id!==userId)bubble(m.body,false,m.kind==="image");
  }).subscribe();
  const {data:old}=await db.from("messages").select("*").eq("room_id",roomId).order("created_at");
  (old||[]).forEach(m=>{if(m.sender_id!==userId)bubble(m.body,false,m.kind==="image");});
}
async function send(body,kind="text"){
  if(!body.trim())return;
  if(db&&roomId){const {error}=await db.from("messages").insert({room_id:roomId,sender_id:userId,body,kind});if(error){toast("Message could not be sent");return;}}
  bubble(body,true,kind==="image");
  if(!db)toast("Demo mode: this message stays in this browser.");
}
$("startBtn").onclick=start;
$("nextBtn").onclick=async()=>{if(channel){await db.removeChannel(channel);channel=null;}if(db&&roomId)await db.rpc("leave_stranger_room",{p_user_id:userId,p_room_id:roomId});roomId=null;start();};
$("endBtn").onclick=async()=>{if(channel)await db.removeChannel(channel);if(db&&roomId)await db.rpc("leave_stranger_room",{p_user_id:userId,p_room_id:roomId});roomId=null;$("chatPanel").classList.add("hidden");$("home").classList.remove("hidden");$("features").classList.remove("hidden");system("Chat ended.");};
$("sendBtn").onclick=()=>{const v=$("messageInput").value.trim();if(v){send(v);$("messageInput").value="";}};
$("messageInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("sendBtn").click();}});
$("emojiBtn").onclick=()=>{$("messageInput").value+=" 😊";$("messageInput").focus();};
$("imageInput").onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>2*1024*1024){toast("Please choose an image under 2 MB.");return;}const reader=new FileReader();reader.onload=()=>send(reader.result,"image");reader.readAsDataURL(f);};
$("reportBtn").onclick=()=>toast("Report noted in this demo. Add moderation backend before public launch.");
$("themeBtn").onclick=()=>document.body.classList.toggle("light");
$("howBtn").onclick=()=>$("features").scrollIntoView({behavior:"smooth"});
