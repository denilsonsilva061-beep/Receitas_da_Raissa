const $ = id => document.getElementById(id);
const categories = ["Salgados","Entradas","Prato principal","Sobremesas","Outras"];
const displayCategory = v => v === "Doces" ? "Sobremesas" : (v || "Outras");
let supabaseClient = null, recipes = [], currentFilter = "Todas", currentRecipe = null, selectedPhotoFile = null;
const configured = window.SUPABASE_URL && window.SUPABASE_ANON_KEY && !window.SUPABASE_URL.includes("COLE_") && !window.SUPABASE_ANON_KEY.includes("COLE_");
if (configured && window.supabase) supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

const escapeHtml = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lines = t => String(t||"").split("\n").map(x=>x.trim()).filter(Boolean);
function notify(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)}

/* Login */
const showApp=()=>{$("authView").classList.add("hidden");$("appView").classList.remove("hidden");loadRecipes()};
const showAuth=()=>{$("appView").classList.add("hidden");$("authView").classList.remove("hidden")};
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("authMessage").textContent="";
  if(!supabaseClient){$("authMessage").textContent="Configure o Supabase no arquivo config.js. Veja o LEIA-ME.";return}
  const {error}=await supabaseClient.auth.signInWithPassword({email:$("email").value,password:$("password").value});
  if(error){$("authMessage").textContent="Não foi possível entrar. Confira seu e-mail e senha.";return}
  showApp();
});
$("logoutBtn").onclick=async()=>{if(supabaseClient)await supabaseClient.auth.signOut();showAuth()};
if(supabaseClient){
  supabaseClient.auth.getSession().then(({data})=>{if(data.session)showApp()});
  supabaseClient.auth.onAuthStateChange((_e,s)=>{if(s)showApp();else showAuth()});
}

/* Lista */
async function loadRecipes(){
  if(!supabaseClient)return;
  const {data,error}=await supabaseClient.from("recipes").select("*").order("created_at",{ascending:false});
  if(error){notify("Erro ao carregar receitas.");return}
  recipes=data||[];render();
}
function render(){
  const q=$("searchInput").value.toLowerCase().trim();
  const list=recipes.filter(r=>(currentFilter==="Todas"||(currentFilter==="Favoritas"?r.favorite:displayCategory(r.category)===currentFilter))&&(!q||r.name.toLowerCase().includes(q)||String(r.ingredients).toLowerCase().includes(q)));
  $("sectionTitle").textContent=currentFilter==="Todas"?"Todas as receitas":currentFilter;
  $("recipeCount").textContent=`${list.length} ${list.length===1?"receita":"receitas"}`;
  $("statTotal").textContent=recipes.length;
  $("statFav").textContent=recipes.filter(r=>r.favorite).length;
  $("statCat").textContent=new Set(recipes.map(r=>displayCategory(r.category))).size;
  $("recipeGrid").innerHTML=list.map(r=>`<button class="card" data-id="${r.id}"><div class="card-img">${r.photo_url?`<img src="${escapeHtml(r.photo_url)}" alt="" loading="lazy">`:`<svg><use href="#hat"/></svg>`}${r.favorite?`<span class="heart" aria-label="Favorita">♥</span>`:""}</div><div class="card-body"><span class="cat">${escapeHtml(displayCategory(r.category))}</span><h3>${escapeHtml(r.name)}</h3><p class="time">${r.prep_time?escapeHtml(r.prep_time):"Uma receita especial"}</p></div></button>`).join("");
  document.querySelectorAll(".card-img img").forEach(i=>i.addEventListener("error",()=>{i.parentElement.innerHTML='<svg><use href="#hat"/></svg>'}));
  document.querySelectorAll(".card").forEach(c=>c.onclick=()=>openDetail(c.dataset.id));
  $("emptyState").classList.toggle("hidden",list.length!==0);
  $("recipeGrid").classList.toggle("hidden",list.length===0);
  $("categoryChips").innerHTML=["Todas",...categories,"Favoritas"].map(c=>`<button class="tab ${currentFilter===c?"on":""}" data-tab="${c}">${c}</button>`).join("");
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{currentFilter=b.dataset.tab;render()});
}
$("searchInput").addEventListener("input",render);

