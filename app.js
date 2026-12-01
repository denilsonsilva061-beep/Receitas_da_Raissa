const $ = id => document.getElementById(id);
const categories = ["Salgados","Entradas","Prato principal","Sobremesas","Outras"];
const displayCategory = value => value === "Doces" ? "Sobremesas" : (value || "Outras");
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
  const filtered=recipes.filter(r=>(currentFilter==="Todas"||(currentFilter==="Favoritas"?r.favorite:displayCategory(r.category)===currentFilter)) &&
    (!q||r.name.toLowerCase().includes(q)||String(r.ingredients).toLowerCase().includes(q)));
  $("welcomeTitle").textContent=currentFilter==="Todas"?"Todas as receitas":currentFilter;
  $("sectionTitle").textContent=currentFilter==="Todas"?"Todas as receitas":currentFilter;
  $("recipeCount").textContent=`${filtered.length} ${filtered.length===1?"receita guardada":"receitas guardadas"}`;
  $("recipeGrid").innerHTML=filtered.map(r=>`<article class="recipe-card" data-id="${r.id}">
    <div class="recipe-image">${r.photo_url?`<img src="${escapeHtml(r.photo_url)}" alt="">`:"✳"}</div>
    <div class="recipe-info"><div class="recipe-meta">${escapeHtml(displayCategory(r.category))}</div><h3>${escapeHtml(r.name)}</h3><p>${r.prep_time?`◷ ${escapeHtml(r.prep_time)}`:"Uma receita especial"}</p></div></article>`).join("");
  document.querySelectorAll(".recipe-image img").forEach(img => img.addEventListener("error", () => { img.parentElement.textContent = "Foto indisponível"; }));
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
let selectedPhotoFile = null;
$("recipePhotoFile").addEventListener("change", e => {
  selectedPhotoFile = e.target.files?.[0] || null;
  const preview = $("photoPreview");
  if (selectedPhotoFile) {
    if (!selectedPhotoFile.type.startsWith("image/")) { selectedPhotoFile=null; e.target.value=""; $("photoStatus").textContent="Selecione um arquivo de imagem."; return; }
    preview.src = URL.createObjectURL(selectedPhotoFile); preview.classList.remove("hidden");
    $("photoStatus").textContent = "Foto selecionada. Ela será enviada ao armazenamento do Supabase ao salvar.";
    $("recipePhoto").value = "";
  } else { preview.classList.add("hidden"); preview.removeAttribute("src"); $("photoStatus").textContent=""; }
});

