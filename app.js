/* SubHub — публичная страница: форма заявки и «Мои заявки». */
(function () {
  "use strict";

  var S = window.SubHub;
  if (!S) return;

  var $ = function (id) { return document.getElementById(id); };

  var form = $("requestForm");
  var fName = $("fName");
  var fContact = $("fContact");
  var fSub = $("fSub");
  var fType = $("fType");
  var fValue = $("fValue");
  var fComment = $("fComment");
  var fSubHint = $("fSubHint");
  var fValueHint = $("fValueHint");
  var fPreview = $("fPreview");
  var formMsg = $("formMsg");
  var myList = $("myList");
  var myEmpty = $("myEmpty");

  var TYPE_HINT = {
    A: "Для A укажите IPv4, например 185.12.34.56.",
    AAAA: "Для AAAA укажите IPv6, например 2a02:6b8::1.",
    CNAME: "Для CNAME укажите домен-цель, например target.example.com.",
    TXT: "Для TXT укажите текст записи, например v=spf1 -all."
  };
  var TYPE_PLACEHOLDER = {
    A: "185.12.34.56",
    AAAA: "2a02:6b8::1",
    CNAME: "target.example.com",
    TXT: "v=spf1 -all"
  };

  var SUB_HINT_NEUTRAL = "2–30 символов: латиница, цифры и дефис; не начинается и не заканчивается дефисом.";

  /* ——— Вспомогательное ——— */

  function cleanSub(raw) {
    var s = S.normalizeSub(raw);
    s = s.replace(/^[.\s]+/, "").replace(/[.\s]+$/, "");
    var suffix = "." + S.DOMAIN;
    if (s.slice(-suffix.length) === suffix) s = s.slice(0, -suffix.length);
    if (s === S.DOMAIN) s = "";
    return s;
  }

  function showMsg(text, kind) {
    formMsg.textContent = text;
    formMsg.className = "form-msg show " + (kind || "error");
  }

  function hideMsg() {
    formMsg.className = "form-msg";
    formMsg.textContent = "";
  }

  function setSubHint(text, kind) {
    fSubHint.textContent = text;
    fSubHint.className = "hint" + (kind ? " is-" + kind : "");
  }

  function typeMeta() {
    var type = fType.value;
    fValue.placeholder = TYPE_PLACEHOLDER[type] || "";
    fValueHint.textContent = TYPE_HINT[type] || "";
    fValueHint.className = "hint";
  }

  function updatePreview() {
    var sub = cleanSub(fSub.value);
    var value = String(fValue.value || "").trim();
    if (!sub && !value) {
      fPreview.innerHTML = '<span class="muted">Заполните имя и значение — здесь появится DNS-запись.</span>';
      return;
    }
    var shownSub = sub || "имя";
    var shownVal = value || "значение";
    fPreview.innerHTML = S.esc(shownSub + "." + S.DOMAIN + ".  3600  IN  " + fType.value + "  " + shownVal);
  }

  function checkSubLive() {
    var sub = cleanSub(fSub.value);
    if (!sub) {
      setSubHint(SUB_HINT_NEUTRAL, "");
      return;
    }
    if (!S.validSubdomain(sub)) {
      setSubHint("Недопустимое имя: 2–30 символов, латиница/цифры/дефис, без дефиса по краям.", "bad");
      return;
    }
    if (S.isReserved(sub)) {
      setSubHint("Это имя зарезервировано администратором зоны.", "bad");
      return;
    }
    if (S.subdomainTaken(sub, S.loadRequests())) {
      setSubHint("Это имя уже занято. Попробуйте другое.", "bad");
      return;
    }
    setSubHint("Свободно — можно отправлять заявку.", "good");
  }

  /* ——— Отправка ——— */

  function submit(e) {
    e.preventDefault();
    hideMsg();

    var name = String(fName.value || "").trim();
    var contact = String(fContact.value || "").trim();
    var sub = cleanSub(fSub.value);
    var type = fType.value;
    var value = String(fValue.value || "").trim();
    var comment = String(fComment.value || "").trim();

    if (name.length < 2) {
      showMsg("Укажите имя (минимум 2 символа).");
      fName.focus();
      return;
    }
    if (contact.length < 3) {
      showMsg("Укажите телефон или контакт для связи.");
      fContact.focus();
      return;
    }
    if (!S.validSubdomain(sub)) {
      showMsg("Поддомен: 2–30 символов, латиница, цифры и дефис, без дефиса по краям.");
      fSub.focus();
      return;
    }
    if (S.isReserved(sub)) {
      showMsg("Это имя зарезервировано. Выберите другое.");
      fSub.focus();
      return;
    }

    var list = S.loadRequests();
    if (S.subdomainTaken(sub, list)) {
      showMsg("Этот поддомен уже занят. Выберите другое имя.");
      fSub.focus();
      return;
    }

    var v = S.validateValue(type, value);
    if (!v.ok) {
      showMsg(v.error);
      fValue.focus();
      return;
    }

    var now = new Date().toISOString();
    var req = {
      id: S.uid(),
      name: name,
      contact: contact,
      subdomain: sub,
      domain: S.fullDomain(sub),
      type: type,
      value: value,
      comment: comment,
      status: "new",
      createdAt: now,
      updatedAt: now,
      history: [{ status: "new", at: now }]
    };

    list.push(req);
    if (!S.saveRequests(list)) {
      showMsg("Не удалось сохранить заявку: хранилище браузера недоступно.");
      return;
    }
    S.addMyId(req.id);

    form.reset();
    fType.value = "A";
    typeMeta();
    setSubHint(SUB_HINT_NEUTRAL, "");
    updatePreview();
    showMsg("Заявка на " + req.domain + " отправлена. Ищите её в разделе «Мои заявки» ниже.", "success");
    renderMine();
    var mine = document.getElementById("mine");
    if (mine) mine.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ——— Мои заявки ——— */

  function statusLabel(st) { return S.STATUS[st] || st || "—"; }

  function renderMine() {
    if (!myList || !myEmpty) return;
    var ids = S.loadMyIds().map(String);
    var all = S.loadRequests();
    var mine = all.filter(function (r) { return r && ids.indexOf(String(r.id)) !== -1; });
    mine.sort(function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });

    if (!mine.length) {
      myList.innerHTML = "";
      myEmpty.classList.remove("hidden");
      return;
    }
    myEmpty.classList.add("hidden");

    myList.innerHTML = mine.map(function (r) {
      var st = String(r.status || "new");
      var record = S.dnsPreview(r);
      return '' +
        '<article class="req-card" data-id="' + S.esc(r.id) + '">' +
          '<div class="req-top">' +
            '<div>' +
              '<div class="req-domain">' + S.esc(r.subdomain) + '<span class="zone">.' + S.esc(S.DOMAIN) + '</span></div>' +
              '<div class="req-meta">Создана ' + S.esc(S.formatDate(r.createdAt)) + '</div>' +
            '</div>' +
            '<span class="status status-' + S.esc(st) + '">' + S.esc(statusLabel(st)) + '</span>' +
          '</div>' +
          '<div class="req-body">' +
            field("Тип записи", r.type, false) +
            field("Значение", r.value, true) +
            field("DNS-запись", record, true) +
            field("Контакт", r.contact, false) +
          '</div>' +
          (r.comment ? field("Комментарий", r.comment, false) : "") +
          '<div class="req-actions">' +
            '<button class="btn btn-soft btn-sm" type="button" data-copy="' + S.esc(r.id) + '">Скопировать запись</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-delete="' + S.esc(r.id) + '">Удалить заявку</button>' +
          '</div>' +
        '</article>';
    }).join("");
  }

  function field(key, value, mono) {
    return '<div class="req-field">' +
      '<div class="k">' + S.esc(key) + '</div>' +
      '<div class="v' + (mono ? " mono" : "") + '">' + S.esc(value) + '</div>' +
    '</div>';
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        resolve();
      } catch (err) { reject(err); }
    });
  }

  function flash(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    btn.disabled = true;
    setTimeout(function () {
      btn.textContent = old;
      btn.disabled = false;
    }, 1400);
  }

  if (myList) {
    myList.addEventListener("click", function (e) {
      var copyBtn = e.target.closest("[data-copy]");
      if (copyBtn) {
        var id = copyBtn.getAttribute("data-copy");
        var req = S.loadRequests().filter(function (r) { return String(r.id) === String(id); })[0];
        if (!req) return;
        copyText(S.dnsPreview(req)).then(function () {
          flash(copyBtn, "Скопировано ✓");
        }).catch(function () {
          flash(copyBtn, "Не удалось");
        });
        return;
      }

      var delBtn = e.target.closest("[data-delete]");
      if (delBtn) {
        var did = delBtn.getAttribute("data-delete");
        var list = S.loadRequests();
        var target = list.filter(function (r) { return String(r.id) === String(did); })[0];
        if (!target) return;
        var label = target.subdomain + "." + S.DOMAIN;
        if (!confirm("Удалить заявку " + label + " из этого браузера?")) return;
        var next = list.filter(function (r) { return String(r.id) !== String(did); });
        S.saveRequests(next);
        S.removeMyId(did);
        renderMine();
      }
    });
  }

  /* ——— Инициализация ——— */

  var labels = document.querySelectorAll("[data-domain]");
  for (var i = 0; i < labels.length; i++) labels[i].textContent = S.DOMAIN;

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  if (form) {
    form.addEventListener("submit", submit);
    fSub.addEventListener("input", function () { checkSubLive(); updatePreview(); });
    fValue.addEventListener("input", updatePreview);
    fType.addEventListener("change", function () { typeMeta(); updatePreview(); });
    fName.addEventListener("input", hideMsg);
    fContact.addEventListener("input", hideMsg);
    fComment.addEventListener("input", hideMsg);
    typeMeta();
    updatePreview();
    checkSubLive();
    renderMine();
  }
})();
