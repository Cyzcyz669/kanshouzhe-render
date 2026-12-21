// 《日出检修班》 act-4 master frame (style_B_ref), rebuilt from balls and blocks for Rattle's ray tracer.
//
// The camera is fixed, so every layer is authored in screen space: a pixel (px, py) at a chosen
// depth d lands at a point on that pixel's ray. Each layer gets its own depth (scaled about the eye),
// which keeps the picture identical to the real 3000 m layout while fitting i16 units.
// Far layers carry a glow that stands in for the haze between them and the eye (in-scattering).
// The honeycomb sun is a glowing ball with ~30k glowing panels laid on its near face, so its
// cells crowd toward the limb like a real dome.

use crate::tools::random::hash;
use crate::tools::ties::untie;
use optics::{Camera, Color, Point, Scene, Shape, Sun, Thing};

const F: f64 = 1662.0;
const EX: f64 = 0.0;
const EY: f64 = -10000.0;
const EZ: f64 = -32000.0;
// The sun: a ball whose outline is the disc at (868, 297) with radius 748 px.
const SUN_PX: f64 = 868.0;
const SUN_PY: f64 = 297.0;
const SUN_R_PX: f64 = 748.0;
const SUN_D: f64 = 40000.0;
// The valley floor plane, this far below the eye.
const FLOOR_DROP: f64 = 1300.0;

fn rgb(r: f64, g: f64, b: f64) -> Color {
    let c = |x: f64| x.clamp(0.0, 254.0) as u8;
    Color { red: c(r), green: c(g), blue: c(b) }
}

/// The glow that the tone curve light / (light + 1/32) shows as this byte.
fn shows(byte: f64) -> f64 {
    let t = (byte / 255.0).clamp(0.0, 0.969);
    255.0 * t / (32.0 * (1.0 - t))
}

fn glow_for(r: f64, g: f64, b: f64) -> Color {
    rgb(shows(r), shows(g), shows(b))
}

fn none() -> Color {
    rgb(0.0, 0.0, 0.0)
}

fn i(x: f64) -> i16 {
    x.round().clamp(-32700.0, 32700.0) as i16
}

fn pt(x: f64, y: f64, z: f64) -> Point {
    Point { x: i(x), y: i(y), z: i(z) }
}

fn sx(px: f64, d: f64) -> f64 {
    EX + (px - 960.0) * d / F
}

fn sy(py: f64, d: f64) -> f64 {
    EY + (540.0 - py) * d / F
}

fn floor_y() -> f64 {
    EY - FLOOR_DROP
}

/// A block between world corners; never flat.
fn block(t: &mut Vec<Thing>, x0: f64, x1: f64, y0: f64, y1: f64, z0: f64, z1: f64, color: Color, gloss: u8, glow: Color) {
    let (a, b) = (i(x0.min(x1)), i(x0.max(x1)));
    let (c, d) = (i(y0.min(y1)), i(y0.max(y1)));
    let (e, f) = (i(z0.min(z1)), i(z0.max(z1)));
    let b = if b <= a { a + 1 } else { b };
    let d = if d <= c { c + 1 } else { d };
    let f = if f <= e { e + 1 } else { f };
    let shape = Shape::Block { low: Point { x: a, y: c, z: e }, high: Point { x: b, y: d, z: f } };
    t.push(Thing { shape, color, gloss, glow });
}

/// A block covering a screen rectangle at depth d, `deep` units thick.
fn card(t: &mut Vec<Thing>, px0: f64, px1: f64, py0: f64, py1: f64, d: f64, deep: f64, color: Color, gloss: u8, glow: Color) {
    block(t, sx(px0, d), sx(px1, d), sy(py1, d), sy(py0, d), EZ + d, EZ + d + deep, color, gloss, glow);
}

fn ball(t: &mut Vec<Thing>, x: f64, y: f64, z: f64, r: f64, color: Color, gloss: u8, glow: Color) {
    let radius = r.max(1.0).min(32000.0) as i16;
    t.push(Thing { shape: Shape::Ball { center: pt(x, y, z), radius }, color, gloss, glow });
}

fn lerp(a: f64, b: f64, s: f64) -> f64 {
    a + (b - a) * s
}

fn smooth(a: f64, b: f64, x: f64) -> f64 {
    let s = ((x - a) / (b - a)).clamp(0.0, 1.0);
    s * s * (3.0 - 2.0 * s)
}