/* Formulário */
$("recipePhotoFile").addEventListener("change",e=>{
  selectedPhotoFile=e.target.files?.[0]||null;const p=$("photoPreview");
  if(selectedPhotoFile&&selectedPhotoFile.type.startsWith("image/")){p.src=URL.createObjectURL(selectedPhotoFile);p.classList.remove("hidden");$("photoStatus").textContent="Foto selecionada. Ela será enviada ao salvar.";$("recipePhoto").value=""}
  else{selectedPhotoFile=null;e.target.value="";p.classList.add("hidden");p.removeAttribute("src");$("photoStatus").textContent=""}
});
function openForm(r=null){
  $("recipeForm").reset();selectedPhotoFile=null;$("photoPreview").classList.add("hidden");$("photoPreview").removeAttribute("src");$("photoStatus").textContent="";$("formMessage").textContent="";$("recipeId").value=r?.id||"";
  $("dialogTitle").textContent=r?"Editar receita":"Nova receita";
  if(r){$("recipeName").value=r.name||"";$("recipeCategory").value=displayCategory(r.category);$("recipeTime").value=r.prep_time||"";$("recipePhoto").value=r.photo_url||"";$("recipeIngredients").value=r.ingredients||"";$("recipeSteps").value=r.steps||"";$("recipeNotes").value=r.notes||""}
  $("recipeDialog").showModal();
}
$("addBtn").onclick=()=>openForm();$("emptyAddBtn").onclick=()=>openForm();
$("closeDialog").onclick=$("cancelDialog").onclick=()=>$("recipeDialog").close();
$("recipeForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!supabaseClient)return;
  const id=$("recipeId").value;let photoUrl=$("recipePhoto").value.trim()||null;
  if(photoUrl&&!/^https?:\/\//i.test(photoUrl)){$("formMessage").textContent="Informe um endereço de imagem iniciado por https://";return}
  if(selectedPhotoFile){
    const ext=(selectedPhotoFile.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
    const path=`${(await supabaseClient.auth.getUser()).data.user.id}/${crypto.randomUUID()}.${ext}`;
    const {error}=await supabaseClient.storage.from("recipe-photos").upload(path,selectedPhotoFile,{upsert:false,contentType:selectedPhotoFile.type});
    if(error){$("formMessage").textContent="Não foi possível enviar a foto. Confira o bucket recipe-photos e as políticas do SQL.";return}
    photoUrl=supabaseClient.storage.from("recipe-photos").getPublicUrl(path).data.publicUrl;
  }
  const payload={name:$("recipeName").value.trim(),category:$("recipeCategory").value,prep_time:$("recipeTime").value.trim(),photo_url:photoUrl,ingredients:$("recipeIngredients").value.trim(),steps:$("recipeSteps").value.trim(),notes:$("recipeNotes").value.trim()};
  const res=id?await supabaseClient.from("recipes").update(payload).eq("id",id):await supabaseClient.from("recipes").insert(payload);
  if(res.error){$("formMessage").textContent="Não foi possível salvar. Verifique a configuração do banco.";return}
  $("recipeDialog").close();notify(id?"Receita atualizada!":"Receita salva no seu livro!");await loadRecipes();
});

/* Livro aberto */
function openDetail(id){
  const r=recipes.find(x=>String(x.id)===String(id));if(!r)return;currentRecipe=r;
  const steps=lines(r.steps).map(s=>s.replace(/^\d+\s*[.)\-–]\s*/,""));
  $("detailContent").innerHTML=`<div class="spread">
    <div class="pg pg-l">${r.photo_url?`<img class="d-photo" src="${escapeHtml(r.photo_url)}" alt="">`:""}
      <h2>${escapeHtml(r.name)}</h2>
      <div class="d-meta"><b>${escapeHtml(displayCategory(r.category))}</b>${r.prep_time?`<span>Preparo: ${escapeHtml(r.prep_time)}</span>`:""}</div>
      <h3>Ingredientes</h3><ul class="ing">${lines(r.ingredients).map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul></div>
    <div class="pg pg-r"><h3>Modo de preparo</h3><ol class="steps">${steps.map(x=>`<li><span>${escapeHtml(x)}</span></li>`).join("")}</ol>
      ${r.notes?`<h3>Segredos da cozinha</h3><p class="note">${escapeHtml(r.notes)}</p>`:""}</div></div>
    <div class="d-actions"><button class="btn share" id="shareRecipeBtn">Compartilhar</button><button class="btn ghost" id="printBtn">Imprimir</button><button class="btn ghost" id="favoriteBtn">${r.favorite?"♥ Remover dos favoritos":"♡ Favoritar"}</button><button class="btn ghost" id="editBtn">Editar</button><button class="btn ghost" id="deleteBtn">Excluir</button></div>`;
  const img=$("detailContent").querySelector(".d-photo");if(img)img.addEventListener("error",()=>img.remove());
  document.querySelectorAll(".ing li").forEach(li=>li.onclick=()=>li.classList.toggle("done"));
  $("detailDialog").showModal();
  $("shareRecipeBtn").onclick=()=>shareRecipe(r);
  $("printBtn").onclick=()=>window.print();
  $("favoriteBtn").onclick=async()=>{const {error}=await supabaseClient.from("recipes").update({favorite:!r.favorite}).eq("id",r.id);if(!error){$("detailDialog").close();await loadRecipes();notify("Favoritos atualizados!")}};
  $("editBtn").onclick=()=>{$("detailDialog").close();openForm(r)};
  $("deleteBtn").onclick=async()=>{if(!confirm("Deseja excluir esta receita?"))return;const {error}=await supabaseClient.from("recipes").delete().eq("id",r.id);if(!error){$("detailDialog").close();await loadRecipes();notify("Receita excluída.")}};
}
$("closeDetail").onclick=()=>$("detailDialog").close();
$("detailDialog").addEventListener("click",e=>{if(e.target===$("detailDialog"))$("detailDialog").close()});

