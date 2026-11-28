//! Ядро физики Cell Lab EVO на Zig (WASM).

const cfg_mod = @import("config.zig");
const world_mod = @import("world.zig");
const gen_mod = @import("genetics.zig");

const World = world_mod.World;
const EnvConfig = cfg_mod.EnvConfig;
const NO_LINK = cfg_mod.NO_LINK;

fn getEffectiveArmor(w: *const World, c_idx: u32) f32 {
    const c = &w.cells[c_idx];
    if (w.getMode(c).getType() == .keratinocyte) {
        return 0.88 * c.armor;
    }
    var shield: f32 = 0.0;
    var i: usize = 0;
    while (i < c.link_count) : (i += 1) {
        const l = &w.links[c.link_ids[i]];
        const o_idx = if (l.a == c_idx) l.b else l.a;
        const o = &w.cells[o_idx];
        if (w.getMode(o).getType() == .keratinocyte) {
            shield += 0.42 * o.armor;
        }
    }
    return @min(0.72, shield);
}

fn applyArmoredDamage(w: *World, c_idx: u32, raw_dmg: f32, shred_mult: f32) f32 {
    const c = &w.cells[c_idx];
    var blocked: f32 = 0.0;
    if (w.getMode(c).getType() == .keratinocyte) {
        const cur = c.armor;
        blocked = 0.90 * cur;
        c.armor = @max(0.0, cur - raw_dmg * 0.75 * shred_mult);
        if (c.armor <= 0.02) c.energy -= raw_dmg * 0.35;
    } else {
        var q_idx: [24]u32 = undefined;
        var q_dist: [24]u8 = undefined;
        q_idx[0] = c_idx;
        q_dist[0] = 0;
        var q_len: usize = 1;
        var q_head: usize = 0;
        while (q_head < q_len) : (q_head += 1) {
            const cur_i = q_idx[q_head];
            const d = q_dist[q_head];
            if (d >= 4) continue;
            const cur_c = &w.cells[cur_i];
            var i: usize = 0;
            while (i < cur_c.link_count) : (i += 1) {
                const l = &w.links[cur_c.link_ids[i]];
                const o_idx = if (l.a == cur_i) l.b else l.a;
                var seen = false;
                var k: usize = 0;
                while (k < q_len) : (k += 1) {
                    if (q_idx[k] == o_idx) {
                        seen = true;
                        break;
                    }
                }
                if (seen) continue;
                const nd: u8 = d + 1;
                const o = &w.cells[o_idx];
                if (w.getMode(o).getType() == .keratinocyte) {
                    const cur = o.armor;
                    if (cur > 0.01) {
                        const prot: f32 = if (nd == 1) 0.82 else 0.68;
                        const wear: f32 = if (nd == 1) 0.80 else 0.70;
                        const edmg: f32 = if (nd == 1) 0.18 else 0.14;
                        blocked += prot * cur;
                        o.armor = @max(0.0, cur - raw_dmg * wear * shred_mult);
                        o.energy -= raw_dmg * edmg;
                    }
                }
                if (q_len < 24) {
                    q_idx[q_len] = o_idx;
                    q_dist[q_len] = nd;
                    q_len += 1;
                }
            }
        }
        if (blocked > 0.88) blocked = 0.88;
    }
    return raw_dmg * (1.0 - blocked);
}

inline fn gridCoord(val: f32, half: f32, inv_cell: f32, cols: u32) u16 {
    const raw: i32 = @intFromFloat(@floor((val + half) * inv_cell));
    if (raw <= 0) return 0;
    const max_c: i32 = @intCast(cols - 1);
    if (raw >= max_c) return @intCast(max_c);
    return @intCast(raw);
}