function openForm(r=null){
  $("recipeForm").reset(); selectedPhotoFile=null; $("photoPreview").classList.add("hidden"); $("photoPreview").removeAttribute("src"); $("photoStatus").textContent=""; $("formMessage").textContent="";$("recipeId").value=r?.id||"";
  $("dialogTitle").textContent=r?"Editar receita":"Nova receita";
  if(r){$("recipeName").value=r.name||"";$("recipeCategory").value=displayCategory(r.category);$("recipeTime").value=r.prep_time||"";$("recipePhoto").value=r.photo_url||"";$("recipeIngredients").value=r.ingredients||"";$("recipeSteps").value=r.steps||"";$("recipeNotes").value=r.notes||"";}
  $("recipeDialog").showModal();
}
$("addBtn").onclick=()=>openForm();$("emptyAddBtn").onclick=()=>openForm();
$("closeDialog").onclick=$("cancelDialog").onclick=()=>$("recipeDialog").close();
$("recipeForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!supabaseClient)return;
  const id=$("recipeId").value;
  let photoUrl = $("recipePhoto").value.trim() || null;
  if (photoUrl && !/^https?:\/\//i.test(photoUrl)) { $("formMessage").textContent="Informe um endereço de imagem iniciado por https:// ou http://."; return; }
  if (selectedPhotoFile) {
    const ext = (selectedPhotoFile.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${(await supabaseClient.auth.getUser()).data.user.id}/${crypto.randomUUID()}.${ext}`;
    const {error: uploadError} = await supabaseClient.storage.from("recipe-photos").upload(path, selectedPhotoFile, { upsert: false, contentType: selectedPhotoFile.type });
    if (uploadError) { $("formMessage").textContent="Não foi possível enviar a foto. Confira se criou o bucket recipe-photos e executou as políticas do SQL."; return; }
    photoUrl = supabaseClient.storage.from("recipe-photos").getPublicUrl(path).data.publicUrl;
  }
  const payload={name:$("recipeName").value.trim(),category:$("recipeCategory").value,prep_time:$("recipeTime").value.trim(),photo_url:photoUrl,ingredients:$("recipeIngredients").value.trim(),steps:$("recipeSteps").value.trim(),notes:$("recipeNotes").value.trim()};
  const result=id?await supabaseClient.from("recipes").update(payload).eq("id",id):await supabaseClient.from("recipes").insert(payload);
  if(result.error){$("formMessage").textContent="Não foi possível salvar. Verifique a configuração do banco.";return;}
  $("recipeDialog").close();notify(id?"Receita atualizada!":"Receita salva no seu livro!");await loadRecipes();
});
function openDetail(id){
  const r=recipes.find(x=>String(x.id)===String(id));if(!r)return;currentRecipe=r;
  $("detailContent").innerHTML=`${r.photo_url?`<img class="detail-photo" src="${escapeHtml(r.photo_url)}" alt="">`:""}<div class="recipe-meta">${escapeHtml(displayCategory(r.category))} ${r.prep_time?` · ${escapeHtml(r.prep_time)}`:""}</div><h2>${escapeHtml(r.name)}</h2><h3>Ingredientes</h3><ul>${String(r.ingredients||"").split("\n").map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul><h3>Modo de preparo</h3><p>${escapeHtml(r.steps||"").replace(/\n/g,"<br>")}</p>${r.notes?`<h3>Observações</h3><p>${escapeHtml(r.notes)}</p>`:""}<div class="detail-actions"><button class="share-recipe" id="shareRecipeBtn">☘ Compartilhar receita</button><button class="secondary" id="favoriteBtn">${r.favorite?"♥ Remover dos favoritos":"♡ Adicionar aos favoritos"}</button><button class="secondary" id="editBtn">Editar</button><button class="secondary" id="deleteBtn">Excluir</button></div>`;
  const detailImg = $("detailContent").querySelector(".detail-photo");
  if (detailImg) detailImg.addEventListener("error", () => { detailImg.replaceWith(Object.assign(document.createElement("p"), {textContent:"Não foi possível carregar esta foto. Use um link direto ou envie a imagem pela galeria."})); });
  $("detailDialog").showModal();
  $("shareRecipeBtn").onclick=()=>shareRecipe(r);
  $("favoriteBtn").onclick=async()=>{const {error}=await supabaseClient.from("recipes").update({favorite:!r.favorite}).eq("id",r.id);if(!error){$("detailDialog").close();await loadRecipes();notify("Favoritos atualizados!")}};
  $("editBtn").onclick=()=>{$("detailDialog").close();openForm(r)};
  $("deleteBtn").onclick=async()=>{if(!confirm("Deseja excluir esta receita?"))return;const {error}=await supabaseClient.from("recipes").delete().eq("id",r.id);if(!error){$("detailDialog").close();await loadRecipes();notify("Receita excluída.")}};
}

async function shareRecipe(r){
  const category = displayCategory(r.category);
  const lines = [
    `🍽️ ${r.name}`,
    category ? `Categoria: ${category}` : "",
    r.prep_time ? `Tempo de preparo: ${r.prep_time}` : "",
    "",
    "🧾 INGREDIENTES",
    r.ingredients || "",
    "",
    "👩‍🍳 MODO DE PREPARO",
    r.steps || "",
    r.notes ? `\n💡 OBSERVAÇÕES\n${r.notes}` : "",
    r.photo_url ? `\n📷 Foto da receita: ${r.photo_url}` : "",
    "",
    "Compartilhado pelo Minhas Receitas."
  ].filter(Boolean).join("\n");

  // O compartilhamento nativo permite escolher WhatsApp e o contato no Android.
  try {
    if (r.photo_url && navigator.share && navigator.canShare) {
      const response = await fetch(r.photo_url);
      if (!response.ok) throw new Error("Não foi possível baixar a foto.");
      const blob = await response.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg","jpg");
      const file = new File([blob], `foto-${(r.name || "receita").toLowerCase().replace(/[^a-z0-9]+/g,"-")}.${ext}`, {type:blob.type || "image/jpeg"});
      if (navigator.canShare({files:[file]})) {
        await navigator.share({title:r.name, text:lines, files:[file]});
        return;
      }
    } else if (navigator.share) {
      await navigator.share({title:r.name, text:lines});
      return;
    }
  } catch (error) {
    if (error && error.name === "AbortError") return;
    console.warn("Compartilhamento nativo indisponível; usando WhatsApp por link.", error);
  }

  // Fallback: abre WhatsApp com a receita e o link público da foto.
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(lines)}`;
  window.open(whatsappUrl, "_blank", "noopener,noreferrer");
}

$("closeDetail").onclick=()=>$("detailDialog").close();
