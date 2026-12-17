(function () {
  var input = document.getElementById("customMB");
  var saved = document.getElementById("saved");

  chrome.storage.sync.get({ customMB: 19 }, function (items) {
    input.value = items.customMB;
  });

  function store() {
    var mb = Number(input.value);
    if (!(mb > 0)) mb = 19;
    chrome.storage.sync.set({ customMB: mb }, function () {
      saved.textContent = "Saved.";
    });
  }

  input.addEventListener("change", store);
  input.addEventListener("blur", store);
})();