/// Piecewise-linear lookup over (x, y) knots.
fn curve(knots: &[(f64, f64)], x: f64) -> f64 {
    if x <= knots[0].0 {
        return knots[0].1;
    }
    for k in 1..knots.len() {
        if x <= knots[k].0 {
            let (a, b) = (knots[k - 1], knots[k]);
            return lerp(a.1, b.1, (x - a.0) / (b.0 - a.0));
        }
    }
    knots[knots.len() - 1].1
}

/// Smooth value noise in 2D, from 0 to 1.
fn noise(x: f64, y: f64, seed: i64) -> f64 {
    let (fx, fy) = (x.floor(), y.floor());
    let (ix, iy) = (fx as i64, fy as i64);
    let ease = |t: f64| t * t * (3.0 - 2.0 * t);
    let (u, w) = (ease(x - fx), ease(y - fy));
    let h = |a: i64, b: i64| hash(a * 7919 + b * 104729 + seed * 1299709);
    let top = lerp(h(ix, iy), h(ix + 1, iy), u);
    let bot = lerp(h(ix, iy + 1), h(ix + 1, iy + 1), u);
    lerp(top, bot, w)
}

fn fbm(x: f64, y: f64, seed: i64) -> f64 {
    (noise(x, y, seed) * 0.5 + noise(2.03 * x, 2.03 * y, seed + 1) * 0.3 + noise(4.1 * x, 4.1 * y, seed + 2) * 0.2).clamp(0.0, 1.0)
}

/// The nearest centre of a pointy-top hex lattice with this pitch, and how far inside its cell p is.
fn hex(u: f64, v: f64, pitch: f64) -> (i64, i64, f64) {
    let rs = pitch * 0.8660254;
    let j0 = (v / rs).round() as i64;
    let (mut best, mut bi, mut bj): (f64, i64, i64) = (1.0e18, 0, 0);
    for j in j0 - 1..j0 + 2 {
        let shift = if (j % 2 + 2) % 2 == 1 { 0.5 * pitch } else { 0.0 };
        let i0 = ((u - shift) / pitch).round() as i64;
        for ii in i0 - 1..i0 + 2 {
            let (cx, cy) = (ii as f64 * pitch + shift, j as f64 * rs);
            let dd = (u - cx) * (u - cx) + (v - cy) * (v - cy);
            if dd < best {
                best = dd;
                bi = ii;
                bj = j;
            }
        }
    }
    let shift = if (bj % 2 + 2) % 2 == 1 { 0.5 * pitch } else { 0.0 };
    let (dx, dy) = ((u - (bi as f64 * pitch + shift)).abs(), (v - bj as f64 * rs).abs());
    let metric = dx.max(0.5 * dx + 0.8660254 * dy);
    (bi, bj, 0.5 * pitch - metric)
}

fn sun_center() -> (f64, f64, f64, f64) {
    let (cx, cy, cz) = (sx(SUN_PX, SUN_D), sy(SUN_PY, SUN_D), EZ + SUN_D);
    let dist = ((cx - EX) * (cx - EX) + (cy - EY) * (cy - EY) + (cz - EZ) * (cz - EZ)).sqrt();
    let tan = SUN_R_PX / F;
    (cx, cy, cz, dist * tan / (1.0 + tan * tan).sqrt())
}

/// Where the ray through a pixel meets the sun ball, as a depth along z.
fn sun_hit(px: f64, py: f64) -> Option<f64> {
    let (cx, cy, cz, r) = sun_center();
    let (dx, dy, dz) = ((px - 960.0) / F, (540.0 - py) / F, 1.0);
    let (ox, oy, oz) = (EX - cx, EY - cy, EZ - cz);
    let a = dx * dx + dy * dy + dz * dz;
    let b = 2.0 * (ox * dx + oy * dy + oz * dz);
    let c = ox * ox + oy * oy + oz * oz - r * r;
    let disc = b * b - 4.0 * a * c;
    if disc < 0.0 {
        return None;
    }
    Some((-b - disc.sqrt()) / (2.0 * a))
}

fn asin(x: f64) -> f64 {
    x.atan2((1.0 - x * x).max(0.0).sqrt())
}

