const $ = id => document.getElementById(id);
const categories = ["Salgados","Doces","Entradas","Prato principal","Sobremesas","Outras"];
let supabaseClient = null, recipes = [], currentFilter = "Todas", currentRecipe = null;
const configured = window.SUPABASE_URL && window.SUPABASE_ANON_KEY &&
  !window.SUPABASE_URL.includes("COLE_") && !window.SUPABASE_ANON_KEY.includes("COLE_");

if (configured && window.supabase) supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

function notify(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2400)}
function setAuthMessage(msg){$("authMessage").textContent=msg}
function showApp(){ $("authView").classList.add("hidden"); $("appView").classList.remove("hidden"); loadRecipes(); }
function showAuth(){ $("appView").classList.add("hidden"); $("authView").classList.remove("hidden"); }
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault(); setAuthMessage("");
  if(!supabaseClient){setAuthMessage("Antes de entrar, configure o Supabase no arquivo config.js. Veja o LEIA-ME.");return;}
  const {error}=await supabaseClient.auth.signInWithPassword({email:$("email").value,password:$("password").value});
  if(error){setAuthMessage("Não foi possível entrar. Confira seu e-mail e senha.");return;} showApp();
});
$("logoutBtn").onclick=async()=>{if(supabaseClient)await supabaseClient.auth.signOut();showAuth()};
if(supabaseClient){supabaseClient.auth.getSession().then(({data})=>{if(data.session)showApp()});supabaseClient.auth.onAuthStateChange((_event,session)=>{if(session)showApp();else showAuth()})}

async function loadRecipes(){
  if(!supabaseClient)return;
  const {data,error}=await supabaseClient.from("recipes").select("*").order("created_at",{ascending:false});
  if(error){notify("Erro ao carregar receitas.");return;} recipes=data||[];render();
}
function render(){
  const q=$("searchInput").value.toLowerCase().trim();
  const filtered=recipes.filter(r=>(currentFilter==="Todas"||(currentFilter==="Favoritas"?r.favorite:r.category===currentFilter)) &&
    (!q||r.name.toLowerCase().includes(q)||String(r.ingredients).toLowerCase().includes(q)));
  $("welcomeTitle").textContent=currentFilter==="Todas"?"Todas as receitas":currentFilter;
  $("sectionTitle").textContent=currentFilter==="Todas"?"Todas as receitas":currentFilter;
  $("recipeCount").textContent=`${filtered.length} ${filtered.length===1?"receita guardada":"receitas guardadas"}`;
  $("recipeGrid").innerHTML=filtered.map(r=>`<article class="recipe-card" data-id="${r.id}">
    <div class="recipe-image">${r.photo_url?`<img src="${escapeHtml(r.photo_url)}" alt="">`:"✳"}</div>
    <div class="recipe-info"><div class="recipe-meta">${escapeHtml(r.category||"Outras")}</div><h3>${escapeHtml(r.name)}</h3><p>${r.prep_time?`◷ ${escapeHtml(r.prep_time)}`:"Uma receita especial"}</p></div></article>`).join("");
  $("emptyState").classList.toggle("hidden",filtered.length!==0);
  $("recipeGrid").classList.toggle("hidden",filtered.length===0);
  $("categoryChips").innerHTML=["Todas",...categories,"Favoritas"].map(c=>`<button class="chip ${currentFilter===c?"active":""}" data-chip="${c}">${c}</button>`).join("");
  document.querySelectorAll("[data-chip]").forEach(b=>b.onclick=()=>setFilter(b.dataset.chip));
  document.querySelectorAll(".recipe-card").forEach(c=>c.onclick=()=>openDetail(c.dataset.id));
  $("sideCategories").innerHTML=categories.map(c=>`<button class="nav-item" data-side="${c}"><span>·</span>${c}</button>`).join("");
  document.querySelectorAll("[data-side]").forEach(b=>b.onclick=()=>setFilter(b.dataset.side));
  document.querySelectorAll("[data-filter]").forEach(b=>b.classList.toggle("active",b.dataset.filter===currentFilter));
}
function setFilter(f){currentFilter=f;render()}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("searchInput").addEventListener("input",render);
function openForm(r=null){
  $("recipeForm").reset();$("formMessage").textContent="";$("recipeId").value=r?.id||"";
  $("dialogTitle").textContent=r?"Editar receita":"Nova receita";
  if(r){$("recipeName").value=r.name||"";$("recipeCategory").value=r.category||"Outras";$("recipeTime").value=r.prep_time||"";$("recipePhoto").value=r.photo_url||"";$("recipeIngredients").value=r.ingredients||"";$("recipeSteps").value=r.steps||"";$("recipeNotes").value=r.notes||"";}
  $("recipeDialog").showModal();
}
$("addBtn").onclick=()=>openForm();$("emptyAddBtn").onclick=()=>openForm();
$("closeDialog").onclick=$("cancelDialog").onclick=()=>$("recipeDialog").close();
$("recipeForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!supabaseClient)return;
  const id=$("recipeId").value;
  const payload={name:$("recipeName").value.trim(),category:$("recipeCategory").value,prep_time:$("recipeTime").value.trim(),photo_url:$("recipePhoto").value.trim()||null,ingredients:$("recipeIngredients").value.trim(),steps:$("recipeSteps").value.trim(),notes:$("recipeNotes").value.trim()};
  const result=id?await supabaseClient.from("recipes").update(payload).eq("id",id):await supabaseClient.from("recipes").insert(payload);
  if(result.error){$("formMessage").textContent="Não foi possível salvar. Verifique a configuração do banco.";return;}
  $("recipeDialog").close();notify(id?"Receita atualizada!":"Receita salva no seu livro!");await loadRecipes();
});
function openDetail(id){
  const r=recipes.find(x=>String(x.id)===String(id));if(!r)return;currentRecipe=r;
  $("detailContent").innerHTML=`${r.photo_url?`<img class="detail-photo" src="${escapeHtml(r.photo_url)}" alt="">`:""}<div class="recipe-meta">${escapeHtml(r.category||"Outras")} ${r.prep_time?` · ${escapeHtml(r.prep_time)}`:""}</div><h2>${escapeHtml(r.name)}</h2><h3>Ingredientes</h3><ul>${String(r.ingredients||"").split("\n").map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul><h3>Modo de preparo</h3><p>${escapeHtml(r.steps||"").replace(/\n/g,"<br>")}</p>${r.notes?`<h3>Observações</h3><p>${escapeHtml(r.notes)}</p>`:""}<div class="detail-actions"><button class="secondary" id="favoriteBtn">${r.favorite?"♥ Remover dos favoritos":"♡ Adicionar aos favoritos"}</button><button class="secondary" id="editBtn">Editar</button><button class="secondary" id="deleteBtn">Excluir</button></div>`;
  $("detailDialog").showModal();
  $("favoriteBtn").onclick=async()=>{const {error}=await supabaseClient.from("recipes").update({favorite:!r.favorite}).eq("id",r.id);if(!error){$("detailDialog").close();await loadRecipes();notify("Favoritos atualizados!")}};
  $("editBtn").onclick=()=>{$("detailDialog").close();openForm(r)};
  $("deleteBtn").onclick=async()=>{if(!confirm("Deseja excluir esta receita?"))return;const {error}=await supabaseClient.from("recipes").delete().eq("id",r.id);if(!error){$("detailDialog").close();await loadRecipes();notify("Receita excluída.")}};
}
$("closeDetail").onclick=()=>$("detailDialog").close();