pub fn stepWorld(w: *World, cfg: *const EnvConfig, turbo: bool) void {
    w.ticks +%= 1;
    w.ensureGrids();

    const cols = w.grid_cols;
    const half = w.grid_half;
    const inv_cell = w.inv_cell;
    const total_buckets: usize = @as(usize, cols) * @as(usize, cols);

    // Очистка голов пространственной сетки
    for (0..total_buckets) |bi| {
        w.c_head[bi] = NO_LINK;
        w.f_head[bi] = NO_LINK;
    }

    // Приток еды с масштабированием по площади чашки
    const r_ratio = w.radius / 540.0;
    const area_f = @round(r_ratio * @sqrt(r_ratio));
    const area_scale: u32 = @intFromFloat(cfg_mod.clampf(area_f, 1.0, 8.0));
    var fs: u32 = 0;
    while (fs < area_scale) : (fs += 1) {
        if (w.rng.float() < cfg.food_rate and w.food_count < w.max_food) {
            w.spawnFoodRandom(0.55, false);
        }
    }

    // Броуновское движение еды + укладка в f_head/f_next
    const max_food_r = @max(10.0, w.radius - 10.0);
    const max_food_r2 = max_food_r * max_food_r;
    var fi: u32 = 0;
    while (fi < w.food_count) : (fi += 1) {
        const fd = &w.foods[fi];
        fd.vx = fd.vx * 0.92 + (w.rng.float() - 0.5) * 0.14;
        fd.vy = fd.vy * 0.92 + (w.rng.float() - 0.5) * 0.14;
        fd.x += fd.vx;
        fd.y += fd.vy;
        const d2 = fd.x * fd.x + fd.y * fd.y;
        if (d2 > max_food_r2) {
            const d = @sqrt(d2);
            fd.x = (fd.x / d) * max_food_r;
            fd.y = (fd.y / d) * max_food_r;
            fd.vx *= -0.5;
            fd.vy *= -0.5;
        }
        const gx = gridCoord(fd.x, half, inv_cell, cols);
        const gy = gridCoord(fd.y, half, inv_cell, cols);
        const b_idx: usize = @as(usize, gy) * @as(usize, cols) + @as(usize, gx);
        w.f_next[fi] = w.f_head[b_idx];
        w.f_head[b_idx] = fi;
    }

    // Обновление зон радиации
    var ri: u32 = w.rad_count;
    while (ri > 0) {
        ri -= 1;
        w.rad_zones[ri].life -= 0.0018;
        if (w.rad_zones[ri].life <= 0.0) {
            w.rad_count -= 1;
            w.rad_zones[ri] = w.rad_zones[w.rad_count];
        }
    }

    // Обновление химических облаков
    var chi: u32 = w.chem_count;
    while (chi > 0) {
        chi -= 1;
        w.chems[chi].life -= 0.0045;
        w.chems[chi].r += 0.14;
        if (w.chems[chi].life <= 0.0) {
            w.chem_count -= 1;
            w.chems[chi] = w.chems[w.chem_count];
        }
    }

    // Укладка клеток в c_head/c_next
    var ci: u32 = 0;
    while (ci < w.cell_count) : (ci += 1) {
        const c = &w.cells[ci];
        const gx = gridCoord(c.x, half, inv_cell, cols);
        const gy = gridCoord(c.y, half, inv_cell, cols);
        c.gx = gx;
        c.gy = gy;
        const b_idx: usize = @as(usize, gy) * @as(usize, cols) + @as(usize, gx);
        w.c_next[ci] = w.c_head[b_idx];
        w.c_head[b_idx] = ci;
    }

    // 1. Сигналы S1..S4
    ci = 0;
    while (ci < w.cell_count) : (ci += 1) {
        const c = &w.cells[ci];
        const mode = w.getMode(c);
        c.signals[0] *= 0.82;
        c.signals[1] *= 0.82;
        c.signals[2] *= 0.82;
        c.signals[3] *= 0.82;

        const ct = mode.getType();
        if (ct == .neurocyte) {
            const raw_in = c.signals[@min(@as(usize, 3), mode.sig_in)];
            const raw_freq_in = c.signals[mode.effSigInFreq()];
            const mult = mode.sig_mult;
            const bias = mode.sig_bias;
            const f_mult = mode.freq_mult;
            var out: f32 = 0.0;

            switch (mode.neuro_mode) {
                0 => {
                    // osc
                    const gate: f32 = if (@abs(mult) < 0.05) 1.0 else cfg_mod.clampf(raw_in * mult + bias, 0.0, 1.5);
                    const freq_scale: f32 = @max(0.1, 1.0 + raw_freq_in * f_mult);
                    const base_freq: f32 = if (mode.osc_freq > 0.0) mode.osc_freq else 1.0;
                    if (!c.has_osc_phase) {
                        c.osc_phase = @as(f32, @floatFromInt(c.age)) * 0.08 * base_freq;
                        c.has_osc_phase = true;
                    }
                    c.osc_phase += 0.08 * base_freq * freq_scale;
                    out = @sin(c.osc_phase) * gate;
                },
                1 => {
                    // amp
                    const eff_m: f32 = if (@abs(mult) < 0.01) 1.0 else mult;
                    out = cfg_mod.tanhf(raw_in * eff_m + bias);
                },
                2 => {
                    // thresh
                    const eff_m: f32 = if (@abs(mult) < 0.01) 1.0 else mult;
                    const act = raw_in * eff_m + bias;
                    out = if (act >= 0.45) 1.0 else (if (act <= -0.45) -1.0 else 0.0);
                },
                else => {
                    // memory
                    const eff_m: f32 = if (@abs(mult) < 0.01) 1.0 else mult;
                    const drive = raw_in * eff_m + bias;
                    c.mem = cfg_mod.clampf(c.mem * 0.965 + drive * 0.075, -1.0, 1.0);
                    out = c.mem;
                },
            }
            c.signals[@min(@as(usize, 3), mode.sig_out)] = out;
            c.energy -= @abs(out) * 0.00018;
        } else if (ct == .stereocyte) {
            if (turbo and (((w.ticks +% c.id) & 1) != 0)) continue;
            const fx = @cos(c.angle);
            const fy = @sin(c.angle);
            const rx = -fy;
            const ry = fx;
            var steer: f32 = 0.0;
            const range2: f32 = 380.0 * 380.0;
            const r_cells: i32 = 9;
            const gx0: u32 = @intCast(@max(0, @as(i32, c.gx) - r_cells));
            const gx1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gx) + r_cells));
            const gy0: u32 = @intCast(@max(0, @as(i32, c.gy) - r_cells));
            const gy1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gy) + r_cells));

            if (mode.sense_target == 0) {
                // food + smell
                var gy = gy0;
                while (gy <= gy1) : (gy += 1) {
                    const row = gy * cols;
                    var gx = gx0;
                    while (gx <= gx1) : (gx += 1) {
                        var f_idx = w.f_head[row + gx];
                        while (f_idx != NO_LINK) : (f_idx = w.f_next[f_idx]) {
                            const fd = &w.foods[f_idx];
                            const dx = fd.x - c.x;
                            const dy = fd.y - c.y;
                            const d2 = dx * dx + dy * dy;
                            if (d2 < range2 and d2 > 4.0) {
                                const d = @sqrt(d2);
                                steer += ((dx * rx + dy * ry) / d) * (2600.0 / (d2 + 450.0));
                            }
                        }
                    }
                }
                var k: u32 = 0;
                while (k < w.chem_count) : (k += 1) {
                    const ch = &w.chems[k];
                    if (ch.chem_type != 1) continue;
                    const dx = ch.x - c.x;
                    const dy = ch.y - c.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < range2 and d2 > 4.0) {
                        const d = @sqrt(d2);
                        steer += ((dx * rx + dy * ry) / d) * (1200.0 / (d2 + 300.0)) * ch.life;
                    }
                }
            } else if (mode.sense_target == 1) {
                // cell
                const my_gid = w.genomes[c.genome_slot].id;
                var gy = gy0;
                while (gy <= gy1) : (gy += 1) {
                    const row = gy * cols;
                    var gx = gx0;
                    while (gx <= gx1) : (gx += 1) {
                        var o_idx = w.c_head[row + gx];
                        while (o_idx != NO_LINK) : (o_idx = w.c_next[o_idx]) {
                            const o = &w.cells[o_idx];
                            if (w.genomes[o.genome_slot].id == my_gid) continue;
                            const dx = o.x - c.x;
                            const dy = o.y - c.y;
                            const d2 = dx * dx + dy * dy;
                            if (d2 < range2 and d2 > 4.0) {
                                const d = @sqrt(d2);
                                steer += ((dx * rx + dy * ry) / d) * (1800.0 / (d2 + 300.0));
                            }
                        }
                    }
                }
            } else {
                steer = @sin(c.angle);
            }
            c.signals[@min(@as(usize, 3), mode.sig_out)] = cfg_mod.tanhf(steer * 1.15);
        } else if (ct == .senseocyte) {
            if (turbo and (((w.ticks +% c.id) & 1) != 0)) continue;
            var val: f32 = 0.0;
            const range2: f32 = 170.0 * 170.0;
            const r_cells: i32 = 4;
            const gx0: u32 = @intCast(@max(0, @as(i32, c.gx) - r_cells));
            const gx1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gx) + r_cells));
            const gy0: u32 = @intCast(@max(0, @as(i32, c.gy) - r_cells));
            const gy1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gy) + r_cells));

            if (mode.sense_target == 2) {
                val = @min(1.0, cfg_mod.getLightAt(cfg, c.x, c.y, w.radius));
            } else if (mode.sense_target == 0) {
                var gy = gy0;
                while (gy <= gy1) : (gy += 1) {
                    const row = gy * cols;
                    var gx = gx0;
                    while (gx <= gx1) : (gx += 1) {
                        var f_idx = w.f_head[row + gx];
                        while (f_idx != NO_LINK) : (f_idx = w.f_next[f_idx]) {
                            const fd = &w.foods[f_idx];
                            const dx = fd.x - c.x;
                            const dy = fd.y - c.y;
                            if (dx * dx + dy * dy < range2) val += 0.25;
                        }
                    }
                }
            } else {
                const my_gid = w.genomes[c.genome_slot].id;
                var gy = gy0;
                while (gy <= gy1) : (gy += 1) {
                    const row = gy * cols;
                    var gx = gx0;
                    while (gx <= gx1) : (gx += 1) {
                        var o_idx = w.c_head[row + gx];
                        while (o_idx != NO_LINK) : (o_idx = w.c_next[o_idx]) {
                            const o = &w.cells[o_idx];
                            if (w.genomes[o.genome_slot].id != my_gid) {
                                const dx = o.x - c.x;
                                const dy = o.y - c.y;
                                if (dx * dx + dy * dy < range2) val += 0.35;
                            }
                        }
                    }
                }
            }
            c.signals[@min(@as(usize, 3), mode.sig_out)] = @min(1.0, val);
        }
    }

    // 2. Жёсткие связи Adhesin (5 итераций)
    var iter: u32 = 0;
    while (iter < 5) : (iter += 1) {
        var li: u32 = w.link_count;
        while (li > 0) {
            li -= 1;
            const l = &w.links[li];
            const a = &w.cells[l.a];
            const b = &w.cells[l.b];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = @max(0.001, cfg_mod.hypotf(dx, dy));
            const split_ease: f32 = if (a.split_anim > 0.0 and a.split_partner_id == b.id)
                (1.0 - a.split_anim * 0.44)
            else
                1.0;
            const target = (a.r + b.r) * (1.0 + l.stretch_offset) * split_ease;
            const ma = w.getMode(a);
            const mb = w.getMode(b);
            const is_bone = ma.getType() == .osteocyte or mb.getType() == .osteocyte;
            if (iter == 0 and dist > target * (if (is_bone) @as(f32, 8.5) else @as(f32, 4.6))) {
                w.removeLinkAt(li);
                continue;
            }
            const nx = dx / dist;
            const ny = dy / dist;
            const inv_as: f32 = if (a.grip > 0.15) 1.0 / (1.0 + a.grip * 6.0) else 1.0;
            const inv_bs: f32 = if (b.grip > 0.15) 1.0 / (1.0 + b.grip * 6.0) else 1.0;
            const w_as = (2.0 * inv_as) / (inv_as + inv_bs);
            const w_bs = (2.0 * inv_bs) / (inv_as + inv_bs);
            const corr = (dist - target) * (if (is_bone) @as(f32, 0.62) else @as(f32, 0.42));
            a.x += nx * corr * w_as;
            a.y += ny * corr * w_as;
            b.x -= nx * corr * w_bs;
            b.y -= ny * corr * w_bs;

            if (iter == 0) {
                const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                a.vx += nx * vn * 0.35;
                a.vy += ny * vn * 0.35;
                b.vx -= nx * vn * 0.35;
                b.vy -= ny * vn * 0.35;

                const pa = ma.nutrient_priority;
                const pb = mb.nutrient_priority;
                const total_e = a.energy + b.energy;
                const floor_e = @min(0.42, total_e * 0.45);
                const surplus = @max(0.0, total_e - floor_e * 2.0);
                const desired_a = floor_e + surplus * (pa / @max(0.01, pa + pb));
                var flow = (desired_a - a.energy) * 0.24;
                if (a.energy < 0.78 and b.energy > 1.3) flow += 0.018;
                if (b.energy < 0.78 and a.energy > 1.3) flow -= 0.018;
                if (ma.getType() == .lipocyte and b.energy < 1.1 and a.energy > 1.2) flow -= 0.02;
                if (mb.getType() == .lipocyte and a.energy < 1.1 and b.energy > 1.2) flow += 0.02;
                const is_vasc = ma.getType() == .vasculocyte or mb.getType() == .vasculocyte;
                if (is_vasc) flow = (desired_a - a.energy) * 0.45;
                const max_flow: f32 = if (is_vasc) 0.24 else (if (ma.getType() == .lipocyte or mb.getType() == .lipocyte) 0.012 else 0.065);
                flow = cfg_mod.clampf(flow, -max_flow, max_flow);
                a.energy += flow;
                b.energy -= flow;

                for (0..4) |s| {
                    const avg = (a.signals[s] + b.signals[s]) * 0.5;
                    const sig_k: f32 = if (is_vasc) 0.96 else 0.72;
                    a.signals[s] += (avg - a.signals[s]) * sig_k;
                    b.signals[s] += (avg - b.signals[s]) * sig_k;
                }

                var bend_target: f32 = 0.0;
                if (ma.getType() == .myocyte) bend_target += a.signals[@min(@as(usize, 3), ma.sig_in)] * ma.sig_mult * 0.52;
                if (mb.getType() == .myocyte) bend_target -= b.signals[@min(@as(usize, 3), mb.sig_in)] * mb.sig_mult * 0.52;
                bend_target = cfg_mod.clampf(bend_target, -0.95, 0.95);
                l.bend_offset = l.bend_offset + (bend_target - l.bend_offset) * 0.36;

                var stretch_target: f32 = 0.0;
                if (ma.getType() == .myocyte) stretch_target += a.signals[ma.effSigInContract()] * ma.myo_contract * 0.12;
                if (mb.getType() == .myocyte) stretch_target += b.signals[mb.effSigInContract()] * mb.myo_contract * 0.12;
                stretch_target = cfg_mod.clampf(stretch_target, -0.38, 0.48);
                const prev_st = l.stretch_offset;
                l.stretch_offset = prev_st + (stretch_target - prev_st) * 0.34;
                const d_st = l.stretch_offset - prev_st;
                if (@abs(d_st) > 0.001) {
                    const push = d_st * (a.r + b.r) * 0.55;
                    a.vx -= nx * push * w_as;
                    a.vy -= ny * push * w_as;
                    b.vx += nx * push * w_bs;
                    b.vy += ny * push * w_bs;
                }
            }

            const bo = l.bend_offset;
            const ang_a = a.angle + l.rel_a + bo;
            const ang_b = b.angle + l.rel_b - bo;
            const st_scale = 1.0 + l.stretch_offset;
            const r_ax = @cos(ang_a) * a.r * st_scale;
            const r_ay = @sin(ang_a) * a.r * st_scale;
            const r_bx = @cos(ang_b) * b.r * st_scale;
            const r_by = @sin(ang_b) * b.r * st_scale;
            const gx_e = (b.x + r_bx) - (a.x + r_ax);
            const gy_e = (b.y + r_by) - (a.y + r_ay);

            a.x += gx_e * 0.22 * w_as;
            a.y += gy_e * 0.22 * w_as;
            b.x -= gx_e * 0.22 * w_bs;
            b.y -= gy_e * 0.22 * w_bs;

            if (iter == 0 and (ma.getType() == .myocyte or mb.getType() == .myocyte)) {
                a.vx += gx_e * 0.45 * w_as;
                a.vy += gy_e * 0.45 * w_as;
                b.vx -= gx_e * 0.45 * w_bs;
                b.vy -= gy_e * 0.45 * w_bs;
            }

            const t_a = (r_ax * gy_e - r_ay * gx_e) / (a.r * a.r + 1.0);
            const t_b = (r_bx * (-gy_e) - r_by * (-gx_e)) / (b.r * b.r + 1.0);
            a.angle = cfg_mod.wrapAngle(a.angle + cfg_mod.clampf(t_a * 0.28, -0.22, 0.22));
            b.angle = cfg_mod.wrapAngle(b.angle + cfg_mod.clampf(t_b * 0.28, -0.22, 0.22));

            const rel_err = cfg_mod.wrapAngle((b.angle + l.rel_b - bo + cfg_mod.PI) - (a.angle + l.rel_a + bo));
            const ang_k: f32 = if (is_bone) 0.28 else 0.14;
            a.angle = cfg_mod.wrapAngle(a.angle + rel_err * ang_k);
            b.angle = cfg_mod.wrapAngle(b.angle - rel_err * ang_k);
        }
    }

    // 3. Обновление клеток (с конца к началу для безопасного O(1) swap-remove)
    const max_cap_world = @min(w.max_cells, @as(u32, cfg_mod.MAX_CELLS));
    var planned_spawns: u32 = 0;

    ci = w.cell_count;
    while (ci > 0) {
        ci -= 1;
        const c = &w.cells[ci];
        const mode = w.getMode(c);
        const ct = mode.getType();
        c.age +%= 1;
        c.wants_divide = 0;

        if (c.fusion_cooldown > 0) c.fusion_cooldown -= 1;
        if (c.split_anim > 0.0) {
            c.split_anim = @max(0.0, c.split_anim - 0.045);
            if (c.split_anim == 0.0) c.split_partner_id = 0;
        }

        if (mode.never_split == 0 and c.fusion_cooldown == 0 and ct != .gametocyte and
            c.dormant == 0 and c.link_count <= mode.max_connections and mode.split_mass > 0.2)
        {
            const ratio = c.energy / mode.split_mass;
            c.mitosis_prep = if (ratio > 0.78) @min(1.0, (ratio - 0.78) / 0.22) else 0.0;
        } else {
            c.mitosis_prep = 0.0;
        }

        const coop_mult: f32 = if (c.link_count == 0) 1.18 else (if (c.link_count >= 2) 0.78 else 0.90);
        const base_drain: f32 = switch (ct) {
            .lipocyte => 0.00048,
            .devorocyte => 0.00195,
            else => 0.00088,
        };
        var drain: f32 = (base_drain + c.mass * 0.00028) * coop_mult;
        if (c.age > 14000) {
            drain += @as(f32, @floatFromInt(c.age - 14000)) * 0.0000018;
        }
        const sig = c.signals[@min(@as(usize, 3), mode.sig_in)];

        const gx0: u32 = if (c.gx > 0) c.gx - 1 else 0;
        const gx1: u32 = @min(cols - 1, @as(u32, c.gx) + 1);
        const gy0: u32 = if (c.gy > 0) c.gy - 1 else 0;
        const gy1: u32 = @min(cols - 1, @as(u32, c.gy) + 1);

        switch (ct) {
            .photocyte => {
                var crowd: i32 = 0;
                const sh_r2 = (c.r * 3.1) * (c.r * 3.1);
                var py = gy0;
                while (py <= gy1) : (py += 1) {
                    const prow = py * cols;
                    var px = gx0;
                    while (px <= gx1) : (px += 1) {
                        var po_idx = w.c_head[prow + px];
                        while (po_idx != NO_LINK) : (po_idx = w.c_next[po_idx]) {
                            if (po_idx == ci) continue;
                            const po = &w.cells[po_idx];
                            const dx = po.x - c.x;
                            const dy = po.y - c.y;
                            if (dx * dx + dy * dy < sh_r2) crowd += 1;
                        }
                    }
                }
                const free_nb: i32 = if (c.link_count > 0) 2 else 0;
                const excess: f32 = @floatFromInt(@max(0, crowd - free_nb));
                const shade = 1.0 / (1.0 + excess * 0.24);
                const loc_l = cfg_mod.getLightAt(cfg, c.x, c.y, w.radius);
                var n_boost: f32 = 1.0;
                { var lk_n: usize = 0; while (lk_n < c.link_count) : (lk_n += 1) { const ln = &w.links[c.link_ids[lk_n]]; const nb = if (ln.a == ci) ln.b else ln.a; if (w.getMode(&w.cells[nb]).getType() == .nitrocyte) n_boost = 1.24; } }
                c.energy += loc_l * 0.0046 * shade * n_boost;
            },
            .flagellocyte => {
                const sig2 = c.signals[mode.effSigIn2()];
                const f = cfg_mod.clampf(mode.swim_force + sig * mode.sig_mult * 0.42, 0.0, 0.75);
                if (@abs(mode.sig_mult2) > 0.02) {
                    c.angle = cfg_mod.wrapAngle(c.angle + sig2 * mode.sig_mult2 * 0.045);
                }
                c.vx += @cos(c.angle) * f;
                c.vy += @sin(c.angle) * f;
                c.tail_phase += 0.22 + f * 0.9;
                drain += f * 0.0038;
            },
            .buoyocyte => {
                const b_force = mode.buoyancy + sig * mode.sig_mult * 0.8;
                c.vy -= b_force * cfg.gravity * 2.6;
            },
            .secrocyte => {
                const sig2 = c.signals[mode.effSigIn2()];
                const m1_eff: f32 = if (@abs(mode.sig_mult) < 0.05) 1.0 else mode.sig_mult;
                const active1 = (@abs(mode.sig_mult) < 0.05) or (sig * m1_eff > 0.2);
                const active2 = (@abs(mode.sig_mult2) >= 0.05) and (sig2 * mode.sig_mult2 > 0.2);
                if ((active1 or active2) and (c.age % 35 == 0) and c.energy > 0.6 and w.chem_count < 45) {
                    const emit_type: u8 = if (active2 and !active1)
                        (if (mode.sec_type == 0) 1 else 0)
                    else
                        mode.sec_type;
                    w.chems[w.chem_count] = .{
                        .x = c.x,
                        .y = c.y,
                        .r = c.r + 6.0,
                        .life = 1.0,
                        .owner_genome_id = w.genomes[c.genome_slot].id,
                        .chem_type = emit_type,
                    };
                    w.chem_count += 1;
                    c.energy -= 0.05;
                }
            },
            .stemocyte => {
                const sig2 = c.signals[mode.effSigIn2()];
                const m1_eff: f32 = if (@abs(mode.sig_mult) < 0.05) 1.0 else mode.sig_mult;
                if (sig * m1_eff > 0.45) {
                    c.mode_idx = mode.child1;
                    if (!turbo) w.spawnParticle(c.x, c.y, 0x38bdf8, 4);
                } else if (@abs(mode.sig_mult2) >= 0.05 and sig2 * mode.sig_mult2 > 0.45) {
                    c.mode_idx = mode.child2;
                    if (!turbo) w.spawnParticle(c.x, c.y, 0xf472b6, 4);
                }
            },
            .myocyte => {
                const sig_c = c.signals[mode.effSigInContract()];
                const sig_l = c.signals[mode.effSigInLift()];
                const sig_t = c.signals[mode.effSigInTurn()];
                const target_st = cfg_mod.clampf(sig_c * mode.myo_contract * 0.32, -0.38, 0.46);
                c.stretch = c.stretch + (target_st - c.stretch) * 0.34;
                const prev_s = if (c.has_prev_sig) c.prev_sig else sig_l;
                const d_sig = sig_l - prev_s;
                c.prev_sig = sig_l;
                c.has_prev_sig = true;
                if (@abs(mode.myo_lift) > 0.02) {
                    const phase_grip = cfg_mod.tanhf(d_sig * 22.0) * mode.myo_lift;
                    c.grip = @max(0.0, phase_grip);
                } else {
                    c.grip = 0.0;
                }
                if (@abs(mode.myo_turn) > 0.02) {
                    const d_ang = sig_t * mode.myo_turn * 0.045;
                    c.angle = cfg_mod.wrapAngle(c.angle + d_ang);
                    var li_k: usize = 0;
                    while (li_k < c.link_count) : (li_k += 1) {
                        const lk = &w.links[c.link_ids[li_k]];
                        const o_idx = if (lk.a == ci) lk.b else lk.a;
                        w.cells[o_idx].angle = cfg_mod.wrapAngle(w.cells[o_idx].angle + d_ang * 0.75);
                    }
                }
                drain += (@abs(c.stretch) + @abs(sig * mode.sig_mult) * 0.15 + @abs(sig_t * mode.myo_turn) * 0.12) * 0.0008;
            },
            .nitrocyte => {
                drain += 0.00045;
            },
            .ciliocyte => {
                // Используем пространственную сетку f_head в радиусе 3 ячеек (~132px > 105px)
                const sig2 = c.signals[mode.effSigIn2()];
                const dir: f32 = if (@abs(mode.sig_mult) > 0.05)
                    (if (sig * mode.sig_mult < 0.0) -1.0 else 1.0)
                else
                    1.0;
                const swirl = sig2 * mode.sig_mult2 * 0.35;
                const pull_r2: f32 = 105.0 * 105.0;
                const cgx0: u32 = @intCast(@max(0, @as(i32, c.gx) - 3));
                const cgx1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gx) + 3));
                const cgy0: u32 = @intCast(@max(0, @as(i32, c.gy) - 3));
                const cgy1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gy) + 3));
                var cy = cgy0;
                while (cy <= cgy1) : (cy += 1) {
                    const row = cy * cols;
                    var cx = cgx0;
                    while (cx <= cgx1) : (cx += 1) {
                        var f_idx = w.f_head[row + cx];
                        while (f_idx != NO_LINK) : (f_idx = w.f_next[f_idx]) {
                            const fd = &w.foods[f_idx];
                            const dx = c.x - fd.x;
                            const dy = c.y - fd.y;
                            const d2 = dx * dx + dy * dy;
                            if (d2 > 4.0 and d2 < pull_r2) {
                                const d = @sqrt(d2);
                                const falloff = 1.0 - d / 105.0;
                                const f = falloff * 0.42 * dir;
                                const nx = dx / d;
                                const ny = dy / d;
                                fd.x += nx * f - ny * falloff * swirl;
                                fd.y += ny * f + nx * falloff * swirl;
                            }
                        }
                    }
                }
                drain += 0.00055;
            },
            .sporocyte => {
                const sig2 = c.signals[mode.effSigIn2()];
                const sig_sleep = mode.sig_mult != 0.0 and (sig * mode.sig_mult > 0.35);
                const sig_wake = mode.sig_mult2 != 0.0 and (sig2 * mode.sig_mult2 > 0.35);
                c.dormant = if (!sig_wake and (c.energy < 0.72 or sig_sleep)) 1 else 0;
                if (c.dormant != 0) drain *= 0.08;
            },
            .spinocyte => drain += 0.00045,
            .gametocyte => drain += 0.00035,
            .vasculocyte => drain += 0.00035,
            .osteocyte => drain += 0.00040,
            .macrophage => {
                drain += 0.00075;
                const my_g = w.genomes[c.genome_slot].id;
                var ck: u32 = 0;
                while (ck < w.chem_count) : (ck += 1) {
                    const ch = &w.chems[ck];
                    if (ch.chem_type == 0 and ch.owner_genome_id != my_g) {
                        const dx = c.x - ch.x; const dy = c.y - ch.y;
                        if (dx * dx + dy * dy < 95.0 * 95.0) ch.life -= 0.035;
                    }
                }
            },
            .hemostocyte => {
                drain += 0.00065;
                var li_k: usize = 0;
                while (li_k < c.link_count) : (li_k += 1) {
                    const lk = &w.links[c.link_ids[li_k]];
                    const o_idx = if (lk.a == ci) lk.b else lk.a;
                    const o = &w.cells[o_idx];
                    if (w.getMode(o).getType() == .keratinocyte and o.armor < 1.0 and c.energy > 0.55) { o.armor = @min(1.0, o.armor + 0.016); c.energy -= 0.0025; }
                    if (o.energy < 0.75 and c.energy > 0.95) { o.energy += 0.015; c.energy -= 0.015; }
                }
            },
            .electrocyte => {
                drain += 0.00060;
                const m1_e: f32 = if (@abs(mode.sig_mult) < 0.05) 1.0 else mode.sig_mult;
                const fire = (@abs(mode.sig_mult) < 0.05) or (sig * m1_e > 0.40);
                if (fire and (c.age % 22 == 0) and c.energy > 0.95) {
                    var hit = false;
                    const my_g = w.genomes[c.genome_slot].id;
                    const ex0: u32 = @intCast(@max(0, @as(i32, c.gx) - 2));
                    const ex1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gx) + 2));
                    const ey0: u32 = @intCast(@max(0, @as(i32, c.gy) - 2));
                    const ey1: u32 = @intCast(@min(@as(i32, @intCast(cols - 1)), @as(i32, c.gy) + 2));
                    var ey = ey0;
                    while (ey <= ey1) : (ey += 1) {
                        var ex = ex0;
                        while (ex <= ex1) : (ex += 1) {
                            var oi = w.c_head[ey * cols + ex];
                            while (oi != NO_LINK) : (oi = w.c_next[oi]) {
                                const o = &w.cells[oi];
                                if (w.genomes[o.genome_slot].id != my_g) {
                                    const dx = o.x - c.x; const dy = o.y - c.y;
                                    if (dx * dx + dy * dy < 68.0 * 68.0) {
                                        o.vx *= 0.15; o.vy *= 0.15; o.signals = .{ 0, 0, 0, 0 };
                                        o.energy -= applyArmoredDamage(w, oi, 0.055, 1.2); hit = true;
                                    }
                                }
                            }
                        }
                    }
                    if (hit) { c.energy -= 0.16; if (!turbo) w.spawnParticle(c.x, c.y, 0xfacc15, 7); }
                }
            },
            .barocyte => {
                drain += 0.00040;
                if (cfg_mod.hypotf(c.x, c.y) + c.r > w.radius - 6.0) c.signals[@min(@as(usize, 3), mode.sig_out)] = 1.0;
            },
            .keratinocyte => {
                drain += 0.00085;
                if (c.armor < 1.0 and c.energy > 0.65) {
                    c.armor = @min(1.0, c.armor + 0.0075);
                    drain += 0.0038;
                }
            },
            else => {},
        }

        // Урон от химических облаков (токсин)
        if (w.chem_count > 0) {
            const my_gid = w.genomes[c.genome_slot].id;
            var k: u32 = 0;
            while (k < w.chem_count) : (k += 1) {
                const ch = &w.chems[k];
                if (ch.chem_type != 0 or ch.owner_genome_id == my_gid) continue;
                const dx = c.x - ch.x;
                const dy = c.y - ch.y;
                const rr = ch.r + c.r;
                if (dx * dx + dy * dy < rr * rr) {
                    c.energy -= applyArmoredDamage(w, ci, 0.022 * ch.life, 1.8);
                }
            }
        }

        c.energy -= drain;

        // Поедание еды через f_head (3x3)
        if (ct == .phagocyte or ct == .devorocyte) {
            const eat_bonus: f32 = if (ct == .phagocyte) 1.0 else 0.02;
            var ate = false;
            var gy = gy0;
            while (gy <= gy1 and !ate) : (gy += 1) {
                const row = gy * cols;
                var gx = gx0;
                while (gx <= gx1 and !ate) : (gx += 1) {
                    var f_idx = w.f_head[row + gx];
                    while (f_idx != NO_LINK) : (f_idx = w.f_next[f_idx]) {
                        const fd = &w.foods[f_idx];
                        if (fd.eaten != 0) continue;
                        const dx = fd.x - c.x;
                        const dy = fd.y - c.y;
                        const rr = c.r + fd.r + 4.5;
                        if (dx * dx + dy * dy < rr * rr) {
                            c.energy += fd.val * eat_bonus * cfg.food_nutrition;
                            fd.eaten = 1;
                            if (!turbo) w.spawnParticle(fd.x, fd.y, 0x4ade80, 3);
                            ate = true;
                            break;
                        }
                    }
                }
            }
        }

        // Столкновения и атаки через c_head (3x3)
        const my_gid = w.genomes[c.genome_slot].id;
        var gy = gy0;
        while (gy <= gy1) : (gy += 1) {
            const row = gy * cols;
            var gx = gx0;
            while (gx <= gx1) : (gx += 1) {
                var o_idx = w.c_head[row + gx];
                while (o_idx != NO_LINK) : (o_idx = w.c_next[o_idx]) {
                    if (o_idx >= w.cell_count) continue;
                    const o = &w.cells[o_idx];
                    if (o.id <= c.id) continue;
                    const dx = o.x - c.x;
                    const dy = o.y - c.y;
                    const min_d = c.r + o.r;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < min_d * min_d and d2 > 0.0001) {
                        const d = @sqrt(d2);
                        const is_linked = w.areLinked(ci, o_idx);
                        const o_mode = w.getMode(o);
                        const o_ct = o_mode.getType();
                        const o_gid = w.genomes[o.genome_slot].id;

                        if (!is_linked) {
                            // Слияние двух Гаметоцитов -> зигота с кроссинговером
                            if (ct == .gametocyte and o_ct == .gametocyte and o.energy > 0.0 and c.energy > 0.0) {
                                var mixed: [cfg_mod.MODE_COUNT]cfg_mod.Mode = undefined;
                                for (0..cfg_mod.MODE_COUNT) |mi| {
                                    mixed[mi] = if (w.rng.float() < 0.5)
                                        w.genomes[c.genome_slot].modes[mi]
                                    else
                                        w.genomes[o.genome_slot].modes[mi];
                                }
                                const new_slot = w.allocGenome(my_gid, &mixed);
                                w.releaseGenome(c.genome_slot);
                                c.genome_slot = new_slot;
                                w.retainGenome(new_slot);
                                c.x = (c.x + o.x) * 0.5;
                                c.y = (c.y + o.y) * 0.5;
                                c.vx = (c.vx + o.vx) * 0.5;
                                c.vy = (c.vy + o.vy) * 0.5;
                                c.energy = @min(3.5, c.energy + o.energy);
                                c.mode_idx = mode.child1;
                                c.generation = @max(c.generation, o.generation) + 1;
                                c.fusion_cooldown = 60;
                                c.split_anim = 0.85;
                                c.split_axis = cfg_mod.atan2f(dy, dx);
                                const OL = struct { nb: u32, o_rel: f32, nb_rel: f32 };
                                var o_links: [8]OL = undefined;
                                const o_lc = o.link_count;
                                for (0..o_lc) |lk_i| {
                                    const lk = &w.links[o.link_ids[lk_i]];
                                    o_links[lk_i] = if (lk.a == o_idx)
                                        .{ .nb = lk.b, .o_rel = lk.rel_a, .nb_rel = lk.rel_b }
                                    else
                                        .{ .nb = lk.a, .o_rel = lk.rel_b, .nb_rel = lk.rel_a };
                                }
                                while (o.link_count > 0) w.removeLinkAt(o.link_ids[0]);
                                for (0..o_lc) |lk_i| {
                                    const it = o_links[lk_i];
                                    if (it.nb != ci) {
                                        w.linkCells(ci, it.nb, cfg_mod.wrapAngle(o.angle + it.o_rel - c.angle), it.nb_rel);
                                    }
                                }
                                if (!turbo) w.spawnParticle(c.x, c.y, 0xf472b6, 8);
                                o.energy = -9.0;
                                continue;
                            }

                            const nx = dx / d;
                            const ny = dy / d;

                            // Спиноцит: симметричные анти-броневые шипы
                            if (my_gid != o_gid) {
                                if (ct == .spinocyte and o_ct != .spinocyte) {
                                    const dmg = applyArmoredDamage(w, o_idx, 0.075, 2.4);
                                    o.energy -= dmg;
                                    c.energy = @min(2.8, c.energy + dmg * 0.45);
                                    o.vx += nx * 0.65;
                                    o.vy += ny * 0.65;
                                }
                                if (o_ct == .spinocyte and ct != .spinocyte) {
                                    const dmg = applyArmoredDamage(w, ci, 0.075, 2.4);
                                    c.energy -= dmg;
                                    o.energy = @min(2.8, o.energy + dmg * 0.45);
                                    c.vx -= nx * 0.65;
                                    c.vy -= ny * 0.65;
                                }
                            }

                            const overlap = (min_d - d) * 0.35;
                            c.vx -= nx * overlap * 0.5;
                            c.vy -= ny * overlap * 0.5;
                            o.vx += nx * overlap * 0.5;
                            o.vy += ny * overlap * 0.5;
                        }

                        if (my_gid != o_gid) {
                            if (ct == .barocyte) c.signals[@min(@as(usize, 3), mode.sig_out)] = 1.0;
                            if (o_ct == .barocyte) o.signals[@min(@as(usize, 3), o_mode.sig_out)] = 1.0;
                            if (ct == .macrophage and o_ct == .virocyte) { o.energy -= 0.14; if (!turbo) w.spawnParticle(o.x, o.y, 0x38bdf8, 3); }
                            if (o_ct == .macrophage and ct == .virocyte) { c.energy -= 0.14; if (!turbo) w.spawnParticle(c.x, c.y, 0x38bdf8, 3); }
                            if ((ct == .glueocyte or o_ct == .glueocyte) and !is_linked) {
                                w.linkCells(ci, o_idx, null, null);
                            }
                            if (ct == .devorocyte and o_ct != .devorocyte) {
                                const bite = @min(o.energy, applyArmoredDamage(w, o_idx, 0.21, 1.0));
                                o.energy -= bite;
                                c.energy += bite * 0.78;
                                if (!turbo and bite > 0.015 and w.rng.float() < 0.25) {
                                    w.spawnParticle((c.x + o.x) * 0.5, (c.y + o.y) * 0.5, 0xfb7185, 2);
                                }
                            } else if (o_ct == .devorocyte and ct != .devorocyte) {
                                const bite = @min(c.energy, applyArmoredDamage(w, ci, 0.21, 1.0));
                                c.energy -= bite;
                                o.energy += bite * 0.78;
                                if (!turbo and bite > 0.015 and w.rng.float() < 0.25) {
                                    w.spawnParticle((c.x + o.x) * 0.5, (c.y + o.y) * 0.5, 0xfb7185, 2);
                                }
                            }

                            if (ct == .virocyte and c.energy > 0.4) {
                                var o_imm = (o_ct == .macrophage);
                                { var lk_m: usize = 0; while (lk_m < o.link_count) : (lk_m += 1) { const lm = &w.links[o.link_ids[lk_m]]; const nb = if (lm.a == o_idx) lm.b else lm.a; if (w.getMode(&w.cells[nb]).getType() == .macrophage) o_imm = true; } }
                                if (!o_imm and getEffectiveArmor(w, o_idx) < 0.45) {
                                    w.releaseGenome(o.genome_slot);
                                    o.genome_slot = c.genome_slot;
                                    w.retainGenome(o.genome_slot);
                                    o.mode_idx = mode.child1;
                                    c.energy -= 0.12;
                                    if (!turbo) w.spawnParticle(o.x, o.y, 0xe879f9, 6);
                                } else {
                                    _ = applyArmoredDamage(w, o_idx, 0.09, 1.4);
                                }
                            } else if (o_ct == .virocyte and o.energy > 0.4) {
                                var c_imm = (ct == .macrophage);
                                { var lk_m: usize = 0; while (lk_m < c.link_count) : (lk_m += 1) { const lm = &w.links[c.link_ids[lk_m]]; const nb = if (lm.a == ci) lm.b else lm.a; if (w.getMode(&w.cells[nb]).getType() == .macrophage) c_imm = true; } }
                                if (!c_imm and getEffectiveArmor(w, ci) < 0.45) {
                                    w.releaseGenome(c.genome_slot);
                                    c.genome_slot = o.genome_slot;
                                    w.retainGenome(c.genome_slot);
                                    c.mode_idx = o_mode.child1;
                                    o.energy -= 0.12;
                                    if (!turbo) w.spawnParticle(c.x, c.y, 0xe879f9, 6);
                                } else {
                                    _ = applyArmoredDamage(w, ci, 0.09, 1.4);
                                }
                            }
                        }
                    }
                }
            }
        }

        // Интеграция движения
        c.vx += (w.rng.float() - 0.5) * 0.035;
        c.vy += (w.rng.float() - 0.5) * 0.035 + cfg.gravity;
        const drag: f32 = if (ct == .keratinocyte) cfg.viscosity * 0.985 else cfg.viscosity;
        if (c.link_count > 0) {
            const fx = @cos(c.angle);
            const fy = @sin(c.angle);
            const long_drag: f32 = if (c.grip > 0.15) drag / (1.0 + c.grip * 2.4) else drag;
            const v_long = (c.vx * fx + c.vy * fy) * long_drag;
            const v_lat = (-c.vx * fy + c.vy * fx) * (drag * 0.52);
            c.vx = fx * v_long - fy * v_lat;
            c.vy = fy * v_long + fx * v_lat;
        } else {
            c.vx *= drag;
            c.vy *= drag;
        }
        c.x += c.vx;
        c.y += c.vy;

        // Граница чашки Петри
        const dist_center = cfg_mod.hypotf(c.x, c.y);
        if (dist_center + c.r > w.radius and dist_center > 0.0001) {
            const nx = c.x / dist_center;
            const ny = c.y / dist_center;
            c.x = nx * (w.radius - c.r);
            c.y = ny * (w.radius - c.r);
            const vn = c.vx * nx + c.vy * ny;
            if (vn > 0.0) {
                c.vx -= nx * vn * 1.45;
                c.vy -= ny * vn * 1.45;
            }
            if (c.link_count == 0) {
                c.angle = cfg_mod.wrapAngle(cfg_mod.atan2f(-ny, -nx) + (w.rng.float() - 0.5) * 0.45);
            }
        }

        const max_cap: f32 = if (ct == .lipocyte) 5.5 else 3.0;
        if (c.energy > max_cap) c.energy = max_cap;
        c.mass += (cfg_mod.clampf(c.energy, 0.35, 3.1) - c.mass) * 0.1;
        c.r = 5.5 + @sqrt(c.mass) * 4.5;

        if (c.energy <= 0.12 or c.age > 24000) {
            w.removeCellAt(ci, c.energy > -5.0);
            continue;
        }

        if (mode.never_split == 0 and c.fusion_cooldown == 0 and ct != .gametocyte and
            c.link_count <= mode.max_connections and c.energy >= (blk_ns: {
            var em = mode.split_mass;
            var lk_n: usize = 0;
            while (lk_n < c.link_count) : (lk_n += 1) {
                const ln = &w.links[c.link_ids[lk_n]];
                const nb = if (ln.a == ci) ln.b else ln.a;
                if (w.getMode(&w.cells[nb]).getType() == .nitrocyte) { em *= 0.80; break; }
            }
            break :blk_ns em;
        }) and
            (w.cell_count + planned_spawns) < max_cap_world)
        {
            c.wants_divide = 1;
            planned_spawns += 1;
        }
    }

    // Уборка съеденной еды за один проход
    var fw: u32 = 0;
    fi = 0;
    while (fi < w.food_count) : (fi += 1) {
        if (w.foods[fi].eaten == 0) {
            w.foods[fw] = w.foods[fi];
            fw += 1;
        }
    }
    w.food_count = fw;

    // 4. Деление клеток (идем с конца count_before вниз к 0 — O(1) и безопасно при swap-remove!)
    const count_before = w.cell_count;
    ci = count_before;
    while (ci > 0) {
        ci -= 1;
        if (w.cells[ci].wants_divide != 0) {
            w.cells[ci].wants_divide = 0;
            var mut_chance: f32 = if (cfg.mutation_mode == 2) 0.0 else cfg.mutation_rate;
            if (mut_chance > 0.0) {
                const px = w.cells[ci].x;
                const py = w.cells[ci].y;
                var k: u32 = 0;
                while (k < w.rad_count) : (k += 1) {
                    const rz = &w.rad_zones[k];
                    const dx = px - rz.x;
                    const dy = py - rz.y;
                    if (dx * dx + dy * dy < rz.r * rz.r) {
                        mut_chance = @min(0.95, mut_chance * 6.0 + 0.35);
                        break;
                    }
                }
            }
            gen_mod.divideCellAt(w, ci, mut_chance, 0.36, cfg);
        }
    }

    // 5. Обновление частиц
    if (!turbo or w.particle_count > 0) {
        var pi: u32 = w.particle_count;
        while (pi > 0) {
            pi -= 1;
            w.particles[pi].x += w.particles[pi].vx;
            w.particles[pi].y += w.particles[pi].vy;
            w.particles[pi].life -= 0.04;
            if (w.particles[pi].life <= 0.0) {
                w.particle_count -= 1;
                w.particles[pi] = w.particles[w.particle_count];
            }
        }
    }
}