/// The honeycomb's colour at a pixel, as the bytes it should show.
fn dome_color(px: f64, py: f64) -> (f64, f64, f64) {
    let (ox, oy) = (px - SUN_PX, py - SUN_PY);
    let rho = ((ox * ox + oy * oy).sqrt() / SUN_R_PX).min(0.999);
    let warp = if rho > 1e-3 { asin(rho) / rho } else { 1.0 };
    let (u, v) = (ox * warp, oy * warp);
    // modules, about 236 px across at the centre, with one dark empty cell where the reference has it
    let (mi, mj, edge) = hex(u, v, 236.0);
    let (di, dj, _) = {
        let (dox, doy) = (1320.0 - SUN_PX, 308.0 - SUN_PY);
        let dr = ((dox * dox + doy * doy).sqrt() / SUN_R_PX).min(0.999);
        let dw = asin(dr) / dr;
        hex(dox * dw, doy * dw, 236.0)
    };
    // limb: amber centre, orange then red-copper rim
    let l = rho * rho;
    let mut r = lerp(252.0, 228.0, smooth(0.55, 1.0, rho));
    let mut g = lerp(222.0, 140.0, l) - 40.0 * smooth(0.85, 1.0, rho);
    let mut b = lerp(124.0, 64.0, l) - 20.0 * smooth(0.85, 1.0, rho);
    // brighter low down, where the dawn air is lit through
    let low = smooth(150.0, 480.0, py);
    g += 18.0 * low;
    b += 30.0 * low;
    // each module its own brightness and temperature; pillow glow toward each module's middle
    let tone = hash(mi * 131 + mj * 977 + 5);
    let pillow = smooth(0.0, 95.0, edge);
    let k = 0.74 + 0.14 * tone + 0.16 * pillow;
    r *= 0.97 + 0.03 * k;
    g *= k;
    b *= k * (0.92 + 0.12 * tone);
    // the small honeycomb inside each module
    let (si, sj, sedge) = hex(u, v, 24.0);
    let fleck = hash(si * 7349 + sj * 31337 + 11) - 0.5;
    let mottle = fbm(u * 0.012, v * 0.012, 3) - 0.5;
    g *= 1.0 + 0.10 * fleck + 0.16 * mottle - 0.06 * (1.0 - smooth(0.0, 2.5, sedge));
    b *= 1.0 + 0.14 * fleck + 0.2 * mottle;
    // the copper frame between modules
    let frame = 1.0 - smooth(5.0, 9.0, edge * warp.min(1.5));
    r = lerp(r, 205.0 - 30.0 * l, frame);
    g = lerp(g, 108.0 - 30.0 * l, frame);
    b = lerp(b, 62.0 - 15.0 * l, frame);
    if mi == di && mj == dj && edge > 7.0 {
        r = 92.0;
        g = 66.0;
        b = 52.0;
    }
    (r, g, b)
}

fn dome(t: &mut Vec<Thing>) {
    let (cx, cy, cz, rad) = sun_center();
    // the ball itself shows only as the thin limb the panels leave
    ball(t, cx, cy, cz, rad, rgb(0.0, 0.0, 0.0), 0, glow_for(206.0, 92.0, 46.0));
    // the panels share one plane just in front of the ball, so no seams show between them
    let plane = (cz - EZ) - rad - 150.0;
    let step = 3.0;
    let mut py: f64 = 0.0;
    while py < 560.0 {
        let mut px: f64 = SUN_PX - SUN_R_PX;
        while px < SUN_PX + SUN_R_PX {
            let (qx, qy) = (px + 0.5 * step, py + 0.5 * step);
            let rr = ((qx - SUN_PX) * (qx - SUN_PX) + (qy - SUN_PY) * (qy - SUN_PY)).sqrt();
            if rr < SUN_R_PX + 40.0 {
                match sun_hit(qx, qy) {
                    Some(_) => {
                        let (r, g, b) = dome_color(qx, qy);
                        let d = plane;
                        let pad = 0.0;
                        card(t, px - pad, px + step + pad, py - pad, py + step + pad, d, 30.0, rgb(0.0, 0.0, 0.0), 0, glow_for(r, g, b));
                    }
                    None => {}
                }
            }
            px += step;
        }
        py += step;
    }
}

