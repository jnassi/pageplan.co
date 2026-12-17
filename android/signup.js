// pageplan.co/android: sends the sign-up to the Apps Script web app
// (page-plan-marketing/forms/android-testers.gs), which adds a Sheet row and emails help@pageplan.co.
// SUBMIT_URL is that web app's /exec URL. While it's empty, the form says to email instead.
const SUBMIT_URL = "https://script.google.com/macros/s/AKfycbzT4ma-8JDxYBidF0RCzLh45rHj28CBG4kS__oduJM-W9WHkK1wutjix_moEl88GsTL/exec";

(function () {
  "use strict";
  var loadedAt = Date.now();
  // One address, nothing that would split it in two (the same pattern as EMAIL in the script).
  var EMAIL = /^[^\s@,;:<>()\[\]\\"]+@[^\s@,;:<>()\[\]\\"\/?#]+\.[^\s@,;:<>()\[\]\\"\/?#.]+$/;  // no / ? # after the @, so an address cannot look like a link
  var READABLE = /^[A-Za-z0-9 .,:;'’()\/@-]+$/;  // only show the script's own short sentences
  function $(id) { return document.getElementById(id); }
  var form = $("signup"), send = $("send"), email = $("email"), formErr = $("form-err");

  function fieldError(msg) {
    $("email-err").textContent = msg || "";
    if (msg) email.setAttribute("aria-invalid", "true"); else email.removeAttribute("aria-invalid");
  }
  function failed(msg) {
    formErr.textContent = msg;
    send.disabled = false;
    send.textContent = "Sign me up";
  }

  if (!SUBMIT_URL) {
    send.disabled = true;
    formErr.textContent = "Sign-ups open shortly. Until then, email help@pageplan.co with the Google account on your phone.";
  }

  email.addEventListener("input", function () { if (email.getAttribute("aria-invalid")) fieldError(""); });

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!SUBMIT_URL || send.disabled) return;
    formErr.textContent = "";
    var address = email.value.trim();
    if (!EMAIL.test(address)) {
      fieldError(address ? "That doesn't look like an email address." : "Enter the Google account on your phone.");
      email.focus();
      return;
    }
    fieldError("");
    send.disabled = true;
    send.textContent = "Sending…";
    var payload = {
      email: address,
      name: $("name").value.trim(),
      notes: $("notes").value.trim(),
      leaveBlank: $("leaveBlank").value,  // hidden; the script drops anything that fills it
      loadedAt: loadedAt,
      sentAt: Date.now()  // the script compares this with loadedAt (both this device's clock), not its own
    };
    fetch(SUBMIT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },  // a "simple" request: no CORS preflight
      body: JSON.stringify(payload),
      redirect: "follow"
    }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (answer) {
      if (!answer || answer.ok !== true) {
        var why = answer && typeof answer.reason === "string" && answer.reason.length < 140 && READABLE.test(answer.reason)
          ? answer.reason + " " : "";
        failed(why + "If it keeps happening, email help@pageplan.co.");
        return;
      }
      form.hidden = true;
      var done = $("done");
      done.hidden = false;
      done.focus();
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "android-signed-up", title: "Android tester signed up", event: true });
      }
    }).catch(function () {
      failed("That didn't go through. Check your connection and try again, or email help@pageplan.co.");
    });
  });
})();
