// ── Dot-field background for yesd3v.github.io ───────────────────────
// A grid of faint dots whose brightness follows slow drifting waves, so
// soft "contour" bands roll across the page. The centre stays quiet so
// text reads cleanly, and dots near the cursor light up a little.
// Usage: <canvas class="bg-dots" data-variant="home|page"></canvas>
(function () {
    var canvas = document.querySelector(".bg-dots");
    if (!canvas || !canvas.getContext) return;

    var VARIANTS = {
        home: { gap: 17, base: .035, peak: .42, quiet: .65, speed: 1 },
        page: { gap: 18, base: .03, peak: .3, quiet: .55, speed: .6 }
    };
    var cfg = VARIANTS[canvas.dataset.variant] || VARIANTS.page;

    var ctx = canvas.getContext("2d");
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var lowPower = window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 760;
    var minGap = lowPower ? 1000 / 30 : 0;
    var LEVELS = 20;

    var w = 0, h = 0, dots = [], buckets = [], raf = 0, last = 0, start = 0, running = false;
    var mouse = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4 };

    function rand(x, y) {
        var v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
        return v - Math.floor(v);
    }

    function smooth(a, b, v) {
        var t = Math.max(0, Math.min(1, (v - a) / (b - a)));
        return t * t * (3 - 2 * t);
    }

    function layout() {
        var ratio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        var gap = w <= 560 ? cfg.gap - 2 : cfg.gap;
        var cols = Math.ceil(w / gap), rows = Math.ceil(h / gap);
        var cx = w / 2, cy = h * .42;
        dots = [];
        for (var r = 0; r <= rows; r++) {
            for (var c = 0; c <= cols; c++) {
                var x = c * gap + (rand(c, r) - .5) * 2;
                var y = r * gap + (rand(r + 17, c + 5) - .5) * 2;
                var dx = (x - cx) / (w * .5), dy = (y - cy) / (h * .55);
                var edge = smooth(.15, .85, Math.sqrt(dx * dx + dy * dy));
                dots.push({
                    x: x, y: y,
                    u: x / Math.max(w, h), v: y / Math.max(w, h),
                    mask: (1 - cfg.quiet) + edge * cfg.quiet,
                    seed: rand(c + 3, r + 11) * 6.283
                });
            }
        }
        if (!running) frame(performance.now());
    }

    function field(d, t) {
        // Three slow waves layered like elevation, then folded into bands.
        var e = Math.sin(d.u * 7.0 + t * .23) + Math.sin(d.v * 8.5 - t * .19 + d.u * 3.0) +
                Math.sin((d.u + d.v) * 5.0 + t * .13);
        var band = Math.abs(Math.sin(e * 1.35));
        return Math.pow(band, 4);
    }

    function frame(now) {
        if (!start) start = now;
        if (minGap && now - last < minGap) { raf = requestAnimationFrame(frame); return; }
        var slow = last && now - last > 40;
        last = now;
        if (!lowPower && slow) minGap = 1000 / 30;

        var t = reduced ? 0 : (now / 1000) * cfg.speed;
        var fadeIn = reduced ? 1 : smooth(0, 1.1, (now - start) / 1000);

        var follow = reduced ? 1 : .12;
        mouse.x += (mouse.tx - mouse.x) * follow;
        mouse.y += (mouse.ty - mouse.y) * follow;

        for (var b = 0; b < LEVELS; b++) buckets[b] = [];
        for (var i = 0; i < dots.length; i++) {
            var d = dots[i];
            var a = cfg.base + (cfg.peak - cfg.base) * field(d, t);
            a += Math.sin(t * .8 + d.seed) * .006;
            var md = Math.hypot(d.x - mouse.x, d.y - mouse.y);
            if (md < 160) a += (1 - md / 160) * .16;
            a *= d.mask * fadeIn;
            if (a < .012) continue;
            var lvl = Math.min(LEVELS - 1, Math.floor(a / .42 * LEVELS));
            buckets[lvl].push(d);
        }

        ctx.clearRect(0, 0, w, h);
        for (var l = 0; l < LEVELS; l++) {
            var list = buckets[l];
            if (!list.length) continue;
            var alpha = (l + .5) / LEVELS * .42;
            var rad = .7 + alpha * 1.2;
            ctx.fillStyle = "rgba(255,255,255," + alpha.toFixed(3) + ")";
            ctx.beginPath();
            for (var k = 0; k < list.length; k++) {
                ctx.moveTo(list[k].x + rad, list[k].y);
                ctx.arc(list[k].x, list[k].y, rad, 0, 6.2832);
            }
            ctx.fill();
        }

        running = !reduced && !document.hidden;
        if (running || (!reduced && fadeIn < 1)) raf = requestAnimationFrame(frame);
    }

    var resizeTimer;
    window.addEventListener("resize", function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(layout, 120);
    }, { passive: true });

    if (!lowPower) {
        window.addEventListener("pointermove", function (e) {
            mouse.tx = e.clientX;
            mouse.ty = e.clientY;
            if (reduced) frame(performance.now());
        }, { passive: true });
        document.addEventListener("pointerleave", function () {
            mouse.tx = mouse.ty = -1e4;
        });
    }

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden && !running && !reduced) {
            last = 0;
            raf = requestAnimationFrame(frame);
        }
    });

    layout();
})();