fn sky(t: &mut Vec<Thing>) {
    let d = 56000.0;
    let (w, h) = (8.0, 4.0);
    let mut py: f64 = 0.0;
    while py < 640.0 {
        let mut px: f64 = 0.0;
        while px < 1920.0 {
            let (qx, qy) = (px + 0.5 * w, py + 0.5 * h);
            let rr = ((qx - SUN_PX) * (qx - SUN_PX) + (qy - SUN_PY) * (qy - SUN_PY)).sqrt() / SUN_R_PX;
            if rr > 0.96 {
                let v = qy / 640.0;
                // grey-warm dawn sky, warmer and brighter toward the horizon and around the disc
                let mut r = lerp(150.0, 222.0, v);
                let mut g = lerp(140.0, 196.0, v);
                let mut b = lerp(136.0, 170.0, v);
                let halo = 1.0 - smooth(1.0, 1.45, rr);
                r = lerp(r, 246.0, 0.8 * halo);
                g = lerp(g, 186.0, 0.8 * halo);
                b = lerp(b, 120.0, 0.8 * halo);
                // streaky cloud deck, darker and bluer, mostly to the right and up high
                let streak = fbm(qx * 0.0035, qy * 0.03, 41);
                let side = smooth(1500.0, 1700.0, qx) + 0.6 * (1.0 - smooth(80.0, 260.0, qx));
                let cloud = smooth(0.45, 0.75, streak) * (0.35 + 0.65 * side.min(1.0)) * (1.0 - smooth(380.0, 520.0, qy));
                r = lerp(r, 92.0, 0.75 * cloud);
                g = lerp(g, 90.0, 0.75 * cloud);
                b = lerp(b, 98.0, 0.75 * cloud);
                let lit = smooth(0.62, 0.7, streak) * (1.0 - smooth(0.68, 0.8, streak)) * side.min(1.0);
                r += 40.0 * lit;
                g += 28.0 * lit;
                b += 14.0 * lit;
                card(t, px, px + w, py, py + h, d, 300.0, rgb(0.0, 0.0, 0.0), 0, glow_for(r, g, b));
            }
            px += w;
        }
        py += h;
    }
}

/// A range of hills: columns whose tops follow a crest line, falling away toward the eye.
fn range(t: &mut Vec<Thing>, crest: &[(f64, f64)], d: f64, deep: f64, rows: i64, albedo: (f64, f64, f64), haze: (f64, f64, f64), rough: f64, seed: i64) {
    let step = 6.0;
    let mut px: f64 = 0.0;
    while px < 1920.0 {
        for k in 0..rows {
            let dk = d - deep * k as f64 / rows as f64;
            let qx = px + 0.5 * step;
            let jag = rough * (fbm(qx * 0.02, k as f64 * 0.7, seed) - 0.5) + 0.4 * rough * (fbm(qx * 0.09, 3.0 + k as f64, seed + 5) - 0.5);
            let row = curve(crest, qx) + jag + 9.0 * (k * k) as f64;
            let top = sy(row, dk);
            let near = k as f64 / rows as f64;
            let hz = (1.0 - 0.1 * near, 1.0 - 0.1 * near, 1.0 - 0.08 * near);
            let tex = 0.85 + 0.3 * fbm(qx * 0.05, row * 0.05, seed + 9);
            let colr = rgb(albedo.0 * tex, albedo.1 * tex, albedo.2 * tex);
            let glow = glow_for(haze.0 * hz.0, haze.1 * hz.1, haze.2 * hz.2);
            block(t, sx(px, dk), sx(px + step, dk) + 1.0, floor_y() - 50.0, top, EZ + dk - deep / rows as f64, EZ + dk, colr, 0, glow);
        }
        px += step;
    }
}

fn ranges(t: &mut Vec<Thing>) {
    // the far range, which hides the lower part of the disc
    let far = [(0.0, 312.0), (100.0, 330.0), (200.0, 360.0), (300.0, 376.0), (400.0, 390.0), (480.0, 402.0), (560.0, 430.0),
        (640.0, 452.0), (700.0, 462.0), (800.0, 470.0), (900.0, 488.0), (980.0, 500.0), (1100.0, 494.0), (1200.0, 488.0),
        (1300.0, 484.0), (1400.0, 478.0), (1500.0, 484.0), (1600.0, 478.0), (1700.0, 470.0), (1800.0, 468.0), (1920.0, 464.0)];
    range(t, &far, 21500.0, 2400.0, 5, (46.0, 42.0, 38.0), (82.0, 74.0, 66.0), 14.0, 21);
    let mid = [(0.0, 505.0), (300.0, 522.0), (600.0, 540.0), (900.0, 556.0), (1200.0, 545.0), (1500.0, 538.0), (1920.0, 528.0)];
    range(t, &mid, 18500.0, 1800.0, 4, (64.0, 64.0, 58.0), (118.0, 118.0, 112.0), 22.0, 45);
    let near = [(0.0, 566.0), (400.0, 582.0), (800.0, 592.0), (1200.0, 600.0), (1600.0, 590.0), (1920.0, 598.0)];
    range(t, &near, 15500.0, 1500.0, 4, (70.0, 72.0, 62.0), (138.0, 140.0, 134.0), 16.0, 43);
}

