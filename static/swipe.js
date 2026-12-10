// Recruiter mode only: Projects, Leadership, About, Writing and Play sit in a row, in the nav's order.
// A sideways swipe (trackpad, touch, or Shift+scroll on a mouse) pulls the page along with it; past 27% of
// the width, or on a quick flick, it slides on to the neighbour, and short of that it springs back. At the
// ends it only gives a little. Pages move, never fade, and a swipe skips the loader (it isn't a link click).
// The page arriving slides in from the side it came from (recruiter/_light.html starts it off screen).
(function () {
    var ROW = ["/", "/projects/involvement", "/about", "/writing", "/play"];
    var here = ROW.indexOf(location.pathname);
    if (here < 0) return;

    var root = document.documentElement;
    var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches || root.dataset.motion === "reduced";
    var EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
    var THRESHOLD = 0.27, FLICK = 0.5;   // share of the width; px per ms
    // Sideways gestures inside these belong to them: fields and sliders, embeds, the strips that join on
    // pinch, the résumé and the lightbox
    var OWNED = "input, textarea, select, iframe, video[controls], .split-seamless, .cv-panel, .lightbox-overlay, .rc-stretch";
    var offset = 0, going = false;

    // Trackpads and Chrome's own back/forward swipe would fight over the same gesture
    root.style.overscrollBehaviorX = "none";

    function place(x, ms) {
        offset = x;
        if (reduced) return;
        root.style.transition = ms ? "transform " + ms + "ms " + EASE : "none";
        root.style.transform = x ? "translateX(" + x + "px)" : "";
    }

    // pulled: how far the finger or wheel has gone; negative heads for the next page
    function drag(pulled) {
        var dir = pulled < 0 ? 1 : -1;
        if (ROW[here + dir]) return place(pulled, 0);
        // An end of the row: a rubber band that never gives more than 48px
        place(-dir * 48 * (1 - Math.exp(-Math.abs(pulled) / 160)), 0);
    }

    function go(dir) {
        going = true;
        try { sessionStorage.setItem("swipe", dir > 0 ? "next" : "prev"); } catch (e) {}
        if (reduced) { location.href = ROW[here + dir]; return; }
        place(dir > 0 ? -innerWidth : innerWidth, 220);
        setTimeout(function () { location.href = ROW[here + dir]; }, 220);
    }

    function release(velocity) {
        var dir = offset < 0 ? 1 : -1;
        var far = Math.abs(offset) > innerWidth * THRESHOLD;
        var flick = Math.abs(offset) > 24 && Math.abs(velocity) > FLICK && (velocity < 0) === (offset < 0);
        if (ROW[here + dir] && (far || flick)) go(dir);
        else place(0, 300);
    }

    function owned(el) {
        if (root.classList.contains("menu-open") || document.body.classList.contains("has-cv")) return true;
        var box = document.getElementById("lightbox");
        if (box && box.style.display === "flex") return true;
        for (; el && el.nodeType === 1 && el !== document.body; el = el.parentElement) {
            if (el.matches(OWNED)) return true;
            if (/auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1) return true;
        }
        return false;
    }

    // ---------- Trackpad and Shift+scroll ----------
    // A wheel gesture has no "let go", so it moves on the moment it passes the threshold, and springs back
    // once the wheel has gone quiet short of it
    var pulled = 0, wheeling = false, quiet = 0;
    addEventListener("wheel", function (e) {
        if (going || e.ctrlKey) return;   // ctrl is a trackpad pinch
        var dx = e.deltaX, dy = e.deltaY;
        if (e.shiftKey && !dx) { dx = dy; dy = 0; }   // Shift+wheel arrives as deltaY on some systems
        if (e.deltaMode === 1) dx *= 40;
        if (!wheeling) {
            // Mostly vertical is never a swipe
            if (Math.abs(dx) < 2 || Math.abs(dx) <= Math.abs(dy) * 1.5 || owned(e.target)) return;
            wheeling = true;
            pulled = 0;
        }
        e.preventDefault();
        pulled -= dx;
        drag(pulled);
        clearTimeout(quiet);
        var dir = pulled < 0 ? 1 : -1;
        if (ROW[here + dir] && Math.abs(pulled) > innerWidth * THRESHOLD) { wheeling = false; go(dir); return; }
        quiet = setTimeout(function () { wheeling = false; release(0); }, 160);
    }, { passive: false });

    // ---------- Touch ----------
    var touch = null;
    addEventListener("touchstart", function (e) {
        if (going || e.touches.length !== 1 || owned(e.target)) { touch = null; return; }
        var t = e.touches[0];
        touch = { x: t.clientX, y: t.clientY, axis: null, dx: 0, at: e.timeStamp, v: 0 };
    }, { passive: true });

    addEventListener("touchmove", function (e) {
        if (!touch) return;
        if (e.touches.length !== 1) {   // a second finger: a pinch, so let the page go
            if (touch.axis === "x") place(0, 300);
            touch = null;
            return;
        }
        var t = e.touches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
        if (!touch.axis) {
            if (Math.hypot(dx, dy) < 10) return;
            var selecting = String(getSelection()).length > 0;
            touch.axis = Math.abs(dx) > Math.abs(dy) * 1.5 && !selecting ? "x" : "y";
        }
        if (touch.axis !== "x") return;
        e.preventDefault();
        var dt = e.timeStamp - touch.at;
        if (dt > 0) touch.v = (dx - touch.dx) / dt;
        touch.dx = dx;
        touch.at = e.timeStamp;
        drag(dx);
    }, { passive: false });

    function touchDone() {
        if (touch && touch.axis === "x") release(touch.v);
        touch = null;
    }
    addEventListener("touchend", touchDone);
    addEventListener("touchcancel", function () { if (touch && touch.axis === "x") place(0, 300); touch = null; });

    // ---------- Arriving, and coming back ----------
    if (root.dataset.swipeIn) {
        root.style.transition = "transform 320ms " + EASE;
        requestAnimationFrame(function () {
            requestAnimationFrame(function () { delete root.dataset.swipeIn; });
        });
        root.addEventListener("transitionend", function done(e) {
            if (e.target !== root) return;
            root.removeEventListener("transitionend", done);
            root.style.transition = "";
        });
    }
    // Back/forward can bring this page back from the cache still slid off screen
    addEventListener("pageshow", function (e) {
        if (!e.persisted) return;
        going = false;
        place(0, 0);
    });
})();