/* Compartilhar */
async function shareRecipe(r){
  const text=[`🍽️ ${r.name}`,`Categoria: ${displayCategory(r.category)}`,r.prep_time?`Tempo de preparo: ${r.prep_time}`:"","","🧾 INGREDIENTES",r.ingredients||"","","👩‍🍳 MODO DE PREPARO",r.steps||"",r.notes?`\n💡 OBSERVAÇÕES\n${r.notes}`:"",r.photo_url?`\n📷 Foto da receita: ${r.photo_url}`:"","","Compartilhado pelo Minhas Receitas."].filter(x=>x!==null).join("\n");
  try{
    if(r.photo_url&&navigator.share&&navigator.canShare){
      const resp=await fetch(r.photo_url);if(!resp.ok)throw new Error("foto");
      const blob=await resp.blob();const ext=(blob.type.split("/")[1]||"jpg").replace("jpeg","jpg");
      const file=new File([blob],`foto-${(r.name||"receita").toLowerCase().replace(/[^a-z0-9]+/g,"-")}.${ext}`,{type:blob.type||"image/jpeg"});
      if(navigator.canShare({files:[file]})){await navigator.share({title:r.name,text,files:[file]});return}
    }else if(navigator.share){await navigator.share({title:r.name,text});return}
  }catch(err){if(err&&err.name==="AbortError")return}
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,"_blank","noopener,noreferrer");
}

/* Imprimir o livro completo */
$("printBookBtn").onclick=()=>{
  if(!recipes.length){notify("Adicione receitas para imprimir o livro.");return}
  const sorted=[...recipes].sort((x,y)=>displayCategory(x.category).localeCompare(displayCategory(y.category))||x.name.localeCompare(y.name));
  const page=r=>`<section class="pb-rec"><div class="spread"><div class="pg"><h2>${escapeHtml(r.name)}</h2><div class="d-meta"><b>${escapeHtml(displayCategory(r.category))}</b>${r.prep_time?`<span>Preparo: ${escapeHtml(r.prep_time)}</span>`:""}</div>${r.photo_url?`<img class="d-photo" src="${escapeHtml(r.photo_url)}" alt="" style="margin-top:16px">`:""}<h3>Ingredientes</h3><ul class="ing">${lines(r.ingredients).map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul></div><div class="pg"><h3>Modo de preparo</h3><ol class="steps">${lines(r.steps).map(s=>`<li><span>${escapeHtml(s.replace(/^\d+\s*[.)\-–]\s*/,""))}</span></li>`).join("")}</ol>${r.notes?`<h3>Segredos da cozinha</h3><p class="note">${escapeHtml(r.notes)}</p>`:""}</div></div></section>`;
  $("printBook").innerHTML=`<section class="pb-cover"><span class="seal"><svg><use href="#hat"/></svg></span><h1>Meu Livro<br>de Receitas</h1><p>Receitas para bons momentos</p></section><section class="pb-index"><h2>Índice</h2><ul style="list-style:none;padding:0">${sorted.map(r=>`<li><span>${escapeHtml(r.name)}</span><span>${escapeHtml(displayCategory(r.category))}</span></li>`).join("")}</ul></section>${sorted.map(page).join("")}`;
  document.body.classList.add("print-book");
  const done=()=>{document.body.classList.remove("print-book");$("printBook").innerHTML="";window.removeEventListener("afterprint",done)};
  window.addEventListener("afterprint",done);
  setTimeout(()=>window.print(),300);
};