/// The valley floor: terraced fields, paddies and the river, in rows of blocks.
fn valley(t: &mut Vec<Thing>) {
    let river = [(600.0, 812.0), (700.0, 800.0), (800.0, 776.0), (900.0, 762.0), (960.0, 772.0), (1000.0, 800.0), (985.0, 840.0), (1020.0, 880.0)];
    let mut d: f64 = 5600.0;
    while d < 14000.0 {
        let dd = d * 0.045;
        let step = 10.0;
        let mut px: f64 = 0.0;
        while px < 1920.0 {
            let qx = px + 0.5 * step;
            let row = 540.0 + F * FLOOR_DROP / (d + 0.5 * dd);
            // terraces: each field a step a little above or below its neighbours
            let field = hash((qx / 90.0).floor() as i64 * 31 + (d / 400.0).floor() as i64 * 977);
            let lift = 6.0 * field + 4.0 * fbm(qx * 0.01, d * 0.002, 7);
            let far = smooth(6000.0, 14000.0, d);
            let haze = glow_for(lerp(60.0, 140.0, far), lerp(62.0, 140.0, far), lerp(58.0, 134.0, far));
            // the river winds through the near flats; paddy water catches the dawn farther out
            let rx = curve(&river, row);
            let in_river = (qx - rx).abs() < 18.0 + 10.0 * fbm(row * 0.05, 1.0, 9) && row > 755.0 && row < 885.0;
            let paddy = field > 0.55 && d > 8500.0 && fbm(qx * 0.004, d * 0.0004, 3) > 0.45;
            let (colr, gloss): (Color, u8) = if in_river {
                (rgb(170.0, 180.0, 190.0), 250)
            } else if paddy {
                (rgb(110.0, 125.0, 138.0), 225)
            } else {
                let g = 0.85 + 0.3 * fbm(qx * 0.03, d * 0.004, 17);
                (rgb(78.0 * g, 86.0 * g, 58.0 * g), 0)
            };
            let top = floor_y() + lift - if in_river { 6.0 } else { 0.0 };
            block(t, sx(px, d), sx(px + step, d) + 2.0, floor_y() - 200.0, top, EZ + d, EZ + d + dd, colr, gloss, haze);
            px += step;
        }
        d += dd;
    }
}

/// The knoll the village climbs, on the left.
fn knoll_top(px: f64, d: f64) -> f64 {
    let crest = [(0.0, 718.0), (200.0, 724.0), (400.0, 745.0), (600.0, 770.0), (800.0, 802.0), (920.0, 845.0), (990.0, 900.0)];
    let row = curve(&crest, px) + 18.0 * (fbm(px * 0.01, 2.0, 61) - 0.5);
    let peak = sy(row, 6600.0) - floor_y();
    let fall = (d - 6600.0) / 1700.0;
    floor_y() + (peak * (1.0 - fall * fall)).max(0.0) + if px > 990.0 { -999.0 } else { 0.0 }
}

fn knoll(t: &mut Vec<Thing>) {
    let step = 8.0;
    let mut d: f64 = 4950.0;
    while d < 8300.0 {
        let mut px: f64 = 0.0;
        while px < 1000.0 {
            let top = knoll_top(px + 0.5 * step, d + 150.0);
            if top > floor_y() {
                let g = 0.8 + 0.4 * fbm(px * 0.02, d * 0.003, 63);
                let grass = rgb(62.0 * g, 74.0 * g, 40.0 * g);
                block(t, sx(px, d), sx(px + step, d) + 2.0, floor_y() - 100.0, top, EZ + d, EZ + d + 300.0, grass, 0, glow_for(40.0, 42.0, 36.0));
            }
            px += step;
        }
        d += 300.0;
    }
}

