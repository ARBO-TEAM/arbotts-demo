(function () {
  const root = document.documentElement;
  const themeBtn = document.getElementById("theme-toggle");
  const themeLabel = document.getElementById("theme-toggle-label");
  const iconSun = document.getElementById("icon-sun");
  const iconMoon = document.getElementById("icon-moon");

  function syncThemeUI(theme) {
    const isDark = theme === "dark";
    root.setAttribute("data-theme", theme);
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(isDark));
      themeBtn.setAttribute(
        "aria-label",
        isDark ? "Beralih ke tema terang" : "Beralih ke tema gelap"
      );
    }
    if (themeLabel) {
      themeLabel.textContent = isDark ? "Terang" : "Gelap";
    }
    if (iconSun && iconMoon) {
      iconSun.style.display = isDark ? "inline-block" : "none";
      iconMoon.style.display = isDark ? "none" : "inline-block";
    }
  }

  const initialTheme = root.getAttribute("data-theme") || "light";
  syncThemeUI(initialTheme);

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      syncThemeUI(next);
      try {
        localStorage.setItem("arbotts-theme", next);
      } catch (_) {}
    });
  }

  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");

  function closeMobileDrawer(restoreFocus) {
    if (!mobileDrawer || !menuToggle) return;
    mobileDrawer.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) menuToggle.focus();
  }

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener("click", () => {
      const isOpen = mobileDrawer.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    mobileDrawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => closeMobileDrawer(false));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && mobileDrawer.classList.contains("open")) {
        closeMobileDrawer(true);
      }
    });
  }

  const cloneDropzone = document.getElementById("clone-dropzone");
  const cloneFileInput = document.getElementById("clone-file-input");
  if (cloneDropzone && cloneFileInput) {
    cloneDropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        cloneFileInput.click();
      }
    });
  }

  const copyBtn = document.getElementById("btn-copy-code");
  const codeBlock = document.getElementById("quickstart-code");
  if (copyBtn && codeBlock) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codeBlock.textContent || "");
        copyBtn.textContent = "Tersalin";
        setTimeout(() => {
          copyBtn.textContent = "Salin kode";
        }, 1800);
      } catch (_) {
        copyBtn.textContent = "Gagal salin";
        setTimeout(() => {
          copyBtn.textContent = "Salin kode";
        }, 1800);
      }
    });
  }

  const showcasePlayers = document.querySelectorAll(".ab-audio");
  function stopShowcaseAudio(exceptPlayer) {
    showcasePlayers.forEach((other) => {
      if (other !== exceptPlayer && !other.paused) {
        other.pause();
      }
    });
  }

  showcasePlayers.forEach((player) => {
    player.addEventListener("play", () => {
      stopShowcaseAudio(player);
    });
  });

  const voiceTabs = Array.from(document.querySelectorAll(".voice-tab[role='tab']"));
  function activateVoiceTab(targetTab, focusTab) {
    stopShowcaseAudio(null);
    voiceTabs.forEach((tab) => {
      const isSelected = tab === targetTab;
      tab.classList.toggle("active", isSelected);
      tab.setAttribute("aria-selected", String(isSelected));
      tab.setAttribute("tabindex", isSelected ? "0" : "-1");
      const panelId = tab.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) {
        panel.hidden = !isSelected;
      }
    });
    if (focusTab) {
      targetTab.focus();
    }
  }

  voiceTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      activateVoiceTab(tab, false);
    });

    tab.addEventListener("keydown", (e) => {
      let nextIndex = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        nextIndex = (index + 1) % voiceTabs.length;
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        nextIndex = (index - 1 + voiceTabs.length) % voiceTabs.length;
      } else if (e.key === "Home") {
        nextIndex = 0;
      } else if (e.key === "End") {
        nextIndex = voiceTabs.length - 1;
      }
      if (nextIndex !== null) {
        e.preventDefault();
        activateVoiceTab(voiceTabs[nextIndex], true);
      }
    });
  });
})();
