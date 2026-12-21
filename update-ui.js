'use strict';
/* ================================================================ self update
   The bar appears only when the main process found a newer release. The button
   downloads the setup, then starts it and the launcher quits - profiles,
   accounts and versions live in %APPDATA%\ApexClient and are untouched. */
(function () {
  var bar = document.getElementById("update-bar");
  var text = document.getElementById("update-text");
  var now = document.getElementById("update-now");
  var later = document.getElementById("update-later");
  if (!bar || !now) return;

  var pending = null;
  var busy = false;

  function isArabic() {
    return document.documentElement.lang === "ar" || document.documentElement.dir === "rtl";
  }
  function say(ar, en) {
    return isArabic() ? ar : en;
  }
  function show(info) {
    pending = info;
    text.textContent = say(
      "تحديث متاح " + (info.version || "") + " — نزّله وثبّته من غير ما تعيد التنصيب",
      "Update " + (info.version || "") + " is available - install it without reinstalling anything"
    );
    now.textContent = say("تحديث الآن", "Update now");
    bar.hidden = false;
    document.body.classList.add("has-update-bar");
  }

  var bridge = window.apexDesktop && window.apexDesktop.update;
  if (bridge && bridge.onAvailable) {
    bridge.onAvailable(show);
    if (bridge.onProgress) {
      bridge.onProgress(function (p) {
        var pct = Math.round((p && p.fraction ? p.fraction : 0) * 100);
        text.textContent = say("بننزّل التحديث… " + pct + "%", "Downloading the update… " + pct + "%");
      });
    }
  }

  now.addEventListener("click", function () {
    if (busy || !bridge) return;
    busy = true;
    now.disabled = true;
    text.textContent = say("بننزّل التحديث…", "Downloading the update…");
    bridge.download().then(function (out) {
      if (!out || !out.ok) {
        text.textContent = say("التنزيل مكملش. جرّب تاني.", "The download did not finish. Try again.");
        busy = false;
        now.disabled = false;
        return;
      }
      text.textContent = say("بنثبّت التحديث… اللانشر هيتقفل ويفتح لوحده", "Installing the update… the launcher will close and reopen by itself");
      return bridge.run().then(function (runOut) {
        if (!runOut || !runOut.ok) {
          text.textContent = say("مقدرناش نشغّل المثبّت. الملف اتحمّل هنا: ", "Could not start the installer. It is here: ") + (out.path || "");
          busy = false;
          now.disabled = false;
        }
      });
    }).catch(function (err) {
      // update.js rejects on a truncated download. Without this the bar stayed
      // on "Downloading the update…" with the button disabled and nothing to
      // click, which is the one state a bar like this must never end in.
      text.textContent = say("التنزيل مكملش. جرّب تاني.", "The download did not finish. Try again.") + " (" + window.ApexErrorText(err, "no reason given") + ")";
      busy = false;
      now.disabled = false;
    });
  });

  later.addEventListener("click", function () {
    bar.hidden = true;
    document.body.classList.remove("has-update-bar");
  });
})();