fn house(t: &mut Vec<Thing>, x: f64, base: f64, z: f64, w: f64, dz: f64, h: f64, tone: f64) {
    let wall = rgb(232.0 * tone, 236.0 * tone, 240.0 * tone);
    let tile = rgb(48.0, 44.0, 46.0);
    block(t, x - w / 2.0, x + w / 2.0, base - 20.0, base + h, z - dz / 2.0, z + dz / 2.0, wall, 0, glow_for(96.0, 98.0, 102.0));
    for s in 0..4 {
        let f = s as f64;
        let inset = w * (0.04 * (1.0 - f) + 0.11 * f);
        block(t, x - w / 2.0 + inset - 4.0, x + w / 2.0 - inset + 4.0, base + h + f * h * 0.11, base + h + (f + 1.0) * h * 0.11,
            z - dz / 2.0 - 4.0 + f * dz * 0.12, z + dz / 2.0 + 4.0 - f * dz * 0.12, tile, 0, none());
    }
    // a dark window or door on the face we see
    block(t, x - w * 0.12, x + w * 0.05, base + h * 0.1, base + h * 0.55, z - dz / 2.0 - 2.0, z - dz / 2.0 + 1.0, rgb(30.0, 28.0, 28.0), 0, none());
}

fn pine(t: &mut Vec<Thing>, x: f64, base: f64, z: f64, h: f64, seed: i64) {
    let leaf = rgb(22.0, 34.0, 24.0);
    block(t, x - h * 0.03, x + h * 0.03, base - 5.0, base + h * 0.3, z - h * 0.03, z + h * 0.03, rgb(40.0, 30.0, 24.0), 0, none());
    for k in 1..9 {
        let f = k as f64 / 9.0;
        let r = h * 0.22 * (1.0 - f) + h * 0.02;
        let j = 0.04 * h * (hash(seed * 17 + k) - 0.5);
        ball(t, x + j, base + h * (0.2 + 0.8 * f), z, r, leaf, 0, glow_for(18.0, 22.0, 18.0));
    }
}

fn village(t: &mut Vec<Thing>) {
    let mut n: i64 = 0;
    let mut placed = 0;
    while placed < 46 && n < 400 {
        n += 1;
        let px = 250.0 + 760.0 * hash(n * 3 + 1);
        let d = 5300.0 + 2600.0 * hash(n * 3 + 2);
        let base = knoll_top(px, d);
        if base <= floor_y() + 30.0 {
            continue;
        }
        let row = 540.0 - (base - EY) * F / d;
        if row < 715.0 || row > 880.0 {
            continue;
        }
        let u = d / F;
        let w = (40.0 + 16.0 * hash(n * 5)) * u;
        let h = (24.0 + 8.0 * hash(n * 7)) * u;
        house(t, sx(px, d), base - 2.0, EZ + d, w, w * 0.7, h, 0.88 + 0.12 * hash(n * 11));
        placed += 1;
    }
    // a few out on the flats by the river
    for k in 0..8 {
        let px = 960.0 + 140.0 * hash(k * 13 + 500);
        let d = 7200.0 + 1800.0 * hash(k * 13 + 501);
        let u = d / F;
        let w = (34.0 + 10.0 * hash(k * 13 + 502)) * u;
        house(t, sx(px, d), floor_y() + 4.0, EZ + d, w, w * 0.7, 22.0 * u, 0.9);
    }
    for k in 0..70 {
        let px = 20.0 + 980.0 * hash(k * 19 + 900);
        let d = 5100.0 + 3000.0 * hash(k * 19 + 901);
        let base = knoll_top(px, d);
        if base <= floor_y() + 20.0 {
            continue;
        }
        let u = d / F;
        pine(t, sx(px, d), base - 2.0, EZ + d, (38.0 + 30.0 * hash(k * 19 + 902)) * u, k);
    }
}

