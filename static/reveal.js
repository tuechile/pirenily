// Recruiter mode only: blocks rise 30px and fade in the first time their top passes 85% down the screen.
// Loaded by recruiter/base.html and by layout.html when recruiter is on; the dark site never loads it.
(function () {
    if (document.documentElement.dataset.motion === "reduced") return;

    var EASE = "cubic-bezier(.5, 1, .89, 1)";
    var SKIP = ".rc-bar, .rc-panel, .cs-panel, .cs-panel-extras, .rc-words, .rc-stretch, .rc-veil, .rc-cursor, .rc-pop-layer, .progress-wrap, script, style, template";
    var waiting = [];

    // Split a page into blocks: anything over 40% of the screen tall with children is opened up instead
    function blocks(parent, out) {
        Array.prototype.forEach.call(parent.children, function (el) {
            if (el.matches(SKIP) || el.hidden || el.getAttribute("aria-hidden") === "true") return;
            var pos = getComputedStyle(el).position;
            if (pos === "fixed" || pos === "sticky") return;
            if (el.offsetHeight > innerHeight * 0.4 && el.children.length) blocks(el, out);
            else out.push(el);
        });
        return out;
    }

    function show(el, delay) {
        waiting.splice(waiting.indexOf(el), 1);
        var s = el.style, saved = el._rv;
        s.transition = "opacity 1s " + EASE + " " + delay + "s, transform 1s " + EASE + " " + delay + "s";
        s.opacity = saved.opacity;
        s.transform = saved.transform;
        // Hand the element its own styles back once it has landed
        el.addEventListener("transitionend", function done(e) {
            if (e.target !== el || e.propertyName !== "transform") return;
            el.removeEventListener("transitionend", done);
            s.transition = saved.transition;
        });
    }

    // Checked every scroll frame rather than with an IntersectionObserver, which misses blocks a fast
    // scroll (or a jump to a section) carries straight past. Blocks arriving together follow a beat apart.
    // At the bottom of a scroller, whatever is left shows too: the last blocks may never reach the line.
    var queued = false, boxes = [];
    function check() {
        queued = false;
        var line = innerHeight * 0.85, ends = boxes.filter(function (b) {
            return b.scrollTop + b.clientHeight >= b.scrollHeight - 2;
        });
        boxes = [];
        waiting.filter(function (el) {
            return el.getBoundingClientRect().top < line || ends.some(function (b) { return b.contains(el); });
        }).forEach(function (el, n) { show(el, n * 0.08); });
    }

    function onScroll(e) {
        var box = e && e.target !== document ? e.target : document.documentElement;
        if (boxes.indexOf(box) < 0) boxes.push(box);
        if (!queued) { queued = true; requestAnimationFrame(check); }
    }

    var root = document.querySelector(".rc-main") || document.querySelector("main");
    if (!root) return;
    blocks(root, []).forEach(function (el) {
        var s = el.style;
        el._rv = { opacity: s.opacity, transform: s.transform, transition: s.transition };
        s.transition = "none";
        s.opacity = "0";
        s.transform = "translateY(30px)";
        waiting.push(el);
    });
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    // The Play filters and the About slider move blocks without a scroll
    ["resize", "click", "input"].forEach(function (type) { addEventListener(type, function () { onScroll(); }); });
    onScroll();   // what's on screen now, and a page too short to scroll
})();
