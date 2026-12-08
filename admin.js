/* SubHub — демо-админка: вход, список заявок, статусы, поиск, импорт/экспорт. */
(function () {
  "use strict";

  var S = window.SubHub;
  if (!S) return;

  var $ = function (id) { return document.getElementById(id); };

  var loginView = $("loginView");
  var panelView = $("panelView");
  var loginForm = $("loginForm");
  var loginUser = $("loginUser");
  var loginPass = $("loginPass");
  var loginError = $("loginError");
  var logoutBtn = $("logoutBtn");
  var adminSearch = $("adminSearch");
  var exportBtn = $("exportBtn");
  var importFile = $("importFile");
  var clearBtn = $("clearBtn");
  var filters = $("filters");
  var adminList = $("adminList");
  var adminEmpty = $("adminEmpty");

  var currentFilter = "";
  var query = "";

  var ACTION_LABEL = {
    new: "Вернуть в новые",
    processing: "В обработке",
    done: "Готово",
    rejected: "Отклонить"
  };
  var ACTION_CLASS = {
    new: "btn-ghost",
    processing: "btn-ghost",
    done: "btn-soft",
    rejected: "btn-danger"
  };

  /* ——— Утилиты ——— */

  function esc(v) { return S.esc(v); }

  function statusLabel(st) { return S.STATUS[st] || st || "—"; }

  function showLoginError(text) {
    loginError.textContent = text;
    loginError.className = "form-msg show error";
  }

  function hideLoginError() {
    loginError.className = "form-msg";
    loginError.textContent = "";
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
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
      } catch (e) { reject(e); }
    });
  }

  function flash(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    btn.disabled = true;
    setTimeout(function () { btn.textContent = old; btn.disabled = false; }, 1400);
  }

  /* ——— Вход/выход ——— */

  function showPanel() {
    loginView.classList.add("hidden");
    panelView.classList.remove("hidden");
    render();
    if (adminSearch) adminSearch.focus();
  }

  function showLogin() {
    panelView.classList.add("hidden");
    loginView.classList.remove("hidden");
    if (loginPass) loginPass.value = "";
    if (loginUser) loginUser.focus();
  }

  if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      hideLoginError();
      var user = String(loginUser.value || "").trim();
      var pass = String(loginPass.value || "");
      if (user === S.ADMIN_USER && pass === S.ADMIN_PASS) {
        S.setAuthed(true);
        showPanel();
      } else {
        showLoginError("Неверный логин или пароль.");
        loginPass.value = "";
        loginPass.focus();
      }
    });
    loginUser.addEventListener("input", hideLoginError);
    loginPass.addEventListener("input", hideLoginError);
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      S.setAuthed(false);
      currentFilter = "";
      query = "";
      if (adminSearch) adminSearch.value = "";
      setActiveChip("");
      showLogin();
    });
  }

  /* ——— Статистика ——— */

  function renderStats(all) {
    var counts = { new: 0, processing: 0, done: 0, rejected: 0 };
    all.forEach(function (r) {
      if (!r) return;
      var st = String(r.status || "new");
      if (counts[st] == null) counts[st] = 0;
      counts[st]++;
    });
    setText("statTotal", all.length);
    setText("statNew", counts.new || 0);
    setText("statProcessing", counts.processing || 0);
    setText("statDone", counts.done || 0);
    setText("statRejected", counts.rejected || 0);
  }

  function setText(id, value) {
    var el = $(id);
    if (el) el.textContent = String(value);
  }

  /* ——— Список ——— */

  function matches(r) {
    if (!r) return false;
    if (currentFilter && String(r.status || "new") !== currentFilter) return false;
    if (!query) return true;
    var q = query.toLowerCase();
    var hay = [
      r.name, r.contact, r.subdomain, r.domain, r.type, r.value, r.comment,
      statusLabel(r.status)
    ].join(" ").toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  function field(key, value, mono) {
    return '<div class="req-field">' +
      '<div class="k">' + esc(key) + '</div>' +
      '<div class="v' + (mono ? " mono" : "") + '">' + esc(value) + '</div>' +
    '</div>';
  }

  function render() {
    var all = S.loadRequests();
    renderStats(all);

    var list = all.filter(matches);
    list.sort(function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });

    if (!list.length) {
      adminList.innerHTML = "";
      adminEmpty.classList.remove("hidden");
      if (query) {
        adminEmpty.innerHTML = '<b>Ничего не найдено</b>По запросу «' + esc(query) + '» заявок нет.';
      } else if (currentFilter) {
        adminEmpty.innerHTML = '<b>Нет заявок со статусом «' + esc(statusLabel(currentFilter)) + '»</b>Смените фильтр или дождитесь новых заявок.';
      } else {
        adminEmpty.innerHTML = '<b>Заявок нет</b>Новые заявки с публичной страницы появятся здесь.';
      }
      return;
    }
    adminEmpty.classList.add("hidden");

    adminList.innerHTML = list.map(function (r) {
      var st = String(r.status || "new");
      var actions = "";

      ["new", "processing", "done", "rejected"].forEach(function (target) {
        if (target === st) return;
        actions += '<button class="btn ' + ACTION_CLASS[target] + ' btn-sm" type="button" ' +
          'data-set="' + target + '" data-id="' + esc(r.id) + '">' + esc(ACTION_LABEL[target]) + '</button>';
      });

      return '' +
        '<article class="req-card" data-id="' + esc(r.id) + '">' +
          '<div class="req-top">' +
            '<div>' +
              '<div class="req-domain">' + esc(r.subdomain) + '<span class="zone">.' + esc(S.DOMAIN) + '</span></div>' +
              '<div class="req-meta">' +
                '<span title="' + esc(r.id) + '">#' + esc(String(r.id).slice(-6)) + '</span>' +
                ' · создана ' + esc(S.formatDate(r.createdAt)) +
                (r.updatedAt && r.updatedAt !== r.createdAt ? ' · обновлена ' + esc(S.formatDate(r.updatedAt)) : '') +
              '</div>' +
            '</div>' +
            '<span class="status status-' + esc(st) + '">' + esc(statusLabel(st)) + '</span>' +
          '</div>' +
          '<div class="req-body">' +
            field("Заявитель", r.name, false) +
            field("Контакт", r.contact, false) +
            field("Тип записи", r.type, false) +
            field("Значение", r.value, true) +
            field("DNS-запись", S.dnsPreview(r), true) +
          '</div>' +
          (r.comment ? field("Комментарий", r.comment, false) : "") +
          '<div class="req-actions">' +
            actions +
            '<button class="btn btn-ghost btn-sm" type="button" data-copy="' + esc(r.id) + '">Скопировать запись</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-del="' + esc(r.id) + '">Удалить</button>' +
          '</div>' +
        '</article>';
    }).join("");
  }

  function setActiveChip(value) {
    if (!filters) return;
    var chips = filters.querySelectorAll("[data-filter]");
    for (var i = 0; i < chips.length; i++) {
      var isActive = chips[i].getAttribute("data-filter") === value;
      chips[i].classList.toggle("is-active", isActive);
    }
  }

  function setStatus(id, status) {
    var list = S.loadRequests();
    var req = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].id) === String(id)) { req = list[i]; break; }
    }
    if (!req || req.status === status) return;
    var now = new Date().toISOString();
    req.status = status;
    req.updatedAt = now;
    if (!Array.isArray(req.history)) req.history = [];
    req.history.push({ status: status, at: now });
    S.saveRequests(list);
    render();
  }

  function deleteRequest(id) {
    var list = S.loadRequests();
    var req = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].id) === String(id)) { req = list[i]; break; }
    }
    if (!req) return;
    var label = req.subdomain + "." + S.DOMAIN;
    if (!confirm("Удалить заявку " + label + "?")) return;
    S.saveRequests(list.filter(function (r) { return !r || String(r.id) !== String(id); }));
    S.removeMyId(id);
    render();
  }

  if (adminList) {
    adminList.addEventListener("click", function (e) {
      var setBtn = e.target.closest("[data-set]");
      if (setBtn) {
        setStatus(setBtn.getAttribute("data-id"), setBtn.getAttribute("data-set"));
        return;
      }
      var delBtn = e.target.closest("[data-del]");
      if (delBtn) {
        deleteRequest(delBtn.getAttribute("data-del"));
        return;
      }
      var copyBtn = e.target.closest("[data-copy]");
      if (copyBtn) {
        var id = copyBtn.getAttribute("data-copy");
        var req = S.loadRequests().filter(function (r) { return r && String(r.id) === String(id); })[0];
        if (!req) return;
        copyText(S.dnsPreview(req)).then(function () {
          flash(copyBtn, "Скопировано ✓");
        }).catch(function () {
          flash(copyBtn, "Не удалось");
        });
      }
    });
  }

  if (filters) {
    filters.addEventListener("click", function (e) {
      var chip = e.target.closest("[data-filter]");
      if (!chip) return;
      currentFilter = chip.getAttribute("data-filter") || "";
      setActiveChip(currentFilter);
      render();
    });
  }

  if (adminSearch) {
    adminSearch.addEventListener("input", function () {
      query = String(adminSearch.value || "").trim();
      render();
    });
  }

  /* ——— Экспорт/импорт ——— */

  if (exportBtn) {
    exportBtn.addEventListener("click", function () {
      var all = S.loadRequests();
      if (!all.length) { alert("Заявок нет — экспортировать нечего."); return; }
      var json = JSON.stringify(all, null, 2);
      var blob = new Blob([json], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      var date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = "subhub-requests-" + date + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  if (importFile) {
    importFile.addEventListener("change", function () {
      var file = importFile.files && importFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var incoming;
        try {
          incoming = JSON.parse(String(reader.result || "[]"));
        } catch (err) {
          alert("Не удалось прочитать JSON: " + err.message);
          importFile.value = "";
          return;
        }
        if (!Array.isArray(incoming)) {
          alert("Ожидается JSON-массив заявок.");
          importFile.value = "";
          return;
        }
        var valid = incoming.filter(function (r) {
          return r && typeof r === "object" && r.id && r.subdomain;
        });
        if (!valid.length) {
          alert("В файле нет корректных заявок.");
          importFile.value = "";
          return;
        }

        var list = S.loadRequests();
        var byId = {};
        list.forEach(function (r) { if (r && r.id != null) byId[String(r.id)] = r; });

        var added = 0, updated = 0, skipped = 0;
        valid.forEach(function (r) {
          var key = String(r.id);
          var existing = byId[key];
          if (!existing) {
            if (!r.status) r.status = "new";
            byId[key] = r;
            added++;
          } else {
            var oldAt = String(existing.updatedAt || existing.createdAt || "");
            var newAt = String(r.updatedAt || r.createdAt || "");
            if (newAt >= oldAt) {
              byId[key] = r;
              updated++;
            } else {
              skipped++;
            }
          }
        });

        var merged = Object.keys(byId).map(function (k) { return byId[k]; });
        if (!S.saveRequests(merged)) {
          alert("Не удалось сохранить импортированные заявки.");
          importFile.value = "";
          return;
        }
        render();
        alert("Импорт завершён. Добавлено: " + added + ", обновлено: " + updated + ", пропущено (старее): " + skipped + ".");
        importFile.value = "";
      };
      reader.onerror = function () {
        alert("Ошибка чтения файла.");
        importFile.value = "";
      };
      reader.readAsText(file, "utf-8");
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      if (!S.loadRequests().length) { alert("Заявок уже нет."); return; }
      if (!confirm("Удалить ВСЕ заявки из этого браузера? Действие необратимо.")) return;
      if (!confirm("Точно очистить весь список заявок?")) return;
      S.saveRequests([]);
      try { localStorage.removeItem(S.MY_KEY); } catch (e) {}
      render();
    });
  }

  /* ——— Старт ——— */

  if (S.isAuthed()) showPanel();
  else showLogin();
})();