/// The yard: grass lip, stone wall, clothesline, sheets and a leafy plant.
fn yard(t: &mut Vec<Thing>) {
    // grass lip in front of the drop
    let lip = 3000.0;
    let gy = sy(884.0, lip);
    let mut px: f64 = 0.0;
    while px < 1920.0 {
        let g = 0.7 + 0.5 * fbm(px * 0.02, 1.0, 71);
        let rise = 14.0 * fbm(px * 0.01, 2.0, 72);
        block(t, sx(px, lip), sx(px + 4.0, lip) + 1.0, gy - 900.0, gy + rise, EZ + lip - 300.0, EZ + lip, rgb(50.0 * g, 58.0 * g, 34.0 * g), 0, none());
        if hash(px as i64 * 3 + 7) > 0.15 {
            let tuft = 6.0 + 14.0 * hash(px as i64 * 3 + 8);
            block(t, sx(px + 2.0, lip), sx(px + 4.0, lip), gy, gy + rise + tuft, EZ + lip - 30.0, EZ + lip - 28.0, rgb(80.0 * g, 86.0 * g, 40.0), 0, glow_for(14.0, 16.0, 6.0));
        }
        px += 4.0;
    }
    // the stone wall, bottom right
    let wd = 2200.0;
    let mut course = 0;
    let mut top: f64 = 1080.0;
    while top > 935.0 {
        let hgt = 44.0 + 12.0 * hash(course * 41);
        let bottom = top;
        top = bottom - hgt;
        let mut x0: f64 = 900.0 + 60.0 * hash(course * 43);
        let mut s = 0i64;
        while x0 < 1920.0 {
            let w = 90.0 + 80.0 * hash(course * 100 + s);
            let tone = 0.6 + 0.6 * hash(course * 100 + s + 50);
            let jut = 14.0 * hash(course * 100 + s + 70);
            let ragged = 8.0 * hash(course * 100 + s + 90);
            card(t, x0 + 2.0, x0 + w - 2.0, top + 2.0 + ragged, bottom - 2.0, wd - jut, 60.0, rgb(88.0 * tone, 76.0 * tone, 66.0 * tone), 0, none());
            x0 += w;
            s += 1;
        }
        course += 1;
    }
    card(t, 880.0, 1920.0, 912.0, 1080.0, wd + 40.0, 30.0, rgb(24.0, 22.0, 20.0), 0, none());
    // clothesline post and line
    let ld = 2400.0;
    card(t, 1040.0, 1053.0, 622.0, 1000.0, ld, 12.0, rgb(52.0, 34.0, 26.0), 0, none());
    let line = |x: f64| 628.0 + (x - 1046.0) * (395.0 - 628.0) / (1920.0 - 1046.0) + 160.0 * (x - 1046.0) * (1920.0 - x) / (874.0 * 874.0);
    let mut x: f64 = 1046.0;
    while x < 1920.0 {
        let y = line(x + 4.0);
        card(t, x, x + 8.5, y - 1.4, y + 1.4, ld, 2.0, rgb(70.0, 36.0, 30.0), 0, none());
        x += 8.0;
    }
    // sheets: vertical strips with folds, a faint glow for the light coming through
    let sheets: [(f64, f64, f64, f64); 4] = [(1120.0, 1270.0, 885.0, 0.0), (1312.0, 1522.0, 940.0, 1.3), (1490.0, 1690.0, 900.0, 2.1), (1668.0, 1850.0, 842.0, 3.7)];
    let mut n: i64 = 0;
    for which in 0..4 {
        let (a, b, bot, ph) = sheets[which];
        let back = 8.0 * n as f64;
        let mut x: f64 = a;
        while x < b {
            let s = (x - a) / (b - a);
            let fold = (s * 19.0 + ph).sin() * 0.6 + (s * 7.0 + 2.0 * ph).sin() * 0.4;
            let hem = bot - 25.0 + 14.0 * (s * 6.0 + ph).sin() + 8.0 * fold;
            let y0 = line(x + 2.5) + 2.0;
            let shade = 0.88 + 0.12 * fold;
            let d = ld + 6.0 + back + 9.0 * fold;
            card(t, x, x + 5.2, y0, hem, d, 2.0, rgb(226.0 * shade, 232.0 * shade, 236.0 * shade), 0, glow_for(168.0 + 34.0 * fold, 156.0 + 30.0 * fold, 138.0 + 22.0 * fold));
            x += 5.0;
        }
        let mut p: f64 = a + 10.0;
        while p < b {
            let y = line(p);
            card(t, p - 3.0, p + 3.0, y - 8.0, y + 10.0, ld - 4.0, 5.0, rgb(120.0, 46.0, 36.0), 0, none());
            p += 68.0;
        }
        n += 1;
    }
    // the leafy plant at the bottom left, very near, backlit
    let pd = 1300.0;
    let u = pd / F;
    card(t, 160.0, 168.0, 640.0, 1080.0, pd + 40.0, 6.0, rgb(40.0, 44.0, 22.0), 0, none());
    for k in 0..260 {
        let a = hash(k * 29 + 1);
        let b = hash(k * 29 + 2);
        let px = 10.0 + 520.0 * a * (0.4 + 0.6 * b);
        let py = 600.0 + 470.0 * b + 60.0 * (hash(k * 29 + 3) - 0.5);
        let r = (5.0 + 10.0 * hash(k * 29 + 4)) * u;
        let lit = hash(k * 29 + 5);
        let lit = lit * lit;
        let colr = rgb(lerp(36.0, 150.0, lit), lerp(56.0, 150.0, lit), lerp(22.0, 52.0, lit));
        let glow = glow_for(lerp(10.0, 90.0, lit * lit), lerp(14.0, 92.0, lit * lit), lerp(4.0, 20.0, lit * lit));
        let dz = pd + 120.0 * hash(k * 29 + 6);
        ball(t, sx(px, dz), sy(py, dz), EZ + dz, r, colr, 0, glow);
    }
}

