/* RR Fashion Supabase adapter.
   Works with the existing single-file GitHub Pages frontend. */
(function () {
  "use strict";
  const cfg = window.RR_CONFIG || {};
  const ready = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE"));
  if (!window.supabase || !ready) {
    console.warn("RR Fashion: configure config.js and load Supabase JS CDN.");
    window.rrBackendReady = Promise.resolve(false);
    window.rrRender = function () { if (typeof render === "function") render(); };
    window.addEventListener("hashchange", window.rrRender);
    window.rrRender();
    return;
  }

  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.rrSupabase = db;
  const $ = (id) => document.getElementById(id);
  const msg = (id, text, ok) => {
    const el = $(id);
    if (!el) return;
    el.className = "msg " + (ok ? "ok" : "err");
    el.textContent = text;
  };
  const money = n => "₹" + Number(n || 0).toLocaleString("en-IN");
  const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const cartLines = () => (window.cart || []).map(line => ({
    product_id: Number(line.id), quantity: Number(line.q),
    size: String(line.size || ""), color: String(line.color || "")
  }));

  async function syncSession() {
    const { data: { session } } = await db.auth.getSession();
    if (session) {
      const meta = session.user.user_metadata || {};
      window.user = { id: session.user.id, name: meta.full_name || session.user.email.split("@")[0], email: session.user.email };
      const { data: profile } = await db.from("profiles").select("full_name").eq("id", session.user.id).maybeSingle();
      if (profile && profile.full_name) window.user.name = profile.full_name;
    } else {
      window.user = null;
    }
    try { if (typeof count === "function") count(); } catch (_) {}
  }

  async function loadProducts() {
    const { data, error } = await db.from("products")
      .select("id,name,price,compare_at_price,color,sizes,description,category,shape,rating,stock,image_url,active")
      .eq("active", true).order("sort_order", { ascending: true }).order("id");
    if (error) throw error;
    if (data && data.length) {
      window.PRODUCTS = data.map(p => ({
        id: Number(p.id), name: p.name, price: Number(p.price),
        was: Number(p.compare_at_price || p.price), color: p.color || "#8a5a2b",
        sizes: p.sizes || ["One size"], desc: p.description || "",
        cat: p.category || "footwear", shape: Number(p.shape || 7),
        r: Number(p.rating || 4.3), stock: Number(p.stock || 0),
        image_url: p.image_url || ""
      }));
    }
  }

  async function loadMyOrders() {
    const { data, error } = await db.from("orders")
      .select("id,order_number,status,total_amount,created_at,order_items(quantity)")
      .order("created_at", { ascending: false });
    if (error) { console.warn(error.message); return; }
    window.orders = (data || []).map(o => ({
      no: o.order_number, total: Number(o.total_amount),
      date: new Date(o.created_at).toLocaleDateString("en-IN"),
      n: (o.order_items || []).reduce((s, x) => s + x.quantity, 0),
      status: o.status
    }));
  }

  const originalRender = window.render;
  window.rrRender = function () {
    if (typeof originalRender === "function") originalRender();
    // Inject real image URLs into the existing artwork area when available.
    document.querySelectorAll(".prod").forEach((card, i) => {
      const p = window.PRODUCTS[i];
      if (!p || !p.image_url) return;
      const swatch = card.querySelector(".swatch");
      if (swatch) swatch.innerHTML = '<img src="' + escapeHtml(p.image_url) +
        '" alt="' + escapeHtml(p.name) + '" loading="lazy" style="width:100%;height:100%;object-fit:cover">';
    });
  };
  window.addEventListener("hashchange", window.rrRender);

  async function refreshAfterAuth() {
    await syncSession();
    if (window.user) await loadMyOrders();
    window.rrRender();
  }

  // Capturing listeners replace demo-only localStorage handlers without changing
  // the original visual design or navigation.
  document.addEventListener("click", async function (event) {
    const target = event.target.closest("button");
    if (!target) return;

    if (target.id === "lgo") {
      event.preventDefault(); event.stopImmediatePropagation();
      const email = $("le")?.value.trim(), password = $("lp")?.value || "";
      if (!email || !password) return msg("lm", "Enter your email and password.", false);
      target.disabled = true;
      const { error } = await db.auth.signInWithPassword({ email, password });
      target.disabled = false;
      if (error) return msg("lm", error.message, false);
      await refreshAfterAuth(); location.hash = "#account";
    }

    if (target.id === "rgo") {
      event.preventDefault(); event.stopImmediatePropagation();
      const name = $("rn")?.value.trim(), email = $("re")?.value.trim(), password = $("rp")?.value || "";
      if (!name || !email || password.length < 8) return msg("rm", "Enter your name, a valid email and a password of at least 8 characters.", false);
      target.disabled = true;
      const { data, error } = await db.auth.signUp({
        email, password, options: { data: { full_name: name } }
      });
      target.disabled = false;
      if (error) return msg("rm", error.message, false);
      if (!data.session) return msg("rm", "Account created. Check your email to confirm it, then log in.", true);
      await refreshAfterAuth(); location.hash = "#account";
    }

    if (target.id === "out") {
      event.preventDefault(); event.stopImmediatePropagation();
      const { error } = await db.auth.signOut();
      if (error) return alert(error.message);
      window.user = null; window.orders = []; await refreshAfterAuth(); location.hash = "#shop";
    }

    if (target.id === "place") {
      event.preventDefault(); event.stopImmediatePropagation();
      const name = $("nm")?.value.trim(), phone = $("ph")?.value.replace(/\D/g, "");
      const address = $("ad")?.value.trim(), pincode = $("pin")?.value.trim();
      const payment = $("pay")?.value;
      if (!name || !address) return msg("comsg", "Enter your name and delivery address.", false);
      if (!phone || phone.length !== 10) return msg("comsg", "Enter a valid 10-digit phone number.", false);
      if (!/^\d{6}$/.test(pincode)) return msg("comsg", "Enter a valid 6-digit PIN code.", false);
      if (!["Cash on delivery", "UPI"].includes(payment)) return msg("comsg", "Choose Cash on Delivery or UPI.", false);
      if (!window.cart || !window.cart.length) return msg("comsg", "Your cart is empty.", false);
      target.disabled = true; target.textContent = "Placing order…";
      const { data, error } = await db.rpc("place_order", {
        p_customer_name: name, p_phone: phone, p_address: address,
        p_pincode: pincode, p_payment_method: payment,
        p_items: cartLines()
      });
      target.disabled = false; target.textContent = "Place order";
      if (error) return msg("comsg", error.message, false);
      const order = Array.isArray(data) ? data[0] : data;
      window.cart = []; window.coupon = null;
      try { localStorage.setItem("rr-cart", "[]"); } catch (_) {}
      await loadMyOrders();
      const orderNo = order.order_number || order[0]?.order_number;
      const total = Number(order.total_amount || order[0]?.total_amount || 0);
      const upi = cfg.UPI_ID && !cfg.UPI_ID.includes("YOUR-UPI")
        ? 'upi://pay?pa=' + encodeURIComponent(cfg.UPI_ID) + '&pn=' + encodeURIComponent(cfg.STORE_NAME || "RR Fashion") +
          '&am=' + encodeURIComponent(total.toFixed(2)) + '&cu=INR&tn=' + encodeURIComponent("Order " + orderNo)
        : "";
      const paymentHtml = payment === "UPI"
        ? '<p>UPI payment is awaiting verification. Pay to the store UPI ID shown below and share the UPI transaction reference on WhatsApp.</p>' +
          (upi ? '<p><strong>UPI ID:</strong> ' + escapeHtml(cfg.UPI_ID) + '</p><a class="btn" href="' + escapeHtml(upi) + '">Open UPI app</a>' : '<p>Store UPI ID has not been configured yet. Contact the shop before paying.</p>')
        : '<p>Pay in cash when your order is delivered.</p>';
      $("app").innerHTML = '<div class="panel" style="text-align:center;max-width:620px;margin:auto"><h1>Order received!</h1><p>Thank you, ' +
        escapeHtml(name) + '. Your order number is <strong>' + escapeHtml(orderNo) + '</strong>.</p><h2>' + money(total) +
        '</h2><p>Order status: Pending confirmation</p>' + paymentHtml +
        '<p><a target="_blank" rel="noopener" href="https://wa.me/' + escapeHtml(cfg.WHATSAPP_NUMBER || "918368568776") +
        '?text=' + encodeURIComponent("Hello RR Fashion, my order " + orderNo + ".") + '">Contact us on WhatsApp</a></p><a class="btn" href="#orders">My orders</a></div>';
      window.scrollTo(0, 0);
    }

    if (target.id === "tgo") {
      event.preventDefault(); event.stopImmediatePropagation();
      const orderNo = $("tn")?.value.trim().toUpperCase();
      const phone = prompt("Enter the 10-digit phone number used for this order:");
      if (!orderNo || !phone) return;
      const { data, error } = await db.rpc("track_order", { p_order_number: orderNo, p_phone: phone.replace(/\D/g, "") });
      if (error || !data || !data.length) return msg("tres", "Order not found. Check the order number and phone number.", false);
      const o = data[0];
      const result = $("tres");
      result.className = "msg ok";
      result.textContent = "Order " + o.order_number + " · " + o.status.replaceAll("_", " ") +
        " · Payment: " + o.payment_status.replaceAll("_", " ") + " · Total: " + money(o.total_amount);
    }

    if (target.id === "send") {
      event.preventDefault(); event.stopImmediatePropagation();
      const name = $("cn")?.value.trim(), email = $("ce")?.value.trim(), message = $("cm")?.value.trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email || "") || !message) return msg("cmsg", "Fill in your name, a valid email and a message.", false);
      const { error } = await db.from("contact_messages").insert({ name, email, message });
      if (error) return msg("cmsg", error.message, false);
      msg("cmsg", "Thank you. Your message has been sent to RR Fashion.", true);
      $("cn").value = ""; $("ce").value = ""; $("cm").value = "";
    }
  }, true);

  window.rrBackendReady = (async function () {
    try {
      await syncSession();
      await loadProducts();
      if (window.user) await loadMyOrders();
      window.rrRender();
      db.auth.onAuthStateChange(async () => {
        await syncSession();
        if (window.user) await loadMyOrders();
        window.rrRender();
      });
      console.info("RR Fashion connected to Supabase.");
      return true;
    } catch (error) {
      console.error("RR Fashion backend:", error);
      const app = $("app");
      if (app) app.insertAdjacentHTML("afterbegin",
        '<p class="msg warn">Backend connection issue: ' + escapeHtml(error.message) + '. Check config.js and run supabase/schema.sql.</p>');
      window.rrRender();
      return false;
    }
  })();
})();