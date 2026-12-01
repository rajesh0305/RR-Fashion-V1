(function(){
const cfg=window.RR_CONFIG||{};
const $=id=>document.getElementById(id);
if(!window.supabase||!cfg.SUPABASE_URL||cfg.SUPABASE_URL.includes("YOUR-PROJECT")){$("loginMsg").textContent="Configure config.js first.";return;}
const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
let products=[];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>"₹"+Number(n||0).toLocaleString("en-IN");
function note(id,t,ok){$(id).textContent=t;$(id).style.color=ok?"#187747":"#b3261e";}
async function requireAdmin(){
 const {data:{session}}=await db.auth.getSession();
 if(!session){$("login").classList.remove("hidden");$("dashboard").classList.add("hidden");return false;}
 const {data:role,error}=await db.from("user_roles").select("role").eq("user_id",session.user.id).maybeSingle();
 if(error||!role||role.role!=="admin"){await db.auth.signOut();note("loginMsg","This account is not an administrator.",false);return false;}
 $("login").classList.add("hidden");$("dashboard").classList.remove("hidden");return true;
}
async function load(){
 if(!await requireAdmin())return;
 const [o,p,m]=await Promise.all([
  db.from("orders").select("*,order_items(quantity)").order("created_at",{ascending:false}).limit(100),
  db.from("products").select("*").order("sort_order").order("id"),
  db.from("contact_messages").select("*").order("created_at",{ascending:false}).limit(100)
 ]);
 if(o.error||p.error||m.error){alert((o.error||p.error||m.error).message);return;}
 products=p.data||[];
 const orders=o.data||[], total=orders.reduce((s,x)=>s+Number(x.total_amount),0);
 $("metrics").innerHTML=[["Orders",orders.length],["Gross order value",money(total)],["Products",products.length],["New messages",(m.data||[]).filter(x=>x.status==="new").length]].map(x=>'<div class="panel"><div class="muted">'+x[0]+'</div><div class="metric">'+x[1]+'</div></div>').join("");
 $("orders").innerHTML=orders.map(x=>'<tr><td><b>'+esc(x.order_number)+'</b><br><small>'+new Date(x.created_at).toLocaleString("en-IN")+'</small></td><td>'+esc(x.customer_name)+'</td><td>'+esc(x.phone)+'<br>'+esc(x.pincode)+'</td><td>'+money(x.total_amount)+'</td><td>'+esc(x.payment_method)+'<br>'+esc(x.payment_status)+'</td><td class="status">'+esc(x.status)+'</td><td><select data-order="'+x.id+'" class="orderStatus">'+["pending_confirmation","confirmed","packed","shipped","out_for_delivery","delivered","cancelled"].map(s=>'<option '+(s===x.status?'selected':'')+'>'+s+'</option>').join("")+'</select><button data-save-order="'+x.id+'">Save</button></td></tr>').join("");
 $("products").innerHTML=products.map(p=>'<tr><td>'+p.id+'</td><td>'+esc(p.name)+'</td><td>'+money(p.price)+'</td><td>'+p.stock+'</td><td>'+p.active+'</td><td><button class="secondary" data-edit="'+p.id+'">Edit</button> <button data-toggle="'+p.id+'">'+(p.active?"Disable":"Enable")+'</button></td></tr>').join("");
 $("messages").innerHTML=(m.data||[]).map(x=>'<tr><td>'+new Date(x.created_at).toLocaleDateString("en-IN")+'</td><td>'+esc(x.name)+'<br>'+esc(x.email)+'</td><td>'+esc(x.message)+'</td><td>'+esc(x.status)+'</td><td><select data-msg="'+x.id+'"><option>new</option><option>read</option><option>replied</option><option>closed</option></select><button data-save-msg="'+x.id+'">Save</button></td></tr>').join("");
}
function clearForm(){["pid","pname","price","was","category","stock","sizes","image","description"].forEach(id=>$(id).value="");$("stock").value="10";$("sizes").value="One size";}
$("loginBtn").onclick=async()=>{const {error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)note("loginMsg",error.message,false);else await load();};
$("logout").onclick=async()=>{await db.auth.signOut();location.reload();};
$("refresh").onclick=load;$("clearProduct").onclick=clearForm;
$("saveProduct").onclick=async()=>{
 const id=$("pid").value, payload={name:$("pname").value.trim(),price:Number($("price").value),compare_at_price:Number($("was").value)||null,category:$("category").value.trim()||"footwear",stock:Number($("stock").value),sizes:$("sizes").value.split(",").map(x=>x.trim()).filter(Boolean),image_url:$("image").value.trim()||null,description:$("description").value.trim(),active:true};
 if(!payload.name||!Number.isFinite(payload.price)||payload.price<0){return note("productMsg","Enter a product name and valid price.",false);}
 const result=id?await db.from("products").update(payload).eq("id",Number(id)):await db.from("products").insert(payload);
 if(result.error)return note("productMsg",result.error.message,false);
 note("productMsg","Product saved.",true);clearForm();await load();
};
document.addEventListener("click",async e=>{
 const edit=e.target.closest("[data-edit]");if(edit){const p=products.find(x=>x.id===Number(edit.dataset.edit));if(!p)return;
 $("pid").value=p.id;$("pname").value=p.name;$("price").value=p.price;$("was").value=p.compare_at_price||"";$("category").value=p.category;$("stock").value=p.stock;$("sizes").value=(p.sizes||[]).join(", ");$("image").value=p.image_url||"";$("description").value=p.description||"";window.scrollTo(0,document.body.scrollHeight);}
 const toggle=e.target.closest("[data-toggle]");if(toggle){const p=products.find(x=>x.id===Number(toggle.dataset.toggle));const {error}=await db.from("products").update({active:!p.active}).eq("id",p.id);if(error)alert(error.message);else await load();}
 const so=e.target.closest("[data-save-order]");if(so){const status=document.querySelector('[data-order="'+so.dataset.saveOrder+'"]').value;const {error}=await db.from("orders").update({status,updated_at:new Date().toISOString()}).eq("id",so.dataset.saveOrder);if(error)alert(error.message);else await load();}
 const sm=e.target.closest("[data-save-msg]");if(sm){const status=document.querySelector('[data-msg="'+sm.dataset.saveMsg+'"]').value;const {error}=await db.from("contact_messages").update({status}).eq("id",sm.dataset.saveMsg);if(error)alert(error.message);else await load();}
});
db.auth.onAuthStateChange(()=>{load()});load();
})();