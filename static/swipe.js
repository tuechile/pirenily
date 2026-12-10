// Recruiter mode only: Projects, Leadership, About, Writing and Play sit in a row, in the nav's order.
// A sideways swipe (trackpad, touch, or Shift+scroll on a mouse) slides the middle column along with it;
// the profile panel and the nav stay where they are. Past 27% of the width, or on a quick flick, the column
// slides out and the neighbour's slides in; short of that it eases back. At the ends it only gives a little.
// The column moves inside its own box (clipped), so it never passes over the panel. Moving, never fading,
// and a swipe skips the loader (it isn't a link click). recruiter/_light.html holds an arriving column back.
(function () {
    var ROW = ["/", "/projects/involvement", "/about", "/writing", "/play"];
    var here = ROW.indexOf(location.pathname);
    var stage = document.querySelector(".rc-roll, .rc-middle, .cs-main");
    if (here < 0 || !stage) return;

    var root = document.documentElement;
    var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches || root.dataset.motion === "reduced";
    var THRESHOLD = 0.27, FLICK = 0.5;   // share of the window's width; px per ms
    // Sideways gestures inside these belong to them: fields and sliders, embeds, the strips that join on
    // pinch, the résumé and the lightbox
    var OWNED = "input, textarea, select, iframe, video[controls], .split-seamless, .cv-panel, .lightbox-overlay, .rc-stretch";

    // Trackpads and Chrome's own back/forward swipe would fight over the same gesture
    root.style.overscrollBehaviorX = "none";

    // ---------- Drawing: one frame loop eases what's shown toward where the gesture wants it ----------
    var shown = 0, want = 0, ease = 0.3, raf = 0, last = 0, onArrive = null, going = false;

    function draw(x) {
        var s = stage.style;
        s.translate = x ? x.toFixed(1) + "px 0" : "";
        // Clip to the column's own place, so the column slides within it
        s.clipPath = !x ? "" : x < 0 ? "inset(0 0 0 " + (-x).toFixed(1) + "px)" : "inset(0 " + x.toFixed(1) + "px 0 0)";
        s.willChange = x ? "translate, clip-path" : "";
    }

    function frame(now) {
        // Timed easing: each 60th of a second closes `ease` of the gap, whatever the frame rate
        var k = 1 - Math.pow(1 - ease, Math.min(now - last, 64) / (1000 / 60));
        last = now;
        shown += (want - shown) * k;
        // Within half a pixel, or 2% of a slide away: the rest of an exit is already out of sight
        if (Math.abs(want - shown) < Math.max(0.5, Math.abs(want) * 0.02)) shown = want;
        draw(shown);
        if (shown !== want) { raf = requestAnimationFrame(frame); return; }
        raf = 0;
        if (onArrive) { var done = onArrive; onArrive = null; done(); }
    }

    function moveTo(x, speed, then) {
        want = x;
        ease = speed;
        onArrive = then || null;
        if (reduced) { shown = want; draw(0); if (then) then(); return; }
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    // ---------- Gesture → position ----------
    var prefetched = false;
    function prefetch() {
        // The neighbours start loading as soon as a swipe begins, so the slide in follows the slide out quickly
        if (prefetched) return;
        prefetched = true;
        [-1, 1].forEach(function (d) {
            if (!ROW[here + d]) return;
            var link = document.createElement("link");
            link.rel = "prefetch";
            link.href = ROW[here + d];
            document.head.appendChild(link);
        });
    }

    // pulled: how far the finger or wheel has gone; negative heads for the next page
    function drag(pulled, speed) {
        var dir = pulled < 0 ? 1 : -1;
        // An end of the row: a rubber band that never gives more than 48px
        var x = ROW[here + dir] ? pulled : -dir * 48 * (1 - Math.exp(-Math.abs(pulled) / 160));
        moveTo(x, speed);
    }

    function go(dir) {
        going = true;
        try { sessionStorage.setItem("swipe", dir > 0 ? "next" : "prev"); } catch (e) {}
        var away = (dir > 0 ? -1 : 1) * stage.getBoundingClientRect().width;
        moveTo(away, 0.22, function () { location.href = ROW[here + dir]; });
    }

    function release(velocity) {
        var dir = want < 0 ? 1 : -1;
        var far = Math.abs(want) > innerWidth * THRESHOLD;
        var flick = Math.abs(want) > 24 && Math.abs(velocity) > FLICK && (velocity < 0) === (want < 0);
        if (ROW[here + dir] && (far || flick)) go(dir);
        else moveTo(0, 0.16);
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
    // A wheel gesture has no "let go", so it moves on the moment it passes the threshold, and eases back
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
            prefetch();
        }
        e.preventDefault();
        pulled -= dx;
        drag(pulled, 0.25);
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
        touch = { x: t.clientX, y: t.clientY, axis: null, trail: [] };
    }, { passive: true });

    addEventListener("touchmove", function (e) {
        if (!touch) return;
        if (e.touches.length !== 1) {   // a second finger: a pinch, so let the column go
            if (touch.axis === "x") moveTo(0, 0.16);
            touch = null;
            return;
        }
        var t = e.touches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
        if (!touch.axis) {
            if (Math.hypot(dx, dy) < 10) return;
            var selecting = String(getSelection()).length > 0;
            touch.axis = Math.abs(dx) > Math.abs(dy) * 1.5 && !selecting ? "x" : "y";
            if (touch.axis === "x") prefetch();
        }
        if (touch.axis !== "x") return;
        e.preventDefault();
        // The last 100ms of the finger's path, for how fast it was going when it let go
        touch.trail.push({ t: performance.now(), dx: dx });
        while (touch.trail.length > 2 && touch.trail[0].t < touch.trail[touch.trail.length - 1].t - 100) touch.trail.shift();
        drag(dx, 0.5);   // close behind the finger, smoothed
    }, { passive: false });

    // px per ms over the trail; a trail shorter than 30ms is too short to call a flick
    function speed(trail) {
        var a = trail[0], b = trail[trail.length - 1];
        return a && b.t - a.t >= 30 ? (b.dx - a.dx) / (b.t - a.t) : 0;
    }

    addEventListener("touchend", function () {
        if (touch && touch.axis === "x") release(speed(touch.trail));
        touch = null;
    });
    addEventListener("touchcancel", function () {
        if (touch && touch.axis === "x") moveTo(0, 0.16);
        touch = null;
    });

    // ---------- Arriving, and coming back ----------
    if (root.dataset.swipeIn) {
        // Start a full column away on the side it came from (clipped out of sight), then ease in
        shown = (root.dataset.swipeIn === "next" ? 1 : -1) * stage.getBoundingClientRect().width;
        draw(shown);
        delete root.dataset.swipeIn;
        moveTo(0, 0.16);
    }
    // Back/forward can bring this page back from the cache with its column slid away
    addEventListener("pageshow", function (e) {
        if (!e.persisted) return;
        going = false;
        shown = want = 0;
        onArrive = null;
        draw(0);
    });
})();
