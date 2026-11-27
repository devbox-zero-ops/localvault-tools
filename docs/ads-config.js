/**
 * LocalVault Tools — Ad Slot Loader Configuration
 *
 * By default, `enabled` is false so ad containers stay collapsed and zero
 * third-party ad requests are made. To monetize with Google AdSense,
 * EthicalAds, Carbon Ads, or another network, set `enabled: true` and supply
 * your publisher script URL + slot markup below.
 */
(function initLocalVaultAds() {
  const AD_CONFIG = {
    enabled: false,
    scriptUrl: "",
    scriptAttributes: {},
    slots: {
      "top-banner": "",
      "mid-native": "",
      "footer-banner": ""
    }
  };

  if (!AD_CONFIG.enabled) {
    return;
  }

  function mountSlots() {
    if (AD_CONFIG.scriptUrl) {
      const script = document.createElement("script");
      script.async = true;
      script.src = AD_CONFIG.scriptUrl;
      Object.entries(AD_CONFIG.scriptAttributes || {}).forEach(([k, v]) => {
        script.setAttribute(k, v);
      });
      document.head.appendChild(script);
    }

    document.querySelectorAll(".ad-slot[data-slot]").forEach((el) => {
      const key = el.getAttribute("data-slot");
      const html = AD_CONFIG.slots[key];
      if (html && html.trim().length > 0) {
        el.innerHTML = html;
        el.classList.add("ad-slot--active");
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountSlots);
  } else {
    mountSlots();
  }
})();
