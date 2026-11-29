// ── Dot-field background for yesd3v.github.io ───────────────────────
// A grid of faint dots whose brightness follows slow drifting waves, so
// soft "contour" bands roll across the page. The centre stays quiet so
// text reads cleanly.
// Interactive:
//   • dots near the cursor light up and lean away from it
//   • a click or tap sends a ripple ring across the field
//   • hovering a button makes the dots around it glow
// Usage: <canvas class="bg-dots" data-variant="home|page"></canvas>
(function () {
    var canvas = document.querySelector(".bg-dots");
    if (!canvas || !canvas.getContext) return;

    var VARIANTS = {
        home: { gap: 17, base: .035, peak: .42, quiet: .65, speed: 1 },
        page: { gap: 18, base: .03, peak: .3, quiet: .55, speed: .6 }
    };
    var cfg = VARIANTS[canvas.dataset.variant] || VARIANTS.page;

    var HOVER_TARGETS = ".btn, .cta, .cta-ghost, .dock-item, .nav-links a, .back, .wordmark";
    var POINTER_R = 170, PUSH = 7, MAX_A = .62, LEVELS = 24;

    var ctx = canvas.getContext("2d");
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var coarse = window.matchMedia("(pointer: coarse)").matches;
    var lowPower = coarse || window.innerWidth <= 760;
    var minGap = lowPower ? 1000 / 30 : 0;

    var w = 0, h = 0, dots = [], buckets = [], last = 0, start = 0, looping = false;
    var mouse = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4, power: 0, target: 0 };
    var hover = { el: null, rect: null, power: 0 };
    var ripples = [];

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
        wake();
    }

    function field(d, t) {
        // Three slow waves layered like elevation, then folded into bands.
        var e = Math.sin(d.u * 7.0 + t * .23) + Math.sin(d.v * 8.5 - t * .19 + d.u * 3.0) +
                Math.sin((d.u + d.v) * 5.0 + t * .13);
        var band = Math.abs(Math.sin(e * 1.35));
        return Math.pow(band, 4);
    }

    function distToRect(x, y, r) {
        var dx = Math.max(r.left - x, 0, x - r.right);
        var dy = Math.max(r.top - y, 0, y - r.bottom);
        return Math.sqrt(dx * dx + dy * dy);
    }

    function frame(now) {
        if (!start) start = now;
        if (minGap && last && now - last < minGap) { requestAnimationFrame(frame); return; }
        var dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 60;
        if (!lowPower && last && now - last > 40) minGap = 1000 / 30;
        last = now;

        var t = reduced ? 0 : (now / 1000) * cfg.speed;
        var fadeIn = reduced ? 1 : smooth(0, 1.1, (now - start) / 1000);
        var ease = reduced ? 1 : 1 - Math.pow(.0005, dt);

        mouse.x += (mouse.tx - mouse.x) * ease;
        mouse.y += (mouse.ty - mouse.y) * ease;
        mouse.power += (mouse.target - mouse.power) * ease;
        hover.power += ((hover.el ? 1 : 0) - hover.power) * ease;
        if (hover.power < .01 && !hover.el) hover.rect = null;

        for (var q = ripples.length - 1; q >= 0; q--) {
            ripples[q].age += dt;
            if (ripples[q].age > 1.6) ripples.splice(q, 1);
        }

        for (var b = 0; b < LEVELS; b++) buckets[b] = [];
        for (var i = 0; i < dots.length; i++) {
            var d = dots[i];
            var x = d.x, y = d.y;
            var a = cfg.base + (cfg.peak - cfg.base) * field(d, t);
            a += Math.sin(t * .8 + d.seed) * .006;
            a *= d.mask;

            // Cursor: glow and push away
            if (mouse.power > .01) {
                var mx = d.x - mouse.x, my = d.y - mouse.y;
                var md = Math.sqrt(mx * mx + my * my);
                if (md < POINTER_R) {
                    var k = (1 - md / POINTER_R);
                    k = k * k * mouse.power;
                    a += k * .3;
                    if (md > .1) { x += mx / md * k * PUSH; y += my / md * k * PUSH; }
                }
            }

            // Hovered button: a halo of brighter dots around it
            if (hover.rect && hover.power > .01) {
                var hd = distToRect(d.x, d.y, hover.rect);
                if (hd < 90) a += (1 - hd / 90) * (1 - hd / 90) * .34 * hover.power;
            }

            // Ripples: a bright ring that travels outwards and fades
            for (var p = 0; p < ripples.length; p++) {
                var rp = ripples[p];
                var rx = d.x - rp.x, ry = d.y - rp.y;
                var rd = Math.sqrt(rx * rx + ry * ry);
                var ring = rp.age * 520;
                var off = Math.abs(rd - ring);
                if (off < 56) {
                    var s = (1 - off / 56) * (1 - rp.age / 1.6);
                    a += s * .62;
                    if (rd > .1) { x += rx / rd * s * 5; y += ry / rd * s * 5; }
                }
            }

            a *= fadeIn;
            if (a < .012) continue;
            var lvl = Math.min(LEVELS - 1, Math.floor(a / MAX_A * LEVELS));
            buckets[lvl].push(x, y);
        }

        ctx.clearRect(0, 0, w, h);
        for (var l = 0; l < LEVELS; l++) {
            var list = buckets[l];
            if (!list.length) continue;
            var alpha = (l + .5) / LEVELS * MAX_A;
            var rad = .7 + alpha * 1.3;
            ctx.fillStyle = "rgba(255,255,255," + alpha.toFixed(3) + ")";
            ctx.beginPath();
            for (var n = 0; n < list.length; n += 2) {
                ctx.moveTo(list[n] + rad, list[n + 1]);
                ctx.arc(list[n], list[n + 1], rad, 0, 6.2832);
            }
            ctx.fill();
        }

        // Keep animating while anything is moving; with reduced motion, stop
        // once the cursor glow, hover halo and ripples have settled.
        var busy = ripples.length || Math.abs(mouse.target - mouse.power) > .01 ||
                   Math.abs((hover.el ? 1 : 0) - hover.power) > .01;
        looping = !document.hidden && (!reduced || busy || fadeIn < 1);
        if (looping) requestAnimationFrame(frame);
    }

    function wake() {
        if (looping) return;
        looping = true;
        last = 0;
        requestAnimationFrame(frame);
    }

    var resizeTimer;
    window.addEventListener("resize", function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(layout, 120);
    }, { passive: true });

    window.addEventListener("scroll", function () {
        if (hover.el) hover.rect = hover.el.getBoundingClientRect();
    }, { passive: true });

    window.addEventListener("pointermove", function (e) {
        if (e.pointerType === "touch") return;
        if (mouse.target === 0) { mouse.x = e.clientX; mouse.y = e.clientY; }
        mouse.tx = e.clientX;
        mouse.ty = e.clientY;
        mouse.target = 1;
        if (reduced) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
        wake();
    }, { passive: true });

    document.addEventListener("mouseout", function (e) {
        if (!e.relatedTarget) { mouse.target = 0; wake(); }
    });

    window.addEventListener("pointerdown", function (e) {
        if (reduced) return;
        ripples.push({ x: e.clientX, y: e.clientY, age: 0 });
        if (ripples.length > 4) ripples.shift();
        wake();
    }, { passive: true });

    document.addEventListener("pointerover", function (e) {
        var el = e.target.closest && e.target.closest(HOVER_TARGETS);
        if (el === hover.el) return;
        hover.el = el;
        if (el) hover.rect = el.getBoundingClientRect();
        wake();
    }, { passive: true });

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) wake();
    });

    layout();
})();
