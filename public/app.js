const $ = s => document.querySelector(s);
let state = { data:null, admin:false };

async function api(url, options={}) {
  const res = await fetch(url, { headers:{ "Content-Type":"application/json", ...(options.headers||{}) }, ...options });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
const gameName = g => g === "BGMI" ? "BGMI" : "Free Fire";
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

function aggregateResults(results, teams, tournamentId) {
  const rows = {};
  results.filter(r => !tournamentId || r.tournamentId === tournamentId).forEach(r => {
    const team = teams.find(x => x.id === r.teamId);
    if (!team) return;
    const k = team.id;
    rows[k] ||= {team, kills:0, points:0, matches:0, wins:0};
    rows[k].kills += Number(r.kills || 0);
    rows[k].points += Number(r.points || 0);
    rows[k].matches++;
    if (Number(r.placement) === 1) rows[k].wins++;
  });
  return Object.values(rows).sort((a,b)=>b.points-a.points||b.wins-a.wins||b.kills-a.kills||a.team.name.localeCompare(b.team.name));
}

function renderPointTable() {
  if (!state.data) return;
  const d = state.data;
  const tournamentId = $("#pointTournament").value;
  const tournament = d.tournaments.find(t => t.id === tournamentId);
  const body = $("#pointRows");
  if (!tournament) {
    $("#pointTitle").textContent = "TOURNAMENT POINT TABLE";
    $("#pointSubtitle").textContent = "Select a tournament to view standings";
    body.innerHTML = '<tr><td colspan="6">Select a tournament to view its point table.</td></tr>';
    return;
  }
  $("#pointTitle").textContent = tournament.name.toUpperCase() + " — POINT TABLE";
  $("#pointSubtitle").textContent = `${gameName(tournament.game)} • ${tournament.date || "Date not set"}`;
  const rows = aggregateResults(d.results, d.teams, tournamentId);
  body.innerHTML = rows.length ? rows.map((x,i)=>`<tr><td><span class="rankBadge">${i+1}</span></td><td class="teamCell">${esc(x.team.name)}</td><td>${x.matches}</td><td>${x.wins}</td><td>${x.kills}</td><td class="totalPoints">${x.points}</td></tr>`).join("") : '<tr><td colspan="6">No match results saved for this tournament yet.</td></tr>';
}

function render() {
  const d = state.data; if (!d) return;
  const filter = $("#gameFilter").value;
  const ts = d.tournaments.filter(t => !filter || t.game === filter);
  $("#tournaments").innerHTML = ts.length ? ts.map(t=>`<article class="card"><span class="tag">${gameName(t.game)}</span><h3>${esc(t.name)}</h3><p class="muted">${esc(t.date||"Date not set")}</p><p>${d.teams.filter(x=>x.tournamentId===t.id).length} teams registered</p></article>`).join("") : `<div class="card">No tournaments created yet.</div>`;
  const sorted = aggregateResults(d.results, d.teams, "");
  $("#leaderboard").innerHTML=sorted.length?sorted.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.team.name)}</td><td>${gameName(x.team.game)}</td><td>${x.matches}</td><td>${x.kills}</td><td>${x.points}</td></tr>`).join(""):`<tr><td colspan="6">No results yet.</td></tr>`;
  const previousTournament = $("#pointTournament").value;
  $("#pointTournament").innerHTML = '<option value="">Select tournament</option>' + d.tournaments.map(t=>`<option value="${t.id}">${esc(t.name)} (${gameName(t.game)})</option>`).join("");
  if (d.tournaments.some(t=>t.id===previousTournament)) $("#pointTournament").value = previousTournament;
  else if (d.tournaments.length) $("#pointTournament").value = d.tournaments[0].id;
  renderPointTable();
  if(state.admin) renderAdmin();
}

async function refresh(){state.data=await api("/api/public");render();}

function renderAdmin(){
  const d=state.data;
  $("#adminArea").innerHTML=`
  <div class="sectionHead"><b>Admin controls</b><button class="outline" id="logout">Log out</button></div>
  <div class="adminGrid">
    <form class="adminBox" id="tournamentForm"><h3>Create tournament</h3><label>Tournament name<input name="name" required maxlength="80"></label><label>Game<select name="game"><option value="FREE_FIRE">Free Fire</option><option value="BGMI">BGMI</option></select></label><label>Date<input name="date" type="date"></label><button class="primary">Create</button><p class="msg" id="tMsg"></p></form>
    <form class="adminBox" id="teamForm"><h3>Add team</h3><label>Tournament<select name="tournamentId" required>${d.tournaments.map(t=>`<option value="${t.id}">${esc(t.name)} (${gameName(t.game)})</option>`).join("")}</select></label><label>Team name<input name="name" required></label><label>Captain<input name="captain" required></label><label>Captain UID<input name="uid"></label><label>Players (comma separated)<textarea name="players" rows="2"></textarea></label><button class="primary">Register team</button><p class="msg" id="teamMsg"></p></form>
    <form class="adminBox" id="resultForm"><h3>Enter match result</h3><label>Tournament<select name="tournamentId" id="resultTournament">${d.tournaments.map(t=>`<option value="${t.id}">${esc(t.name)} (${gameName(t.game)})</option>`).join("")}</select></label><label>Team<select name="teamId" id="resultTeam"></select></label><label>Placement<input name="placement" type="number" min="1" required></label><label>Kills<input name="kills" type="number" min="0" required></label><button class="primary">Calculate & save points</button><p class="msg" id="resultMsg"></p></form>
    <form class="adminBox" id="rulesForm"><h3>Scoring rules</h3><label>Game<select name="game" id="ruleGame"><option value="FREE_FIRE">Free Fire</option><option value="BGMI">BGMI</option></select></label><label>Points per kill<input name="kills" type="number" min="0" step="0.5"></label><label>Placement points (one per line: rank=points)<textarea name="placements" rows="7"></textarea></label><button class="primary">Save scoring rules</button><p class="msg" id="ruleMsg"></p></form>
    <div class="adminBox"><h3>Edit / Delete Team</h3><label>Select team<select id="editTeamSelect">${d.teams.map(t=>`<option value="${t.id}">${esc(t.name)} — ${esc(d.tournaments.find(z=>z.id===t.tournamentId)?.name||"Tournament")}</option>`).join("")}</select></label><form id="editTeamForm"><label>Team name<input name="name" required></label><label>Captain<input name="captain" required></label><label>Captain UID<input name="uid"></label><label>Players (comma separated)<textarea name="players" rows="2"></textarea></label><button class="primary">Save team changes</button><p class="msg" id="editTeamMsg"></p></form><button class="danger" id="deleteTeamBtn" type="button">Delete selected team + all its results</button></div>
    <div class="adminBox"><h3>Edit Match Score</h3><label>Select result<select id="editResultSelect">${d.results.slice().reverse().map(r=>{const t=d.teams.find(x=>x.id===r.teamId);return `<option value="${r.id}">${esc(t?.name||"Team")} — #${r.placement}, ${r.kills} kills, ${r.points} pts</option>`;}).join("")}</select></label><form id="editResultForm"><label>Placement<input name="placement" type="number" min="1" required></label><label>Kills<input name="kills" type="number" min="0" required></label><button class="primary">Update score & points</button><p class="msg" id="editResultMsg"></p></form></div>
    <form class="adminBox" id="ocrForm"><h3>Screenshot OCR assist (beta)</h3><p class="muted">Upload a result screenshot. OCR extracts visible text only; verify values manually before saving.</p><input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required><button class="outline">Read screenshot text</button><pre id="ocrText" style="white-space:pre-wrap;color:#c7d4e7;font-size:11px"></pre></form>
  </div>
  <div class="adminBox" style="margin-top:14px"><h3>Recent results</h3>${d.results.slice().reverse().slice(0,12).map(r=>{const t=d.teams.find(x=>x.id===r.teamId);return `<p>${esc(t?.name||"Team")} — #${r.placement}, ${r.kills} kills, <b>${r.points} pts</b> <button class="danger" data-del="${r.id}" type="button">Delete result</button></p>`}).join("")||'<p class="muted">No results entered.</p>'}</div>`;

  $("#logout").onclick=async()=>{await api("/api/logout",{method:"POST"});state.admin=false;$("#adminArea").innerHTML='<p class="muted">Admin features are locked.</p>';$("#loginOpen").textContent="Admin Login";};
  $("#tournamentForm").onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target);await api("/api/tournaments",{method:"POST",body:JSON.stringify(Object.fromEntries(f))});await loadAdmin();}catch(x){$("#tMsg").textContent=x.message;}};
  $("#teamForm").onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target));f.players=f.players.split(",").map(x=>x.trim()).filter(Boolean);await api("/api/teams",{method:"POST",body:JSON.stringify(f)});await loadAdmin();}catch(x){$("#teamMsg").textContent=x.message;}};

  const updateTeams=()=>{const tid=$("#resultTournament").value;$("#resultTeam").innerHTML=d.teams.filter(t=>t.tournamentId===tid).map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join("");};
  $("#resultTournament").onchange=updateTeams;updateTeams();
  $("#resultForm").onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target));const r=await api("/api/results",{method:"POST",body:JSON.stringify(f)});await loadAdmin();$("#resultMsg").textContent=`Saved: ${r.points} points (placement + kills).`;}catch(x){$("#resultMsg").textContent=x.message;}};

  const fillRule=()=>{const g=$("#ruleGame").value,r=d.rules[g];$("#rulesForm [name=kills]").value=r.kills;$("#rulesForm [name=placements]").value=Object.entries(r.placements).sort((a,b)=>+a[0]-+b[0]).map(([k,v])=>`${k}=${v}`).join("\n");};
  $("#ruleGame").onchange=fillRule;fillRule();
  $("#rulesForm").onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target),placements={};f.get("placements").split(/\n/).forEach(line=>{const m=line.match(/^\s*(\d+)\s*=\s*(\d+(?:\.\d+)?)\s*$/);if(m)placements[m[1]]=Number(m[2]);});await api("/api/rules/"+f.get("game"),{method:"PUT",body:JSON.stringify({kills:Number(f.get("kills")),placements})});await loadAdmin();}catch(x){$("#ruleMsg").textContent=x.message;}};

  const editTeam = () => {
    const team = d.teams.find(t=>t.id===$("#editTeamSelect").value);
    if (!team) { $("#editTeamForm").reset(); return; }
    $("#editTeamForm [name=name]").value=team.name;
    $("#editTeamForm [name=captain]").value=team.captain||"";
    $("#editTeamForm [name=uid]").value=team.uid||"";
    $("#editTeamForm [name=players]").value=(team.players||[]).join(", ");
  };
  $("#editTeamSelect").onchange=editTeam; editTeam();
  $("#editTeamForm").onsubmit=async e=>{
    e.preventDefault();
    const teamId=$("#editTeamSelect").value;
    if(!teamId)return;
    try{
      const f=Object.fromEntries(new FormData(e.target));
      f.players=f.players.split(",").map(x=>x.trim()).filter(Boolean);
      await api("/api/teams/"+teamId,{method:"PUT",body:JSON.stringify(f)});
      await loadAdmin();
    }catch(x){$("#editTeamMsg").textContent=x.message;}
  };
  $("#deleteTeamBtn").onclick=async()=>{
    const teamId=$("#editTeamSelect").value;
    const team=d.teams.find(t=>t.id===teamId);
    if(!team)return alert("No team selected.");
    if(!confirm(`Delete "${team.name}" and ALL its saved match results? This cannot be undone.`))return;
    try{await api("/api/teams/"+teamId,{method:"DELETE"});await loadAdmin();}
    catch(x){alert(x.message);}
  };

  const fillEditResult=()=>{
    const r=d.results.find(x=>x.id===$("#editResultSelect").value);
    if(!r)return;
    $("#editResultForm [name=placement]").value=r.placement;
    $("#editResultForm [name=kills]").value=r.kills;
  };
  $("#editResultSelect").onchange=fillEditResult;fillEditResult();
  $("#editResultForm").onsubmit=async e=>{
    e.preventDefault();
    const resultId=$("#editResultSelect").value;
    if(!resultId)return;
    try{
      const f=Object.fromEntries(new FormData(e.target));
      await api("/api/results/"+resultId,{method:"PUT",body:JSON.stringify(f)});
      await loadAdmin();
    }catch(x){$("#editResultMsg").textContent=x.message;}
  };

  $("#ocrForm").onsubmit=async e=>{e.preventDefault();const file=e.target.screenshot.files[0];if(!file)return;$("#ocrText").textContent="Reading image…";try{const result=await Tesseract.recognize(file,"eng");$("#ocrText").textContent=result.data.text+"\n\nCheck the text carefully. Enter placement and kills manually in the result form.";}catch(x){$("#ocrText").textContent="OCR could not read this image. Please enter the result manually.";}};
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(confirm("Delete this result?")){await api("/api/results/"+b.dataset.del,{method:"DELETE"});await loadAdmin();}});
}

async function loadAdmin(){state.data=await api("/api/admin");state.admin=true;render();}
$("#loginOpen").onclick=()=>$("#loginModal").classList.remove("hidden");
document.querySelector("[data-close]").onclick=()=>$("#loginModal").classList.add("hidden");
$("#loginForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await api("/api/login",{method:"POST",body:JSON.stringify(f)});$("#loginModal").classList.add("hidden");await loadAdmin();$("#loginOpen").textContent="Admin signed in";}catch(x){$("#loginMsg").textContent=x.message;}};
$("#gameFilter").onchange=render;
$("#pointTournament").onchange=renderPointTable;
$("#pointTheme").onchange=()=>{$("#pointTableExport").className="pointExport theme-"+$("#pointTheme").value;};
$("#downloadPointTable").onclick=async()=>{
  const target=$("#pointTableExport");
  if(!$("#pointTournament").value){$("#pointMsg").textContent="Please select a tournament first.";return;}
  if(typeof html2canvas!=="function"){ $("#pointMsg").textContent="PNG library did not load. Check your internet connection and try again.";return; }
  $("#pointMsg").textContent="Preparing HD PNG…";
  try{
    const canvas=await html2canvas(target,{scale:3,backgroundColor:null,useCORS:true});
    const link=document.createElement("a");
    const safeName=($("#pointTitle").textContent||"point-table").replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase();
    link.download=(safeName||"point-table")+".png";
    link.href=canvas.toDataURL("image/png");
    link.click();
    $("#pointMsg").textContent="HD Point Table downloaded.";
  }catch(e){$("#pointMsg").textContent="Could not create PNG: "+e.message;}
};
refresh().catch(e=>console.error(e));
