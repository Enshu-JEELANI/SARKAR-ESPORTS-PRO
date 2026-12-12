const $ = s => document.querySelector(s);
let state = { data:null, admin:false };
async function api(url, options={}) {
  const res = await fetch(url, { headers:{ "Content-Type":"application/json", ...(options.headers||{}) }, ...options });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
const gameName = g => g === "BGMI" ? "BGMI" : "Free Fire";
function render() {
  const d = state.data; if (!d) return;
  const filter = $("#gameFilter").value;
  const ts = d.tournaments.filter(t => !filter || t.game === filter);
  $("#tournaments").innerHTML = ts.length ? ts.map(t=>`<article class="card"><span class="tag">${gameName(t.game)}</span><h3>${esc(t.name)}</h3><p class="muted">${esc(t.date||"Date not set")}</p><p>${d.teams.filter(x=>x.tournamentId===t.id).length} teams registered</p></article>`).join("") : `<div class="card">No tournaments created yet.</div>`;
  const rows = {};
  d.results.forEach(r=>{const team=d.teams.find(x=>x.id===r.teamId);if(!team)return;const k=team.id;rows[k] ||= {team, kills:0,points:0,matches:0};rows[k].kills+=r.kills;rows[k].points+=r.points;rows[k].matches++;});
  const sorted=Object.values(rows).sort((a,b)=>b.points-a.points||b.kills-a.kills);
  $("#leaderboard").innerHTML=sorted.length?sorted.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.team.name)}</td><td>${gameName(x.team.game)}</td><td>${x.matches}</td><td>${x.kills}</td><td>${x.points}</td></tr>`).join(""):`<tr><td colspan="6">No results yet.</td></tr>`;
  if(state.admin) renderAdmin();
}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function refresh(){state.data=await api("/api/public");render();}
function renderAdmin(){
  const d=state.data;
  $("#adminArea").innerHTML=`<div class="sectionHead"><b>Admin controls</b><button class="outline" id="logout">Log out</button></div>
  <div class="adminGrid">
  <form class="adminBox" id="tournamentForm"><h3>Create tournament</h3><label>Tournament name<input name="name" required maxlength="80"></label><label>Game<select name="game"><option value="FREE_FIRE">Free Fire</option><option value="BGMI">BGMI</option></select></label><label>Date<input name="date" type="date"></label><button class="primary">Create</button><p class="msg" id="tMsg"></p></form>
  <form class="adminBox" id="teamForm"><h3>Add team</h3><label>Tournament<select name="tournamentId" required>${d.tournaments.map(t=>`<option value="${t.id}">${esc(t.name)} (${gameName(t.game)})</option>`).join("")}</select></label><label>Team name<input name="name" required></label><label>Captain<input name="captain" required></label><label>Captain UID<input name="uid"></label><label>Players (comma separated)<textarea name="players" rows="2"></textarea></label><button class="primary">Register team</button><p class="msg" id="teamMsg"></p></form>
  <form class="adminBox" id="resultForm"><h3>Enter match result</h3><label>Tournament<select name="tournamentId" id="resultTournament">${d.tournaments.map(t=>`<option value="${t.id}">${esc(t.name)} (${gameName(t.game)})</option>`).join("")}</select></label><label>Team<select name="teamId" id="resultTeam"></select></label><label>Placement<input name="placement" type="number" min="1" required></label><label>Kills<input name="kills" type="number" min="0" required></label><button class="primary">Calculate & save points</button><p class="msg" id="resultMsg"></p></form>
  <form class="adminBox" id="rulesForm"><h3>Scoring rules</h3><label>Game<select name="game" id="ruleGame"><option value="FREE_FIRE">Free Fire</option><option value="BGMI">BGMI</option></select></label><label>Points per kill<input name="kills" type="number" min="0" step="0.5"></label><label>Placement points (one per line: rank=points)<textarea name="placements" rows="7"></textarea></label><button class="primary">Save scoring rules</button><p class="msg" id="ruleMsg"></p></form>
  <form class="adminBox" id="ocrForm"><h3>Screenshot OCR assist (beta)</h3><p class="muted">Upload a result screenshot. OCR extracts visible text only; it does not reliably understand every game table. Verify values manually before saving.</p><input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required><button class="outline">Read screenshot text</button><pre id="ocrText" style="white-space:pre-wrap;color:#c7d4e7;font-size:11px"></pre></form>
  </div>
  <div class="adminBox" style="margin-top:14px"><h3>Recent results</h3>${d.results.slice().reverse().slice(0,12).map(r=>{const t=d.teams.find(x=>x.id===r.teamId);return `<p>${esc(t?.name||"Team")} — #${r.placement}, ${r.kills} kills, <b>${r.points} pts</b> <button class="danger" data-del="${r.id}">Delete</button></p>`}).join("")||'<p class="muted">No results entered.</p>'}</div>`;
  $("#logout").onclick=async()=>{await api("/api/logout",{method:"POST"});state.admin=false;$("#adminArea").innerHTML='<p class="muted">Admin features are locked.</p>';};
  $("#tournamentForm").onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target);await api("/api/tournaments",{method:"POST",body:JSON.stringify(Object.fromEntries(f))});await loadAdmin();$("#tMsg").textContent="Tournament created.";}catch(x){$("#tMsg").textContent=x.message;}};
  $("#teamForm").onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target));f.players=f.players.split(",").map(x=>x.trim()).filter(Boolean);await api("/api/teams",{method:"POST",body:JSON.stringify(f)});await loadAdmin();$("#teamMsg").textContent="Team registered.";}catch(x){$("#teamMsg").textContent=x.message;}};
  const updateTeams=()=>{const tid=$("#resultTournament").value;$("#resultTeam").innerHTML=d.teams.filter(t=>t.tournamentId===tid).map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join("");};
  $("#resultTournament").onchange=updateTeams;updateTeams();
  $("#resultForm").onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target));const r=await api("/api/results",{method:"POST",body:JSON.stringify(f)});await loadAdmin();$("#resultMsg").textContent=`Saved: ${r.points} points (placement + kills).`;}catch(x){$("#resultMsg").textContent=x.message;}};
  const fillRule=()=>{const g=$("#ruleGame").value,r=d.rules[g];$("#rulesForm [name=kills]").value=r.kills;$("#rulesForm [name=placements]").value=Object.entries(r.placements).sort((a,b)=>+a[0]-+b[0]).map(([k,v])=>`${k}=${v}`).join("\n");};
  $("#ruleGame").onchange=fillRule;fillRule();
  $("#rulesForm").onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target), placements={};f.get("placements").split(/\n/).forEach(line=>{const m=line.match(/^\s*(\d+)\s*=\s*(\d+(?:\.\d+)?)\s*$/);if(m)placements[m[1]]=Number(m[2]);});await api("/api/rules/"+f.get("game"),{method:"PUT",body:JSON.stringify({kills:Number(f.get("kills")),placements})});await loadAdmin();$("#ruleMsg").textContent="Scoring rules updated.";}catch(x){$("#ruleMsg").textContent=x.message;}};
  $("#ocrForm").onsubmit=async e=>{e.preventDefault();const file=e.target.screenshot.files[0];if(!file)return;$("#ocrText").textContent="Reading image…";try{const result=await Tesseract.recognize(file,"eng");$("#ocrText").textContent=result.data.text+"\n\nCheck the text carefully. Enter placement and kills manually in the result form."; }catch(x){$("#ocrText").textContent="OCR could not read this image. Please enter the result manually.";}};
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(confirm("Delete this result?")){await api("/api/results/"+b.dataset.del,{method:"DELETE"});await loadAdmin();}});
}
async function loadAdmin(){state.data=await api("/api/admin");state.admin=true;render();}
$("#loginOpen").onclick=()=>$("#loginModal").classList.remove("hidden");
document.querySelector("[data-close]").onclick=()=>$("#loginModal").classList.add("hidden");
$("#loginForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await api("/api/login",{method:"POST",body:JSON.stringify(f)});$("#loginModal").classList.add("hidden");await loadAdmin();$("#loginOpen").textContent="Admin signed in";}catch(x){$("#loginMsg").textContent=x.message;}};
$("#gameFilter").onchange=render;
refresh().catch(e=>console.error(e));
