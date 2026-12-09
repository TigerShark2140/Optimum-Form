const screens = [...document.querySelectorAll("[data-screen]")];
const navigationItems = [...document.querySelectorAll(".nav-item")];

function showScreen(name) {
  const target = screens.find((screen) => screen.dataset.screen === name);
  if (!target) return;

  screens.forEach((screen) => {
    const active = screen === target;
    screen.classList.toggle("active", active);
    screen.setAttribute("aria-hidden", String(!active));
  });

  navigationItems.forEach((item) => {
    const selected = item.dataset.go === name;
    item.classList.toggle("selected", selected);
    if (selected) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });

  document.getElementById("main-content").focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "auto" });
}

document.addEventListener("click", (event) => {
  const control = event.target.closest("[data-go]");
  if (control) showScreen(control.dataset.go);
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("Optimum Form offline setup could not be registered:", error);
    });
  });
}

showScreen("home");