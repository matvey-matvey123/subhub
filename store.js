/* SubHub — общие утилиты и локальное хранилище заявок.
   Это статичный сайт-витрина: заявки хранятся в localStorage браузера.
   Для приёма заявок от всех посетителей нужен бэкенд (см. README). */
(function () {
  "use strict";

  var DOMAIN = "yeavpn.localhost.cc";
  var STORAGE_KEY = "subhub_requests_v1";
  var AUTH_KEY = "subhub_admin_auth_v1";
  var MY_KEY = "subhub_my_requests_v1";

  var ADMIN_USER = "admin";
  var ADMIN_PASS = "subhub123"; // демо-пароль, проверка клиентская — НЕ настоящая защита

  var RESERVED = [
    "www", "api", "admin", "app", "mail", "smtp", "pop", "imap", "ns", "ns1", "ns2",
    "dns", "ftp", "cdn", "static", "assets", "img", "test", "dev", "staging",
    "localhost", "root", "yeavpn", "vpn", "support", "help", "status", "blog",
    "shop", "docs", "portal", "login", "auth", "panel"
  ];

  var STATUS = {
    new: "Новая",
    processing: "В обработке",
    done: "Готово",
    rejected: "Отклонено"
  };

  function loadRequests() {
    var raw;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { return []; }
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveRequests(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); return true; }
    catch (e) { return false; }
  }

  function uid() {
    return "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function normalizeSub(s) { return String(s || "").trim().toLowerCase(); }

  function fullDomain(sub) { return normalizeSub(sub) + "." + DOMAIN; }

  function validSubdomain(s) {
    s = normalizeSub(s);
    if (s.length < 2 || s.length > 30) return false;
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(s)) return false;
    if (s.indexOf("xn--") === 0) return false; // без punycode-подмен
    return true;
  }

  function isReserved(s) { return RESERVED.indexOf(normalizeSub(s)) !== -1; }

  function subdomainTaken(s, list, exceptId) {
    s = normalizeSub(s);
    if (isReserved(s)) return true;
    list = list || loadRequests();
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r) continue;
      if (String(r.id) === String(exceptId)) continue;
      if (r.status === "rejected") continue;
      if (normalizeSub(r.subdomain) === s) return true;
    }
    return false;
  }

  function validateValue(type, value) {
    value = String(value || "").trim();
    if (!value) return { ok: false, error: "Укажите значение записи." };
    if (value.length > 255) return { ok: false, error: "Значение слишком длинное (макс. 255 символов)." };

    if (type === "A") {
      var m = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
      if (!m) return { ok: false, error: "Для A нужен IPv4, например 185.12.34.56." };
      for (var i = 1; i <= 4; i++) {
        if (parseInt(m[i], 10) > 255) return { ok: false, error: "В IPv4 число больше 255." };
      }
      return { ok: true };
    }

    if (type === "AAAA") {
      if (!/^[0-9a-fA-F:]+$/.test(value) || value.split(":").length < 3) {
        return { ok: false, error: "Для AAAA нужен IPv6, например 2a02:6b8::1." };
      }
      return { ok: true };
    }

    if (type === "CNAME") {
      if (!/^(?=.{1,253}$)([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}\.?$/.test(value)) {
        return { ok: false, error: "Для CNAME нужен домен, например target.example.com." };
      }
      return { ok: true };
    }

    return { ok: true }; // TXT
  }

  function dnsPreview(req) {
    return fullDomain(req.subdomain) + ".  3600  IN  " + req.type + "  " + req.value;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return d.toLocaleString("ru-RU", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (e) { return d.toISOString(); }
  }

  function loadMyIds() {
    var raw;
    try { raw = localStorage.getItem(MY_KEY); } catch (e) { return []; }
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveMyIds(ids) {
    try { localStorage.setItem(MY_KEY, JSON.stringify(ids)); return true; }
    catch (e) { return false; }
  }

  function addMyId(id) {
    var ids = loadMyIds();
    if (ids.indexOf(String(id)) === -1) ids.push(String(id));
    saveMyIds(ids);
  }

  function removeMyId(id) {
    var ids = loadMyIds();
    var next = ids.filter(function (x) { return String(x) !== String(id); });
    saveMyIds(next);
  }

  function isAuthed() { try { return localStorage.getItem(AUTH_KEY) === "1"; } catch (e) { return false; } }
  function setAuthed(v) {
    try {
      if (v) localStorage.setItem(AUTH_KEY, "1");
      else localStorage.removeItem(AUTH_KEY);
    } catch (e) {}
  }

  window.SubHub = {
    DOMAIN: DOMAIN,
    STORAGE_KEY: STORAGE_KEY,
    AUTH_KEY: AUTH_KEY,
    MY_KEY: MY_KEY,
    ADMIN_USER: ADMIN_USER,
    ADMIN_PASS: ADMIN_PASS,
    RESERVED: RESERVED.slice(),
    STATUS: STATUS,
    loadRequests: loadRequests,
    saveRequests: saveRequests,
    uid: uid,
    normalizeSub: normalizeSub,
    fullDomain: fullDomain,
    validSubdomain: validSubdomain,
    isReserved: isReserved,
    subdomainTaken: subdomainTaken,
    validateValue: validateValue,
    dnsPreview: dnsPreview,
    esc: esc,
    formatDate: formatDate,
    loadMyIds: loadMyIds,
    saveMyIds: saveMyIds,
    addMyId: addMyId,
    removeMyId: removeMyId,
    isAuthed: isAuthed,
    setAuthed: setAuthed
  };
})();
