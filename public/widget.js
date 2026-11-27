/*
 * Max (MMK Industries AI assistant) launcher. Add to the storefront (mmk_industries/public/index.html):
 *   <script src="https://ai.mmkind.com.my/widget.js" defer></script>
 * Adds a labelled "Chat with us" button (plus a greeting bubble after a few seconds)
 * that opens the assistant in an iframe.
 */
(function () {
  if (window.__mmkChat) return;
  window.__mmkChat = true;

  var script = document.currentScript;
  var origin = new URL(script.src).origin;
  var GREETING_DELAY_MS = 4000;

  var TEXT = {
    en: { label: "Chat with us", sub: "Ask about products & prices", greet: "Hi, I'm Max! 👋 Need help choosing a welding machine or tool? Ask me anything.", close: "Close" },
    ms: { label: "Sembang dengan kami", sub: "Tanya produk & harga", greet: "Hai, saya Max! 👋 Perlukan bantuan memilih mesin kimpalan atau alatan? Tanya saja.", close: "Tutup" },
    zh: { label: "在线咨询", sub: "产品与价格查询", greet: "您好，我是 Max！👋 需要帮忙挑选焊机或工具吗？欢迎随时询问。", close: "关闭" },
  };

  function lang() {
    try {
      var l = localStorage.getItem("i18nextLng") || navigator.language || "en";
      return l.indexOf("ms") === 0 ? "ms" : l.indexOf("zh") === 0 ? "zh" : "en";
    } catch (err) {
      return "en";
    }
  }
  function seen(key, set) {
    try {
      if (set) sessionStorage.setItem(key, "1");
      return sessionStorage.getItem(key) === "1";
    } catch (err) {
      return false;
    }
  }

  var L = lang();
  var t = TEXT[L];

  var css =
    "#mmk-chat-root{position:fixed;right:20px;bottom:20px;z-index:2147483000;font-family:'IBM Plex Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}" +
    /* launcher */
    "#mmk-chat-btn{display:flex;align-items:center;gap:12px;border:0;cursor:pointer;padding:8px 20px 8px 8px;border-radius:4px;" +
    "background:linear-gradient(180deg,#022B6D,#011a45);color:#fff;border-bottom:4px solid #f59e0b;" +
    "box-shadow:0 12px 28px rgba(1,26,69,.4);transition:transform .15s,box-shadow .15s;text-align:left}" +
    "#mmk-chat-btn:hover{transform:translateY(-2px);box-shadow:0 16px 34px rgba(1,26,69,.5)}" +
    "#mmk-chat-btn .mmk-ico{position:relative;width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center;background:#f59e0b;color:#011a45;border-radius:3px}" +
    "#mmk-chat-btn .mmk-dot{position:absolute;top:-4px;right:-4px;width:12px;height:12px;border-radius:50%;background:#4ade80;border:2px solid #011a45}" +
    "#mmk-chat-btn .mmk-label{display:block;font-size:15px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;line-height:1.2}" +
    "#mmk-chat-btn .mmk-sub{display:block;font-size:11px;color:#fcd34d;margin-top:2px;letter-spacing:.02em}" +
    "#mmk-chat-btn.open{padding:8px}#mmk-chat-btn.open .mmk-text{display:none}" +
    /* greeting bubble */
    "#mmk-chat-greet{position:absolute;right:0;bottom:calc(100% + 14px);width:260px;background:#fff;color:#1f2937;border-left:4px solid #f59e0b;" +
    "box-shadow:0 12px 30px rgba(0,0,0,.2);padding:12px 32px 12px 14px;font-size:14px;line-height:1.45;cursor:pointer;" +
    "opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .25s,transform .25s}" +
    "#mmk-chat-greet.show{opacity:1;transform:none;pointer-events:auto}" +
    "#mmk-chat-greet:after{content:'';position:absolute;right:28px;bottom:-8px;border:8px solid transparent;border-bottom:0;border-top-color:#fff}" +
    "#mmk-chat-greet button{position:absolute;top:6px;right:6px;border:0;background:none;color:#9ca3af;font-size:18px;line-height:1;cursor:pointer;padding:2px 4px}" +
    "#mmk-chat-greet button:hover{color:#111827}" +
    /* chat panel */
    "#mmk-chat-frame{position:fixed;right:20px;bottom:100px;z-index:2147483001;width:410px;height:min(700px,calc(100vh - 120px));border:0;border-radius:4px;" +
    "box-shadow:0 24px 60px rgba(0,0,0,.3);background:#fff;opacity:0;transform:translateY(12px);pointer-events:none;transition:opacity .2s,transform .2s}" +
    "#mmk-chat-frame.open{opacity:1;transform:none;pointer-events:auto}" +
    "@media (max-width:640px){#mmk-chat-root{right:12px;bottom:12px}" +
    "#mmk-chat-btn{padding:6px 14px 6px 6px;gap:10px}#mmk-chat-btn .mmk-ico{width:40px;height:40px}#mmk-chat-btn .mmk-label{font-size:13px}" +
    "#mmk-chat-greet{width:min(260px,calc(100vw - 24px))}" +
    "#mmk-chat-frame{inset:0;width:100%;height:100%;border-radius:0}body.mmk-chat-open #mmk-chat-root{display:none}}" +
    "@media (prefers-reduced-motion:reduce){#mmk-chat-btn,#mmk-chat-greet,#mmk-chat-frame{transition:none}}";
  var style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  var chatIcon =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg>';
  var closeIcon =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 18 18 6M6 6l12 12"/></svg>';

  var root = document.createElement("div");
  root.id = "mmk-chat-root";

  var greet = document.createElement("div");
  greet.id = "mmk-chat-greet";
  greet.setAttribute("role", "status");
  greet.textContent = t.greet;
  var greetClose = document.createElement("button");
  greetClose.setAttribute("aria-label", t.close);
  greetClose.innerHTML = "&times;";
  greet.appendChild(greetClose);

  var btn = document.createElement("button");
  btn.id = "mmk-chat-btn";
  btn.setAttribute("aria-label", t.label);
  btn.setAttribute("aria-expanded", "false");
  function renderBtn(open) {
    btn.innerHTML =
      '<span class="mmk-ico">' + (open ? closeIcon : chatIcon + '<span class="mmk-dot"></span>') + "</span>" +
      '<span class="mmk-text"><span class="mmk-label">' + t.label + '</span><span class="mmk-sub">' + t.sub + "</span></span>";
    btn.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
  }
  renderBtn(false);

  root.appendChild(greet);
  root.appendChild(btn);

  var frame = null;
  function hideGreeting() {
    greet.classList.remove("show");
    seen("mmk-chat-greeted", true);
  }
  function toggle(open) {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.id = "mmk-chat-frame";
      frame.title = "Max, MMK Industries AI assistant";
      frame.src = origin + "/embed?lang=" + L;
      frame.allow = "clipboard-write";
      document.body.appendChild(frame);
    }
    var isOpen = open === undefined ? !frame.classList.contains("open") : open;
    frame.classList.toggle("open", isOpen);
    document.body.classList.toggle("mmk-chat-open", isOpen);
    renderBtn(isOpen);
    hideGreeting();
  }

  btn.addEventListener("click", function () {
    toggle();
  });
  greet.addEventListener("click", function () {
    toggle(true);
  });
  greetClose.addEventListener("click", function (e) {
    e.stopPropagation();
    hideGreeting();
  });
  window.addEventListener("message", function (e) {
    if (e.origin === origin && e.data && e.data.type === "mmk-chat:close") toggle(false);
  });

  function mount() {
    document.body.appendChild(root);
    // Show the greeting once per browser session.
    if (!seen("mmk-chat-greeted")) {
      setTimeout(function () {
        if (!frame || !frame.classList.contains("open")) greet.classList.add("show");
      }, GREETING_DELAY_MS);
    }
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