/// The maintenance cradle on its two cables, with two workers, small and dark against the disc.
fn cradle(t: &mut Vec<Thing>) {
    let d = 21000.0;
    let dark = rgb(60.0, 40.0, 30.0);
    let yellow = rgb(215.0, 167.0, 44.0);
    let glow0 = none();
    // cables up out of frame
    card(t, 768.0, 770.5, -10.0, 352.0, d, 20.0, dark, 0, glow0);
    card(t, 827.0, 829.5, -10.0, 352.0, d, 20.0, dark, 0, glow0);
    // the hanger bar, deck, rails and a yellow kick plate
    card(t, 750.0, 848.0, 348.0, 352.0, d, 60.0, dark, 0, glow0);
    card(t, 754.0, 846.0, 376.0, 383.0, d - 200.0, 900.0, dark, 0, glow0);
    card(t, 756.0, 844.0, 371.0, 376.0, d - 220.0, 20.0, yellow, 0, glow0);
    card(t, 754.0, 846.0, 360.0, 362.0, d - 220.0, 20.0, dark, 0, glow0);
    for x in [755.0, 790.0, 824.0, 844.0] {
        card(t, x, x + 2.0, 352.0, 376.0, d - 220.0, 20.0, dark, 0, glow0);
    }
    card(t, 812.0, 834.0, 383.0, 392.0, d - 100.0, 400.0, dark, 0, glow0);
    // two workers, backs and sides only: bodies, legs, helmets
    for (x, lean) in [(782.0, 0.0), (806.0, 1.0)] {
        card(t, x - 3.2, x + 3.2, 356.0 + lean, 368.0, d - 260.0, 60.0, rgb(50.0, 46.0, 44.0), 0, glow0);
        card(t, x - 3.0, x - 0.4, 368.0, 376.0, d - 255.0, 40.0, rgb(40.0, 36.0, 34.0), 0, glow0);
        card(t, x + 0.4, x + 3.0, 368.0, 376.0, d - 255.0, 40.0, rgb(40.0, 36.0, 34.0), 0, glow0);
        let u = (d - 240.0) / F;
        ball(t, sx(x, d - 240.0), sy(353.5 + lean, d - 240.0), EZ + d - 240.0, 3.0 * u, yellow, 40, glow0);
    }
}

pub fn scene(width: u16, height: u16) -> Scene {
    let mut things = Vec::new();
    sky(&mut things);
    dome(&mut things);
    cradle(&mut things);
    ranges(&mut things);
    valley(&mut things);
    knoll(&mut things);
    village(&mut things);
    yard(&mut things);
    // the light: low, from behind the dome, so the valley stands in its own shade with lit rims
    let sun = Sun {
        center: pt(-2400.0, 3600.0, 30000.0),
        radius: 900,
        color: rgb(250.0, 176.0, 104.0),
    };
    let k = 17.0;
    let camera = Camera {
        eye: pt(EX, EY, EZ),
        corner: pt(-960.0 * k, 540.0 * k, F * k),
        right: pt(1920.0 * k, 0.0, 0.0),
        down: pt(0.0, -1080.0 * k, 0.0),
    };
    Scene {
        things: untie(things),
        sun,
        sky: rgb(6.0, 5.0, 5.0),
        camera,
        width,
        height,
        noise: crate::tools::random::Random(0).throws(),
    }
}
