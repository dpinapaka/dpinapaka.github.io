/* Anatomy Overview — full-screen control for the 3D model panel.
 *
 * Behaviour:
 *   - Uses the Fullscreen API where the browser supports it.
 *   - Falls back to a fixed-position "expanded" panel (iPhone Safari cannot
 *     full-screen a non-video element), which is the only state that locks
 *     page scrolling.
 *   - Every exit path (button, in-panel button, Esc, browser UI, back/forward
 *     cache) restores normal scrolling and keeps the button label in sync.
 *
 * The script is defensive on purpose: if the markup changes or a browser
 * refuses a full-screen request, it degrades instead of throwing.
 */

(function () {
    "use strict";

    var container = document.getElementById("modelContainer");
    var mainButton = document.getElementById("fullscreenBtn");
    var exitButton = document.getElementById("fullscreenExitBtn");
    var body = document.body;

    // If the page markup ever changes, leave quietly instead of throwing
    // on every click or key press.
    if (!container || !mainButton || !body) return;

    var label = mainButton.querySelector(".btn__text");
    var FULLSCREEN_EVENTS = ["fullscreenchange", "webkitfullscreenchange"];

    /* ---------- State helpers ---------- */

    // Re-checked on each call: some browsers expose the method but reject
    // the request, and support can differ between page loads.
    function canRequestFullscreen() {
        return (
            typeof container.requestFullscreen === "function" ||
            typeof container.webkitRequestFullscreen === "function"
        );
    }

    function isExpanded() {
        return container.classList.contains("is-expanded");
    }

    function isNativeFullscreen() {
        var element =
            document.fullscreenElement || document.webkitFullscreenElement || null;
        return element === container;
    }

    function isActive() {
        return isExpanded() || isNativeFullscreen();
    }

    function setActive(active) {
        mainButton.setAttribute("aria-pressed", active ? "true" : "false");
        mainButton.setAttribute("data-mode", active ? "exit" : "enter");
        mainButton.setAttribute(
            "aria-label",
            active ? "Exit full screen model" : "View model in full screen"
        );
        if (label) {
            label.textContent = active ? "Exit full screen" : "Full screen";
        }
    }

    // Older browsers ignore the options object and some throw on it.
    function focusSafely(element) {
        if (!element || typeof element.focus !== "function") return;
        try {
            element.focus({ preventScroll: true });
        } catch (error) {
            if (error) element.focus();
        }
    }

    /* ---------- Transitions ---------- */

    function expandWithCss() {
        if (isNativeFullscreen()) return;
        container.classList.add("is-expanded");
        body.classList.add("is-locked");
        setActive(true);
        focusSafely(exitButton);
    }

    function collapseCss() {
        if (!isExpanded()) return;
        container.classList.remove("is-expanded");
        body.classList.remove("is-locked");
        setActive(isNativeFullscreen());
        focusSafely(mainButton);
    }

    // Bring label, classes and scroll lock back in line with reality,
    // whatever caused the change.
    function syncState() {
        if (isNativeFullscreen()) {
            container.classList.remove("is-expanded");
            body.classList.remove("is-locked");
        }
        setActive(isActive());
    }

    function requestFullscreen() {
        if (!canRequestFullscreen()) {
            expandWithCss();
            return;
        }

        var request =
            container.requestFullscreen || container.webkitRequestFullscreen;

        try {
            var result = request.call(container);
            // Safari may return a promise that rejects for non-video elements.
            if (result && typeof result.then === "function") {
                result.then(null, expandWithCss);
            }
        } catch (error) {
            if (error) expandWithCss();
        }
    }

    function exitFullscreen() {
        if (isExpanded()) {
            collapseCss();
            return;
        }

        if (!isNativeFullscreen()) {
            setActive(false);
            return;
        }

        var exit = document.exitFullscreen || document.webkitExitFullscreen;

        if (typeof exit !== "function") {
            // No API to leave full screen: Esc still works in every browser
            // that entered it, so do not pretend to have exited.
            syncState();
            return;
        }

        try {
            var result = exit.call(document);
            if (result && typeof result.then === "function") {
                result.then(null, syncState);
            }
        } catch (error) {
            if (error) syncState();
        }
    }

    function toggleFullscreen(event) {
        if (event) event.preventDefault();
        if (isActive()) {
            exitFullscreen();
        } else {
            requestFullscreen();
        }
    }

    /* ---------- Wiring ---------- */

    mainButton.addEventListener("click", toggleFullscreen);

    if (exitButton) {
        exitButton.addEventListener("click", function (event) {
            event.preventDefault();
            exitFullscreen();
        });
    }

    FULLSCREEN_EVENTS.forEach(function (eventName) {
        document.addEventListener(eventName, syncState);
    });

    // Esc closes the panel in every mode. Browsers usually exit native full
    // screen themselves, but relying on that alone leaves some setups (and
    // embedded/automated browsers) stuck, so handle it explicitly too.
    document.addEventListener("keydown", function (event) {
        var key = event.key;
        if (key !== "Escape" && key !== "Esc") return;
        if (!isActive()) return;
        event.preventDefault();
        exitFullscreen();
    });

    // Restoring the page from the back/forward cache must never leave
    // scrolling locked.
    window.addEventListener("pageshow", function (event) {
        if (event.persisted) collapseCss();
    });

    // Keep the initial label correct even if the page was restored already
    // in a full-screen state.
    syncState();
})();
