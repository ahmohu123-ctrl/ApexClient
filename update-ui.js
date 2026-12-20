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

  function show(info) {
    pending = info;
    text.textContent = "تحديث متاح " + (info.version || "") + " — نزّله وثبّته من غير ما تعيد التنصيب";
    bar.hidden = false;
  }

  var bridge = window.apexDesktop && window.apexDesktop.update;
  if (bridge && bridge.onAvailable) {
    bridge.onAvailable(show);
    if (bridge.onProgress) {
      bridge.onProgress(function (p) {
        var pct = Math.round((p && p.fraction ? p.fraction : 0) * 100);
        text.textContent = "بننزّل التحديث… " + pct + "%";
      });
    }
  }

  now.addEventListener("click", function () {
    if (busy || !bridge) return;
    busy = true;
    now.disabled = true;
    text.textContent = "بننزّل التحديث…";
    bridge.download().then(function (out) {
      if (!out || !out.ok) {
        text.textContent = "التنزيل مكملش. جرّب تاني.";
        busy = false;
        now.disabled = false;
        return;
      }
      text.textContent = "بنثبّت التحديث… اللانشر هيتقفل ويفتح لوحده";
      return bridge.run().then(function (runOut) {
        if (!runOut || !runOut.ok) {
          text.textContent = "مقدرناش نشغّل المثبّت. الملف اتحمّل هنا: " + (out.path || "");
          busy = false;
          now.disabled = false;
        }
      });
    });
  });

  later.addEventListener("click", function () {
    bar.hidden = true;
  });
})();
