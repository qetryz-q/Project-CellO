//! Генетика, деление клеток, простая и универсальная умная эволюция (все 20 типов и 8 архитектур).

const cfg_mod = @import("config.zig");
const world_mod = @import("world.zig");

const Mode = cfg_mod.Mode;
const CellType = cfg_mod.CellType;
const EnvConfig = cfg_mod.EnvConfig;
const World = world_mod.World;

const MODE_COUNT = cfg_mod.MODE_COUNT;
const CELL_TYPE_COUNT = cfg_mod.CELL_TYPE_COUNT;

const ModeList = struct {
    items: [MODE_COUNT]u8 = undefined,
    len: usize = 0,

    fn contains(self: *const ModeList, idx: u8) bool {
        for (self.items[0..self.len]) |v| {
            if (v == idx) return true;
        }
        return false;
    }

    fn push(self: *ModeList, idx: u8) void {
        if (self.len < MODE_COUNT and !self.contains(idx)) {
            self.items[self.len] = idx;
            self.len += 1;
        }
    }
};

fn getReachableModes(modes: *const [MODE_COUNT]Mode) ModeList {
    var seen = ModeList{};
    var q: [MODE_COUNT]u8 = undefined;
    var q_head: usize = 0;
    var q_tail: usize = 0;
    seen.push(0);
    q[q_tail] = 0;
    q_tail += 1;

    while (q_head < q_tail) {
        const idx = q[q_head];
        q_head += 1;
        const m = &modes[idx];
        if (m.never_split != 0) continue;
        const c1 = if (m.child1 < MODE_COUNT) m.child1 else 0;
        const c2 = if (m.child2 < MODE_COUNT) m.child2 else 0;
        if (!seen.contains(c1)) {
            seen.push(c1);
            q[q_tail] = c1;
            q_tail += 1;
        }
        if (!seen.contains(c2)) {
            seen.push(c2);
            q[q_tail] = c2;
            q_tail += 1;
        }
    }
    return seen;
}

fn isViableGenome(modes: *const [MODE_COUNT]Mode, has_prey: bool) bool {
    const reach = getReachableModes(modes);
    var has_feeder = false;
    var can_reproduce = false;
    for (reach.items[0..reach.len]) |idx| {
        const m = &modes[idx];
        const t = m.getType();
        if (t == .phagocyte or t == .photocyte or t == .nitrocyte or
            ((t == .devorocyte or t == .virocyte) and has_prey))
        {
            has_feeder = true;
        }
        if (m.never_split == 0 and t != .gametocyte and
            (m.child1 == 0 or m.child2 == 0 or reach.contains(m.child1)))
        {
            can_reproduce = true;
        }
    }
    return has_feeder and can_reproduce;
}

fn randHue(w: *World, base: ?f32) f32 {
    if (base) |b| {
        if (w.rng.float() < 0.35) {
            return @mod(@round(b + w.rng.range(-55.0, 55.0)) + 360.0, 360.0);
        }
    }
    return @floatFromInt(w.rng.intRange(0, 359));
}

fn getEmittedChannels(modes: *const [MODE_COUNT]Mode) struct { items: [4]u8, len: usize } {
    var out = [_]u8{ 0, 0, 0, 0 };
    var len: usize = 0;
    const reach = getReachableModes(modes);
    for (reach.items[0..reach.len]) |idx| {
        const m = &modes[idx];
        const t = m.getType();
        if (t == .stereocyte or t == .senseocyte or t == .neurocyte or t == .barocyte) {
            const ch: u8 = @min(@as(u8, 3), m.sig_out);
            var exists = false;
            for (out[0..len]) |e| {
                if (e == ch) {
                    exists = true;
                    break;
                }
            }
            if (!exists and len < 4) {
                out[len] = ch;
                len += 1;
            }
        }
    }
    return .{ .items = out, .len = len };
}

fn pickCh(w: *World, emitted: []const u8, avoid: i8) u8 {
    var pool: [4]u8 = undefined;
    var plen: usize = 0;
    for (emitted) |c| {
        if (@as(i8, @intCast(c)) != avoid) {
            pool[plen] = c;
            plen += 1;
        }
    }
    if (plen > 0) return pool[w.rng.index(plen)];
    plen = 0;
    for (0..4) |c| {
        if (@as(i8, @intCast(c)) != avoid) {
            pool[plen] = @intCast(c);
            plen += 1;
        }
    }
    return pool[w.rng.index(plen)];
}

fn pickUnusedCh(w: *World, emitted: []const u8) u8 {
    var pool: [4]u8 = undefined;
    var plen: usize = 0;
    for (0..4) |c| {
        const cu: u8 = @intCast(c);
        var used = false;
        for (emitted) |e| {
            if (e == cu) {
                used = true;
                break;
            }
        }
        if (!used) {
            pool[plen] = cu;
            plen += 1;
        }
    }
    if (plen > 0) return pool[w.rng.index(plen)];
    return @intCast(w.rng.index(4));
}

fn configureLogicalMode(
    w: *World,
    modes: *const [MODE_COUNT]Mode,
    m: *Mode,
    emitted: []const u8,
    is_pred: bool,
    has_photo: bool,
    reach: *const ModeList,
    force_random_color: bool,
) void {
    if (force_random_color) m.hue = randHue(w, modes[0].hue);
    const t = m.getType();
    const ch1 = pickCh(w, emitted, -1);
    const ch2: u8 = if (emitted.len > 1)
        pickCh(w, emitted, @intCast(ch1))
    else if (w.rng.float() < 0.5)
        ch1
    else
        @intCast(w.rng.index(4));

    switch (t) {
        .phagocyte, .photocyte, .nitrocyte => {
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(1.2, 2.8), 0.01);
            m.split_mass = cfg_mod.roundTo(w.rng.range(1.15, 2.25), 0.01);
            m.max_connections = @intCast(w.rng.intRange(2, 8));
        },
        .devorocyte => {
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(1.4, 2.6), 0.01);
            m.split_mass = cfg_mod.roundTo(w.rng.range(1.25, 2.2), 0.01);
            m.max_connections = @intCast(w.rng.intRange(2, 6));
        },
        .flagellocyte => {
            m.swim_force = cfg_mod.roundTo(w.rng.range(0.14, 0.52), 0.01);
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.35, 1.05), 0.01);
            m.sig_in = ch1;
            m.sig_mult = if (emitted.len > 0)
                cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.5, 1.8), 0.1)
            else
                cfg_mod.roundTo(w.rng.range(-0.8, 1.2), 0.1);
            m.sig_in2 = @intCast(ch2);
            m.sig_mult2 = if (emitted.len > 0 and w.rng.float() < 0.65)
                cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.6, 1.8), 0.1)
            else
                0.0;
        },
        .lipocyte => {
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.35, 1.45), 0.01);
            m.split_mass = cfg_mod.roundTo(w.rng.range(1.4, 2.6), 0.01);
            m.max_connections = @intCast(w.rng.intRange(3, 8));
        },
        .keratinocyte => {
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.75, 1.6), 0.01);
            m.max_connections = @intCast(w.rng.intRange(2, 6));
        },
        .spinocyte => {
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.65, 1.55), 0.01);
            m.max_connections = @intCast(w.rng.intRange(1, 5));
        },
        .glueocyte => {
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.7, 1.5), 0.01);
            m.max_connections = @intCast(w.rng.intRange(2, 6));
        },
        .stereocyte, .senseocyte => {
            const pick_idx = w.rng.index(3);
            if (is_pred) {
                m.sense_target = if (pick_idx == 2) 0 else 1; // cell, cell, food
            } else if (has_photo) {
                m.sense_target = switch (pick_idx) {
                    0 => 2, // light
                    1 => 0, // food
                    else => 1, // cell
                };
            } else {
                m.sense_target = @intCast(pick_idx);
            }
            m.sig_out = pickUnusedCh(w, emitted);
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(1.1, 2.2), 0.01);
        },
        .neurocyte => {
            if (emitted.len > 0) {
                const nm = w.rng.index(5);
                m.neuro_mode = switch (nm) {
                    0, 1 => 0, // osc
                    2 => 1, // amp
                    3 => 2, // thresh
                    else => 3, // memory
                };
            } else {
                m.neuro_mode = 0;
            }
            m.sig_in = ch1;
            m.sig_out = if (m.neuro_mode == 0)
                pickUnusedCh(w, emitted)
            else
                pickCh(w, &[_]u8{ 0, 1, 2, 3 }, @intCast(m.sig_in));
            m.osc_freq = cfg_mod.roundTo(w.rng.range(0.4, 2.6), 0.1);
            m.sig_mult = if (m.neuro_mode == 0)
                (if (w.rng.float() < 0.4) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.5, 2.0), 0.1) else 0.0)
            else
                cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.7, 2.5), 0.1);
            m.sig_bias = cfg_mod.roundTo(w.rng.range(-0.5, 0.5), 0.01);
            m.sig_in_freq = @intCast(ch2);
            m.freq_mult = if (emitted.len > 0 and m.neuro_mode == 0 and w.rng.float() < 0.45)
                cfg_mod.roundTo(w.rng.range(-1.2, 1.5), 0.1)
            else
                0.0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(1.1, 2.4), 0.01);
        },
        .myocyte => {
            m.sig_in = ch1;
            m.sig_in_contract = if (w.rng.float() < 0.55) @intCast(ch2) else @intCast(ch1);
            m.sig_in_turn = if (w.rng.float() < 0.65) @intCast(ch1) else @intCast(ch2);
            m.sig_in_lift = m.sig_in_contract;
            const style = w.rng.index(3);
            if (style == 0) {
                m.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.7, 1.9), 0.1);
                m.myo_contract = cfg_mod.roundTo(w.rng.range(-0.8, 1.2), 0.1);
                m.myo_turn = if (w.rng.float() < 0.4) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.5, 1.5), 0.1) else 0.0;
                m.myo_lift = 0.0;
            } else if (style == 1) {
                m.sig_mult = if (w.rng.float() < 0.5) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.4, 1.2), 0.1) else 0.0;
                m.myo_contract = cfg_mod.roundTo(w.rng.sign() * w.rng.range(1.0, 2.0), 0.1);
                m.myo_lift = cfg_mod.roundTo(w.rng.sign() * w.rng.range(1.0, 2.0), 0.1);
                m.myo_turn = if (w.rng.float() < 0.5) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.5, 1.4), 0.1) else 0.0;
            } else {
                m.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.5, 1.5), 0.1);
                m.myo_turn = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.9), 0.1);
                m.myo_contract = cfg_mod.roundTo(w.rng.range(-1.2, 1.4), 0.1);
                m.myo_lift = 0.0;
            }
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.7, 1.8), 0.01);
        },
        .secrocyte => {
            m.sec_type = if (w.rng.float() < 0.72) 0 else 1;
            m.sig_in = ch1;
            m.sig_mult = if (emitted.len > 0) cfg_mod.roundTo(w.rng.range(0.8, 2.0), 0.1) else 0.0;
            m.sig_in2 = @intCast(ch2);
            m.sig_mult2 = if (emitted.len > 1 and w.rng.float() < 0.45) cfg_mod.roundTo(w.rng.range(0.8, 1.8), 0.1) else 0.0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.8, 1.6), 0.01);
        },
        .ciliocyte => {
            m.sig_in = ch1;
            m.sig_mult = if (emitted.len > 0 and w.rng.float() < 0.5) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.6, 1.8), 0.1) else 0.0;
            m.sig_in2 = @intCast(ch2);
            m.sig_mult2 = if (emitted.len > 0 and w.rng.float() < 0.5) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.6, 1.8), 0.1) else 0.0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.8, 1.6), 0.01);
        },
        .buoyocyte => {
            m.buoyancy = if (has_photo) cfg_mod.roundTo(w.rng.range(0.3, 1.0), 0.1) else cfg_mod.roundTo(w.rng.range(-1.0, 1.0), 0.1);
            m.sig_in = ch1;
            m.sig_mult = if (emitted.len > 0) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.5, 1.8), 0.1) else 0.0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.7, 1.5), 0.01);
        },
        .sporocyte => {
            m.sig_in = ch1;
            m.sig_mult = if (emitted.len > 0) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.7, 1.8), 0.1) else 0.0;
            m.sig_in2 = @intCast(ch2);
            m.sig_mult2 = if (emitted.len > 1 and w.rng.float() < 0.5) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.7, 1.8), 0.1) else 0.0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.8, 1.5), 0.01);
        },
        .virocyte => {
            m.child1 = 0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.7, 1.5), 0.01);
            m.max_connections = @intCast(w.rng.intRange(1, 4));
        },
        .gametocyte => {
            m.adhesin = 0;
            m.child1 = 0;
            m.child2 = 0;
            m.split_mass = cfg_mod.roundTo(w.rng.range(1.3, 2.2), 0.01);
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.8, 1.4), 0.01);
        },
        .vasculocyte, .osteocyte => { m.nutrient_priority = cfg_mod.roundTo(w.rng.range(1.0, 2.0), 0.01); m.max_connections = @intCast(w.rng.intRange(4, 8)); },
        .macrophage, .hemostocyte => { m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.9, 1.8), 0.01); m.max_connections = @intCast(w.rng.intRange(2, 6)); },
        .electrocyte => { m.sig_in = ch1; m.sig_mult = if (emitted.len > 0) cfg_mod.roundTo(w.rng.range(0.8, 2.0), 0.1) else 0.0; m.nutrient_priority = cfg_mod.roundTo(w.rng.range(1.0, 1.9), 0.01); },
        .barocyte => { m.sig_out = pickUnusedCh(w, emitted); m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.9, 1.7), 0.01); },
        .stemocyte => {
            var alt: [MODE_COUNT]u8 = undefined;
            var alen: usize = 0;
            for (reach.items[0..reach.len]) |ri| {
                if (ri != 0) {
                    alt[alen] = ri;
                    alen += 1;
                }
            }
            m.sig_in = ch1;
            m.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.8), 0.1);
            m.sig_in2 = @intCast(ch2);
            m.sig_mult2 = if (emitted.len > 1 and w.rng.float() < 0.5) cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.8), 0.1) else 0.0;
            m.child1 = if (alen > 0) alt[w.rng.index(alen)] else 0;
            m.child2 = if (alen > 1) alt[w.rng.index(alen)] else 0;
            m.nutrient_priority = cfg_mod.roundTo(w.rng.range(0.9, 1.6), 0.01);
        },
    }
}

fn autoWireReceivers(w: *World, modes: *[MODE_COUNT]Mode, new_ch: u8) void {
    const reach = getReachableModes(modes);
    for (reach.items[0..reach.len]) |i| {
        const m = &modes[i];
        switch (m.getType()) {
            .flagellocyte => {
                if (@abs(m.sig_mult2) < 0.05) {
                    m.sig_in2 = @intCast(new_ch);
                    m.sig_mult2 = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.7), 0.1);
                }
            },
            .myocyte => {
                if (@abs(m.sig_mult) < 0.05) {
                    m.sig_in = new_ch;
                    m.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.8), 0.1);
                }
            },
            .secrocyte => {
                if (@abs(m.sig_mult) < 0.05) {
                    m.sig_in = new_ch;
                    m.sig_mult = cfg_mod.roundTo(w.rng.range(1.0, 2.0), 0.1);
                }
            },
            .buoyocyte => {
                if (@abs(m.sig_mult) < 0.05) {
                    m.sig_in = new_ch;
                    m.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.6, 1.6), 0.1);
                }
            },
            .sporocyte => {
                if (@abs(m.sig_mult) < 0.05) {
                    m.sig_in = new_ch;
                    m.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.7), 0.1);
                }
            },
            .ciliocyte => {
                if (@abs(m.sig_mult2) < 0.05) {
                    m.sig_in2 = @intCast(new_ch);
                    m.sig_mult2 = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.7, 1.6), 0.1);
                }
            },
            else => {},
        }
    }
}

pub fn mutateGenomeRandom(w: *World, src_slot: u16) u16 {
    const new_slot = w.cloneGenomeSlot(src_slot, true);
    const modes = &w.genomes[new_slot].modes;
    const reach = getReachableModes(modes);

    const mut_count: usize = if (w.rng.float() < 0.25) 2 else 1;
    var k: usize = 0;
    while (k < mut_count) : (k += 1) {
        const m_idx: usize = if (reach.len > 0 and w.rng.float() < 0.82)
            reach.items[w.rng.index(reach.len)]
        else
            w.rng.index(MODE_COUNT);
        const m = &modes[m_idx];
        const r = w.rng.float();

        if (r < 0.22) {
            m.cell_type = @intCast(w.rng.index(CELL_TYPE_COUNT));
            m.hue = if (w.rng.float() < 0.5)
                @as(f32, @floatFromInt(w.rng.intRange(0, 359)))
            else
                @round(@mod(m.hue + w.rng.range(-45.0, 45.0) + 360.0, 360.0));
        } else if (r < 0.40) {
            const target: u8 = @intCast(w.rng.index(MODE_COUNT));
            if (w.rng.float() < 0.5) m.child1 = target else m.child2 = target;
            if (!reach.contains(target) and w.rng.float() < 0.65) {
                modes[target].cell_type = @intCast(w.rng.index(CELL_TYPE_COUNT));
                modes[target].hue = @floatFromInt(w.rng.intRange(0, 359));
            }
        } else if (r < 0.52) {
            switch (w.rng.index(3)) {
                0 => m.split_mass = cfg_mod.roundTo(cfg_mod.clampf(m.split_mass + w.rng.range(-0.45, 0.45), 0.75, 2.85), 0.01),
                1 => m.split_angle = @round(@mod(m.split_angle + w.rng.range(-75.0, 75.0) + 540.0, 360.0) - 180.0),
                else => {
                    if (w.rng.float() < 0.5) {
                        m.c1_angle = @round(@mod(m.c1_angle + w.rng.range(-75.0, 75.0) + 540.0, 360.0) - 180.0);
                    } else {
                        m.c2_angle = @round(@mod(m.c2_angle + w.rng.range(-75.0, 75.0) + 540.0, 360.0) - 180.0);
                    }
                },
            }
        } else if (r < 0.65) {
            switch (w.rng.index(5)) {
                0 => m.adhesin = if (m.adhesin != 0) 0 else 1,
                1 => m.keep_adhesin1 = if (m.keep_adhesin1 != 0) 0 else 1,
                2 => m.keep_adhesin2 = if (m.keep_adhesin2 != 0) 0 else 1,
                3 => m.max_connections = @intCast(w.rng.intRange(1, 8)),
                else => m.never_split = if (m.never_split != 0) 0 else (if (w.rng.float() < 0.35) 1 else 0),
            }
        } else if (r < 0.80) {
            switch (w.rng.index(4)) {
                0 => m.nutrient_priority = cfg_mod.roundTo(cfg_mod.clampf(m.nutrient_priority + w.rng.range(-0.8, 0.8), 0.2, 4.5), 0.01),
                1 => m.swim_force = cfg_mod.roundTo(cfg_mod.clampf(m.swim_force + w.rng.range(-0.15, 0.15), 0.05, 0.60), 0.01),
                2 => m.buoyancy = cfg_mod.roundTo(cfg_mod.clampf(m.buoyancy + w.rng.range(-0.5, 0.5), -1.0, 1.0), 0.1),
                else => m.hue = @round(@mod(m.hue + w.rng.range(-40.0, 40.0) + 360.0, 360.0)),
            }
        } else {
            switch (w.rng.index(10)) {
                0 => m.sig_in = @intCast(w.rng.index(4)),
                1 => m.sig_out = @intCast(w.rng.index(4)),
                2 => m.sig_mult = cfg_mod.roundTo(cfg_mod.clampf(m.sig_mult + w.rng.range(-0.9, 0.9), -2.0, 2.0), 0.1),
                3 => { m.sig_in2 = @intCast(w.rng.index(4)); m.sig_mult2 = cfg_mod.roundTo(cfg_mod.clampf(m.sig_mult2 + w.rng.range(-0.9, 0.9), -2.0, 2.0), 0.1); },
                4 => { m.sig_in_contract = @intCast(w.rng.index(4)); m.myo_contract = cfg_mod.roundTo(cfg_mod.clampf(m.myo_contract + w.rng.range(-0.9, 0.9), -2.0, 2.0), 0.1); },
                5 => { m.sig_in_lift = @intCast(w.rng.index(4)); m.myo_lift = cfg_mod.roundTo(cfg_mod.clampf(m.myo_lift + w.rng.range(-0.9, 0.9), -2.0, 2.0), 0.1); },
                6 => { m.sig_in_turn = @intCast(w.rng.index(4)); m.myo_turn = cfg_mod.roundTo(cfg_mod.clampf(m.myo_turn + w.rng.range(-0.9, 0.9), -2.0, 2.0), 0.1); },
                7 => { m.neuro_mode = @intCast(w.rng.index(4)); m.osc_freq = cfg_mod.roundTo(cfg_mod.clampf(m.osc_freq + w.rng.range(-0.6, 0.6), 0.3, 3.0), 0.1); },
                8 => { m.sig_bias = cfg_mod.roundTo(cfg_mod.clampf(m.sig_bias + w.rng.range(-0.4, 0.4), -1.0, 1.0), 0.05); m.sig_in_freq = @intCast(w.rng.index(4)); m.freq_mult = cfg_mod.roundTo(cfg_mod.clampf(m.freq_mult + w.rng.range(-0.8, 0.8), -2.0, 2.0), 0.1); },
                else => { m.sense_target = @intCast(w.rng.index(3)); m.sec_type = @intCast(w.rng.index(2)); },
            }
        }
    }
    return new_slot;
}

pub const SmartMutResult = struct {
    genome_slot: u16,
    reset_to_root: bool,
};

fn attachOrgan(
    w: *World,
    modes: *[MODE_COUNT]Mode,
    used: *[MODE_COUNT]bool,
    new_type: CellType,
    never_split_opt: bool,
    is_pred: bool,
    has_photo: bool,
) i32 {
    var s_new: i32 = -1;
    for (1..MODE_COUNT) |i| {
        if (!used[i]) {
            used[i] = true;
            s_new = @intCast(i);
            break;
        }
    }
    if (s_new < 0) return -1;
    const s_u: u8 = @intCast(s_new);

    const cur_reach = getReachableModes(modes);
    var hosts: [MODE_COUNT]u8 = undefined;
    var hlen: usize = 0;
    for (cur_reach.items[0..cur_reach.len]) |ri| {
        const rm = &modes[ri];
        if (rm.never_split == 0 and rm.getType() != .gametocyte and rm.adhesin != 0) {
            hosts[hlen] = ri;
            hlen += 1;
        }
    }
    if (hlen == 0) {
        for (cur_reach.items[0..cur_reach.len]) |ri| {
            const rm = &modes[ri];
            if (rm.never_split == 0 and rm.getType() != .gametocyte) {
                hosts[hlen] = ri;
                hlen += 1;
            }
        }
    }
    const h_idx: u8 = if (hlen > 0) hosts[w.rng.index(hlen)] else 0;
    const host = &modes[h_idx];
    if (host.never_split != 0 or host.getType() == .gametocyte) return -1;

    const is_terminal = never_split_opt or new_type == .gametocyte or new_type == .stemocyte;
    const ang_choices = [_]f32{ -150, -120, -90, -60, -45, 0, 45, 60, 90, 120, 150 };
    const c_ang_choices = [_]f32{ -60, -45, -30, 0, 30, 45, 60 };
    const ang = ang_choices[w.rng.index(ang_choices.len)];
    const c1a = c_ang_choices[w.rng.index(c_ang_choices.len)];
    const c2a = -c1a;

    const use_c2 = host.child1 == 0 or (host.child2 != 0 and w.rng.float() < 0.65);
    const old_target = if (use_c2) host.child2 else host.child1;

    var mode = Mode.initDefault(new_type);
    mode.hue = randHue(w, host.hue);
    mode.split_mass = cfg_mod.roundTo(w.rng.range(1.15, 2.0), 0.01);
    mode.split_angle = ang;
    mode.child1 = if (is_terminal) 0 else s_u;
    mode.child2 = if (is_terminal) 0 else old_target;
    mode.adhesin = if (new_type != .gametocyte) 1 else 0;
    mode.max_connections = @intCast(w.rng.intRange(2, 7));
    mode.keep_adhesin1 = 1;
    mode.keep_adhesin2 = if (w.rng.float() < 0.75) 1 else 0;
    mode.c1_angle = c1a;
    mode.c2_angle = c2a;
    mode.never_split = if (never_split_opt) 1 else 0;

    const em = getEmittedChannels(modes);
    configureLogicalMode(w, modes, &mode, em.items[0..em.len], is_pred, has_photo, &cur_reach, false);
    if (!is_terminal and new_type != .virocyte) {
        mode.child1 = s_u;
        mode.child2 = old_target;
    }
    if (new_type == .virocyte) {
        mode.child1 = 0;
        mode.child2 = old_target;
    }
    modes[s_u] = mode;

    if (is_terminal and host.child1 == 0 and host.child2 == 0) {
        host.child2 = s_u;
    } else if (is_terminal and old_target == 0) {
        if (use_c2 and host.child1 != 0) {
            modes[s_u].never_split = 0;
            if (new_type != .gametocyte) modes[s_u].child2 = 0;
            host.child2 = s_u;
        } else {
            host.child1 = s_u;
        }
    } else {
        if (use_c2) host.child2 = s_u else host.child1 = s_u;
    }

    host.adhesin = 1;
    const min_mc: u8 = @intCast(w.rng.intRange(4, 8));
    if (host.max_connections < min_mc) host.max_connections = min_mc;
    return s_new;
}

pub fn mutateGenomeSmart(w: *World, src_slot: u16, cfg: *const EnvConfig) SmartMutResult {
    const new_slot = w.cloneGenomeSlot(src_slot, true);
    const g = &w.genomes[new_slot];
    const src_id = w.genomes[src_slot].id;

    const reach = getReachableModes(&g.modes);
    var types_in: [CELL_TYPE_COUNT]bool = @splat(false);
    var used: [MODE_COUNT]bool = @splat(false);
    for (reach.items[0..reach.len]) |ri| {
        used[ri] = true;
        const ct = g.modes[ri].cell_type;
        if (ct < CELL_TYPE_COUNT) types_in[ct] = true;
    }

    // Анализ среды (быстрый скан с шагом при большом числе клеток)
    const total_cells: f32 = @floatFromInt(@max(@as(u32, 1), w.cell_count));
    const food_per_cell = @as(f32, @floatFromInt(w.food_count)) / total_cells;
    var pred_cells: u32 = 0;
    var prey_cells: u32 = 0;
    var has_threats = false;
    const step: u32 = if (w.cell_count > 1000) 4 else 1;
    var ci: u32 = 0;
    while (ci < w.cell_count) : (ci += step) {
        const c = &w.cells[ci];
        const ct = w.getMode(c).getType();
        if (ct == .devorocyte) pred_cells += step;
        if (w.genomes[c.genome_slot].id != src_id) {
            if (ct == .devorocyte or ct == .virocyte or ct == .secrocyte or ct == .spinocyte) has_threats = true;
            if (ct != .devorocyte and ct != .keratinocyte) prey_cells += step;
        }
    }
    const pred_ratio = @as(f32, @floatFromInt(pred_cells)) / total_cells;
    const is_pred = types_in[@intFromEnum(CellType.devorocyte)];
    const has_photo = types_in[@intFromEnum(CellType.photocyte)];
    const has_light = cfg.light_base > 0.35;
    const has_grav = cfg.gravity > 0.008;
    const starving = (is_pred and (prey_cells < 8 or pred_ratio > 0.32)) or (!is_pred and food_per_cell < 1.1);
    var reset_to_root = false;

    const op = w.rng.float();

    // === СТРАТЕГИЯ 1: 8 архитектур крупных организмов ===
    if ((reach.len <= 3 and op < 0.48) or (reach.len <= 5 and op < 0.08)) {
        const base_hue = randHue(w, null);
        const core_feeder: CellType = if (has_light)
            switch (w.rng.index(3)) {
                0 => .phagocyte,
                1 => .photocyte,
                else => .nitrocyte,
            }
        else if (w.rng.float() < 0.5)
            .phagocyte
        else
            .nitrocyte;

        const arch = w.rng.index(8);
        const allocFree = struct {
            fn f(u: *[MODE_COUNT]bool) i32 {
                for (1..MODE_COUNT) |i| {
                    if (!u[i]) {
                        u[i] = true;
                        return @intCast(i);
                    }
                }
                return -1;
            }
        }.f;

        if (arch == 0) {
            // Гекса-колония
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            const s4 = allocFree(&used);
            if (s4 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const k4: u8 = @intCast(s4);
                const sup_list = [_]CellType{ .lipocyte, .nitrocyte, .keratinocyte, .glueocyte, .sporocyte, .buoyocyte };
                const out_list = [_]CellType{ .ciliocyte, .flagellocyte, .spinocyte, .secrocyte, .virocyte, .gametocyte };
                const sup = sup_list[w.rng.index(sup_list.len)];
                const out_t = out_list[w.rng.index(out_list.len)];

                var m0 = Mode.initDefault(core_feeder);
                m0.hue = base_hue;
                m0.split_mass = cfg_mod.roundTo(w.rng.range(1.25, 1.55), 0.01);
                m0.split_angle = cfg_mod.roundTo(w.rng.range(-60, 60), 15);
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = @intCast(w.rng.intRange(5, 8));
                m0.nutrient_priority = 2.0;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(sup);
                m1.hue = randHue(w, base_hue);
                m1.split_mass = cfg_mod.roundTo(w.rng.range(1.3, 1.65), 0.01);
                m1.split_angle = 60;
                m1.child1 = k1;
                m1.child2 = k2;
                m1.adhesin = 1;
                m1.max_connections = @intCast(w.rng.intRange(5, 8));
                m1.c1_angle = 60;
                m1.c2_angle = -60;
                configureLogicalMode(w, &g.modes, &m1, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(core_feeder);
                m2.hue = randHue(w, base_hue);
                m2.split_mass = cfg_mod.roundTo(w.rng.range(1.3, 1.55), 0.01);
                m2.split_angle = 90;
                m2.child1 = k3;
                m2.child2 = k4;
                m2.adhesin = 1;
                m2.max_connections = 6;
                m2.keep_adhesin2 = 0;
                m2.c1_angle = 45;
                m2.c2_angle = -45;
                m2.nutrient_priority = 1.7;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(out_t);
                m3.hue = randHue(w, null);
                m3.split_mass = 2.6;
                m3.child1 = if (out_t == .virocyte or out_t == .gametocyte) 0 else k3;
                m3.child2 = k3;
                m3.adhesin = 0;
                m3.never_split = if (out_t != .gametocyte) 1 else 0;
                configureLogicalMode(w, &g.modes, &m3, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k3] = m3;

                var m4 = Mode.initDefault(core_feeder);
                m4.hue = base_hue;
                m4.split_mass = cfg_mod.roundTo(w.rng.range(1.6, 2.0), 0.01);
                m4.child1 = 0;
                m4.child2 = k2;
                m4.adhesin = 0;
                m4.keep_adhesin1 = 0;
                m4.keep_adhesin2 = 1;
                m4.nutrient_priority = 1.5;
                g.modes[k4] = m4;

                reset_to_root = true;
            }
        } else if (arch == 1) {
            // Рулевой пловец / хищник / паразит
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            const s4 = allocFree(&used);
            if (s4 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const k4: u8 = @intCast(s4);
                const head: CellType = if (prey_cells >= 10 and pred_ratio < 0.25 and w.rng.float() < 0.35)
                    (if (w.rng.float() < 0.5) .devorocyte else .virocyte)
                else
                    core_feeder;
                const ch: u8 = @intCast(w.rng.index(4));
                const wings = [_]f32{ 45, 55, 65, 75 };
                const wing_ang = wings[w.rng.index(wings.len)];
                const spd = cfg_mod.roundTo(w.rng.range(0.22, 0.44), 0.01);
                const h2 = randHue(w, null);

                var m0 = Mode.initDefault(head);
                m0.hue = base_hue;
                m0.split_mass = 1.45;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = 5;
                m0.nutrient_priority = 1.8;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(if (head == .virocyte) core_feeder else head);
                m1.hue = randHue(w, base_hue);
                m1.split_mass = 1.95;
                m1.child1 = 0;
                m1.child2 = k1;
                m1.adhesin = 0;
                m1.keep_adhesin1 = 0;
                m1.keep_adhesin2 = 1;
                m1.nutrient_priority = 1.9;
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(.stereocyte);
                m2.hue = randHue(w, null);
                m2.split_mass = 1.15;
                m2.split_angle = 90;
                m2.child1 = k3;
                m2.child2 = k4;
                m2.adhesin = 1;
                m2.max_connections = 4;
                m2.c1_angle = -wing_ang;
                m2.c2_angle = wing_ang;
                m2.sig_out = ch;
                m2.sense_target = if (head == .devorocyte or head == .virocyte) 1 else (if (head == .photocyte) 2 else 0);
                m2.nutrient_priority = 2.1;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(.flagellocyte);
                m3.hue = h2;
                m3.split_mass = 2.8;
                m3.child1 = k3;
                m3.child2 = k3;
                m3.never_split = 1;
                m3.swim_force = spd;
                m3.sig_in = ch;
                m3.sig_mult = 1.3;
                m3.sig_in2 = @intCast(ch);
                m3.sig_mult2 = 0.9;
                m3.nutrient_priority = 0.45;
                g.modes[k3] = m3;

                var m4 = m3;
                m4.child1 = k4;
                m4.child2 = k4;
                m4.sig_mult = -1.3;
                g.modes[k4] = m4;

                reset_to_root = true;
            }
        } else if (arch == 2) {
            // Многоканальный червь
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            const s4 = allocFree(&used);
            const s5 = allocFree(&used);
            if (s5 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const k4: u8 = @intCast(s4);
                const k5: u8 = @intCast(s5);

                var m0 = Mode.initDefault(core_feeder);
                m0.hue = base_hue;
                m0.split_mass = 1.45;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.keep_adhesin1 = 0;
                m0.keep_adhesin2 = 0;
                m0.nutrient_priority = 1.6;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(.stereocyte);
                m1.hue = randHue(w, null);
                m1.split_mass = 1.95;
                m1.child1 = 0;
                m1.child2 = k1;
                m1.keep_adhesin1 = 0;
                m1.keep_adhesin2 = 1;
                m1.sig_out = 0;
                m1.sense_target = 0;
                m1.nutrient_priority = 1.6;
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(.myocyte);
                m2.hue = randHue(w, base_hue);
                m2.split_mass = 1.05;
                m2.child1 = k2;
                m2.child2 = k3;
                m2.adhesin = 1;
                m2.max_connections = 3;
                m2.keep_adhesin2 = 0;
                m2.sig_in = 0;
                m2.sig_mult = 0.9;
                m2.sig_in_turn = 0;
                m2.myo_turn = 1.1;
                m2.sig_in_contract = 1;
                m2.myo_contract = 1.8;
                m2.sig_in_lift = 1;
                m2.myo_lift = -1.8;
                m2.nutrient_priority = 1.8;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(.neurocyte);
                m3.hue = randHue(w, null);
                m3.split_mass = 1.0;
                m3.child1 = k3;
                m3.child2 = k4;
                m3.adhesin = 1;
                m3.max_connections = 3;
                m3.keep_adhesin2 = 0;
                m3.neuro_mode = 0;
                m3.sig_out = 1;
                m3.osc_freq = cfg_mod.roundTo(w.rng.range(1.3, 2.3), 0.1);
                m3.nutrient_priority = 2.5;
                g.modes[k3] = m3;

                var m4 = Mode.initDefault(.myocyte);
                m4.hue = randHue(w, base_hue);
                m4.split_mass = 1.15;
                m4.child1 = k4;
                m4.child2 = k5;
                m4.adhesin = 1;
                m4.max_connections = 3;
                m4.keep_adhesin2 = 0;
                m4.sig_in = 0;
                m4.sig_mult = -0.6;
                m4.sig_in_contract = 1;
                m4.myo_contract = 1.8;
                m4.sig_in_lift = 1;
                m4.myo_lift = 1.8;
                m4.nutrient_priority = 1.2;
                g.modes[k4] = m4;

                var m5 = Mode.initDefault(core_feeder);
                m5.hue = randHue(w, base_hue);
                m5.split_mass = 2.8;
                m5.child1 = k5;
                m5.child2 = k5;
                m5.never_split = 1;
                m5.nutrient_priority = 0.8;
                g.modes[k5] = m5;

                reset_to_root = true;
            }
        } else if (arch == 3) {
            // Коралл-пылесос
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            if (s3 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const traps = [_]CellType{ .spinocyte, .glueocyte, .secrocyte, .keratinocyte };
                const trap = traps[w.rng.index(traps.len)];

                var m0 = Mode.initDefault(.phagocyte);
                m0.hue = base_hue;
                m0.split_mass = 1.45;
                m0.split_angle = 60;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = 6;
                m0.nutrient_priority = 1.8;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(.ciliocyte);
                m1.hue = randHue(w, null);
                m1.split_mass = 1.4;
                m1.split_angle = -60;
                m1.child1 = k1;
                m1.child2 = k3;
                m1.adhesin = 1;
                m1.max_connections = 5;
                m1.keep_adhesin2 = 0;
                m1.nutrient_priority = 1.4;
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(.nitrocyte);
                m2.hue = randHue(w, null);
                m2.split_mass = 1.85;
                m2.child1 = 0;
                m2.child2 = k2;
                m2.keep_adhesin1 = 0;
                m2.keep_adhesin2 = 1;
                m2.nutrient_priority = 1.3;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(trap);
                m3.hue = randHue(w, null);
                m3.split_mass = 2.8;
                m3.child1 = k3;
                m3.child2 = k3;
                m3.never_split = 1;
                configureLogicalMode(w, &g.modes, &m3, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k3] = m3;

                reset_to_root = true;
            }
        } else if (arch == 4) {
            // Плавучий плот
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            if (s3 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);

                var m0 = Mode.initDefault(core_feeder);
                m0.hue = base_hue;
                m0.split_mass = 1.4;
                m0.split_angle = 90;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = 6;
                m0.nutrient_priority = 1.8;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(.buoyocyte);
                m1.hue = randHue(w, null);
                m1.split_mass = 1.45;
                m1.split_angle = -90;
                m1.child1 = k1;
                m1.child2 = k3;
                m1.adhesin = 1;
                m1.max_connections = 5;
                configureLogicalMode(w, &g.modes, &m1, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(.lipocyte);
                m2.hue = randHue(w, null);
                m2.split_mass = 1.9;
                m2.child1 = 0;
                m2.child2 = k2;
                m2.keep_adhesin1 = 0;
                m2.keep_adhesin2 = 1;
                m2.nutrient_priority = 1.2;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(.sporocyte);
                m3.hue = randHue(w, null);
                m3.split_mass = 2.8;
                m3.child1 = k3;
                m3.child2 = k3;
                m3.never_split = 1;
                configureLogicalMode(w, &g.modes, &m3, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k3] = m3;

                reset_to_root = true;
            }
        } else if (arch == 5) {
            // Метаморф со Стемоцитом
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            const s4 = allocFree(&used);
            if (s4 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const k4: u8 = @intCast(s4);
                const m1_list = [_]CellType{ .spinocyte, .devorocyte, .secrocyte, .keratinocyte, .virocyte };
                const m2_list = [_]CellType{ .flagellocyte, .sporocyte, .ciliocyte };
                const morph1 = m1_list[w.rng.index(m1_list.len)];
                const morph2 = m2_list[w.rng.index(m2_list.len)];

                var m0 = Mode.initDefault(core_feeder);
                m0.hue = base_hue;
                m0.split_mass = 1.4;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = 5;
                m0.nutrient_priority = 1.9;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(.senseocyte);
                m1.hue = randHue(w, null);
                m1.split_mass = 1.85;
                m1.split_angle = 90;
                m1.child1 = 0;
                m1.child2 = k1;
                m1.keep_adhesin1 = 0;
                m1.keep_adhesin2 = 1;
                m1.sense_target = 1;
                m1.sig_out = 2;
                m1.nutrient_priority = 1.6;
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(.stemocyte);
                m2.hue = randHue(w, null);
                m2.split_mass = 2.8;
                m2.child1 = k3;
                m2.child2 = k4;
                m2.never_split = 1;
                m2.sig_in = 2;
                m2.sig_mult = 1.5;
                m2.sig_in2 = 2;
                m2.sig_mult2 = -1.2;
                m2.nutrient_priority = 1.0;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(morph1);
                m3.hue = randHue(w, null);
                m3.split_mass = 2.8;
                m3.child1 = if (morph1 == .virocyte) 0 else k3;
                m3.child2 = k3;
                m3.never_split = 1;
                configureLogicalMode(w, &g.modes, &m3, &[_]u8{2}, is_pred, has_photo, &reach, false);
                g.modes[k3] = m3;

                var m4 = Mode.initDefault(morph2);
                m4.hue = randHue(w, null);
                m4.split_mass = 2.8;
                m4.child1 = k4;
                m4.child2 = k4;
                m4.never_split = 1;
                configureLogicalMode(w, &g.modes, &m4, &[_]u8{2}, is_pred, has_photo, &reach, false);
                g.modes[k4] = m4;

                reset_to_root = true;
            }
        } else if (arch == 6) {
            // Клейко-вирусный или шипастый охотник
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            if (s3 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const wpns = [_]CellType{ .spinocyte, .devorocyte, .secrocyte };
                const wpn: CellType = if (prey_cells >= 8 and w.rng.float() < 0.55) .virocyte else wpns[w.rng.index(wpns.len)];

                var m0 = Mode.initDefault(core_feeder);
                m0.hue = base_hue;
                m0.split_mass = 1.45;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = 5;
                m0.nutrient_priority = 1.8;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(.glueocyte);
                m1.hue = randHue(w, null);
                m1.split_mass = 1.85;
                m1.split_angle = 60;
                m1.child1 = 0;
                m1.child2 = k3;
                m1.keep_adhesin1 = 0;
                m1.keep_adhesin2 = 1;
                m1.nutrient_priority = 1.5;
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(wpn);
                m2.hue = randHue(w, null);
                m2.split_mass = 2.8;
                m2.child1 = if (wpn == .virocyte) 0 else k2;
                m2.child2 = k2;
                m2.never_split = 1;
                configureLogicalMode(w, &g.modes, &m2, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(.flagellocyte);
                m3.hue = randHue(w, null);
                m3.split_mass = 2.8;
                m3.child1 = k3;
                m3.child2 = k3;
                m3.never_split = 1;
                configureLogicalMode(w, &g.modes, &m3, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k3] = m3;

                reset_to_root = true;
            }
        } else {
            // Половая колония
            const s1 = allocFree(&used);
            const s2 = allocFree(&used);
            const s3 = allocFree(&used);
            if (s3 >= 0) {
                const k1: u8 = @intCast(s1);
                const k2: u8 = @intCast(s2);
                const k3: u8 = @intCast(s3);
                const extras = [_]CellType{ .keratinocyte, .spinocyte, .ciliocyte, .lipocyte, .flagellocyte };
                const ex = extras[w.rng.index(extras.len)];

                var m0 = Mode.initDefault(core_feeder);
                m0.hue = base_hue;
                m0.split_mass = 1.45;
                m0.split_angle = 60;
                m0.child1 = k1;
                m0.child2 = k2;
                m0.adhesin = 1;
                m0.max_connections = 6;
                m0.nutrient_priority = 1.8;
                g.modes[0] = m0;

                var m1 = Mode.initDefault(core_feeder);
                m1.hue = randHue(w, base_hue);
                m1.split_mass = 1.85;
                m1.split_angle = -60;
                m1.child1 = 0;
                m1.child2 = k3;
                m1.keep_adhesin1 = 0;
                m1.keep_adhesin2 = 1;
                m1.nutrient_priority = 1.6;
                g.modes[k1] = m1;

                var m2 = Mode.initDefault(.gametocyte);
                m2.hue = randHue(w, null);
                m2.split_mass = 2.4;
                m2.child1 = 0;
                m2.child2 = 0;
                m2.nutrient_priority = 1.1;
                g.modes[k2] = m2;

                var m3 = Mode.initDefault(ex);
                m3.hue = randHue(w, null);
                m3.split_mass = 2.8;
                m3.child1 = k3;
                m3.child2 = k3;
                m3.never_split = 1;
                configureLogicalMode(w, &g.modes, &m3, &[_]u8{}, is_pred, has_photo, &reach, false);
                g.modes[k3] = m3;

                reset_to_root = true;
            }
        }
    }
    // === СТРАТЕГИЯ 2: Пристройка органа из всех 20 типов ===
    else if (reach.len < 10 and op < 0.72) {
        var weights: [CELL_TYPE_COUNT]f32 = undefined;
        var sum_w: f32 = 0;
        for (0..CELL_TYPE_COUNT) |ti| {
            const t: CellType = @enumFromInt(ti);
            var wt: f32 = if (types_in[ti]) 1.2 else 2.6;
            if (t == .buoyocyte and has_grav) wt += 2.8;
            if ((t == .nitrocyte or t == .sporocyte or t == .lipocyte) and (cfg.day_night != 0 or starving)) wt += 2.2;
            if ((t == .spinocyte or t == .keratinocyte or t == .secrocyte) and has_threats) wt += 2.4;
            if ((t == .devorocyte or t == .virocyte) and (prey_cells < 8 or pred_ratio > 0.30)) wt *= 0.45;
            if (t == .photocyte and !has_light) wt *= 0.45;
            weights[ti] = wt;
            sum_w += wt;
        }
        var rv = w.rng.float() * sum_w;
        var new_type: CellType = .phagocyte;
        for (0..CELL_TYPE_COUNT) |ti| {
            rv -= weights[ti];
            if (rv <= 0) {
                new_type = @enumFromInt(ti);
                break;
            }
        }
        const em = getEmittedChannels(&g.modes);
        if ((new_type == .myocyte or new_type == .stemocyte) and em.len == 0) {
            const src_type: CellType = if (new_type == .myocyte)
                (if (w.rng.float() < 0.5) .neurocyte else .stereocyte)
            else
                (if (w.rng.float() < 0.5) .senseocyte else .neurocyte);
            const src_idx = attachOrgan(w, &g.modes, &used, src_type, false, is_pred, has_photo);
            if (src_idx >= 0) {
                const new_ch = g.modes[@intCast(src_idx)].sig_out;
                const org_idx = attachOrgan(w, &g.modes, &used, new_type, new_type == .stemocyte, is_pred, has_photo);
                if (org_idx >= 0) {
                    const om = &g.modes[@intCast(org_idx)];
                    om.sig_in = new_ch;
                    if (new_type == .myocyte) {
                        om.sig_in_contract = @intCast(new_ch);
                        om.sig_in_lift = @intCast(new_ch);
                    }
                    autoWireReceivers(w, &g.modes, new_ch);
                }
            }
        } else if (new_type == .stereocyte or new_type == .senseocyte or new_type == .neurocyte) {
            const idx = attachOrgan(w, &g.modes, &used, new_type, false, is_pred, has_photo);
            if (idx >= 0) {
                const out_ch = g.modes[@intCast(idx)].sig_out;
                autoWireReceivers(w, &g.modes, out_ch);
                if (w.rng.float() < 0.45 and getReachableModes(&g.modes).len < 10) {
                    const effs = [_]CellType{ .flagellocyte, .myocyte, .secrocyte, .ciliocyte, .sporocyte, .buoyocyte, .stemocyte };
                    const eff = effs[w.rng.index(effs.len)];
                    const e_idx = attachOrgan(w, &g.modes, &used, eff, eff == .flagellocyte or eff == .stemocyte, is_pred, has_photo);
                    if (e_idx >= 0) {
                        const emode = &g.modes[@intCast(e_idx)];
                        emode.sig_in = out_ch;
                        if (@abs(emode.sig_mult) < 0.1) emode.sig_mult = cfg_mod.roundTo(w.rng.sign() * w.rng.range(0.8, 1.8), 0.1);
                    }
                }
            }
        } else {
            const is_term = (new_type == .flagellocyte or new_type == .gametocyte or new_type == .virocyte) and w.rng.float() < 0.65;
            _ = attachOrgan(w, &g.modes, &used, new_type, is_term and new_type != .gametocyte, is_pred, has_photo);
        }
    }
    // === СТРАТЕГИЯ 3: Глубокая мутация параметров и цветов ===
    else if (op < 0.90) {
        const em = getEmittedChannels(&g.modes);
        const max_c: i32 = @intCast(@min(@as(usize, 3), reach.len));
        const count: usize = @intCast(w.rng.intRange(1, max_c));
        if (w.rng.float() < 0.25) {
            const shift: f32 = @floatFromInt(w.rng.intRange(25, 335));
            for (reach.items[0..reach.len]) |ri| {
                g.modes[ri].hue = @round(@mod(g.modes[ri].hue + shift, 360.0));
            }
        }
        var k: usize = 0;
        while (k < count) : (k += 1) {
            const idx = reach.items[w.rng.index(reach.len)];
            const m = &g.modes[idx];
            const prop = w.rng.float();
            if (prop < 0.18) {
                m.hue = @floatFromInt(w.rng.intRange(0, 359));
            } else if (prop < 0.34) {
                m.split_mass = cfg_mod.roundTo(cfg_mod.clampf(m.split_mass + w.rng.range(-0.35, 0.35), 0.85, 2.65), 0.01);
            } else if (prop < 0.50) {
                m.split_angle = @round(@mod(m.split_angle + w.rng.range(-60, 60) + 540.0, 360.0) - 180.0);
                if (w.rng.float() < 0.5) {
                    m.c1_angle = cfg_mod.roundTo(w.rng.range(-90, 90), 15);
                    m.c2_angle = if (w.rng.float() < 0.7) -m.c1_angle else cfg_mod.roundTo(w.rng.range(-90, 90), 15);
                }
            } else if (prop < 0.64) {
                const deltas = [_]i32{ -1, 1, 2 };
                const d = deltas[w.rng.index(3)];
                m.max_connections = @intCast(@max(1, @min(8, @as(i32, m.max_connections) + d)));
                if (w.rng.float() < 0.4) m.keep_adhesin2 = if (m.keep_adhesin2 != 0) 0 else 1;
            } else if (prop < 0.78) {
                const t = m.getType();
                const is_app = m.never_split != 0 or t == .flagellocyte or t == .keratinocyte or t == .spinocyte;
                const lo: f32 = if (is_app) 0.25 else 1.0;
                const hi: f32 = if (is_app) 1.5 else 3.6;
                m.nutrient_priority = cfg_mod.roundTo(cfg_mod.clampf(m.nutrient_priority + w.rng.range(-0.6, 0.6), lo, hi), 0.01);
            } else {
                configureLogicalMode(w, &g.modes, m, em.items[0..em.len], is_pred, has_photo, &reach, w.rng.float() < 0.4);
            }
        }
    }
    // === СТРАТЕГИЯ 4: Замена типа клетки + перекалибровка ===
    else {
        const idx = reach.items[w.rng.index(reach.len)];
        const m = &g.modes[idx];
        const feeders = [_]CellType{ .phagocyte, .photocyte, .nitrocyte };
        const weapons = [_]CellType{ .devorocyte, .spinocyte, .secrocyte, .virocyte, .glueocyte };
        const supports = [_]CellType{ .lipocyte, .keratinocyte, .buoyocyte, .ciliocyte, .sporocyte, .gametocyte };
        const controls = [_]CellType{ .stereocyte, .senseocyte, .neurocyte, .myocyte, .flagellocyte, .stemocyte };

        var new_t: CellType = undefined;
        if (is_pred and (prey_cells < 8 or pred_ratio > 0.30) and m.getType() == .devorocyte) {
            new_t = if (has_light and w.rng.float() < 0.5) .photocyte else .phagocyte;
        } else if (idx == 0) {
            new_t = if (has_light) feeders[w.rng.index(feeders.len)] else (if (w.rng.float() < 0.5) .phagocyte else .nitrocyte);
        } else if (w.rng.float() < 0.45) {
            new_t = @enumFromInt(w.rng.index(CELL_TYPE_COUNT));
        } else {
            const cur = m.getType();
            new_t = switch (cur) {
                .phagocyte, .photocyte, .nitrocyte => feeders[w.rng.index(feeders.len)],
                .devorocyte, .spinocyte, .secrocyte, .virocyte, .glueocyte => weapons[w.rng.index(weapons.len)],
                .lipocyte, .keratinocyte, .buoyocyte, .ciliocyte, .sporocyte, .gametocyte => supports[w.rng.index(supports.len)],
                else => controls[w.rng.index(controls.len)],
            };
        }
        m.cell_type = @intFromEnum(new_t);
        const em = getEmittedChannels(&g.modes);
        configureLogicalMode(w, &g.modes, m, em.items[0..em.len], is_pred, has_photo, &reach, true);
        if (new_t == .stereocyte or new_t == .senseocyte or new_t == .neurocyte) {
            autoWireReceivers(w, &g.modes, m.sig_out);
        }
    }

    const ok = isViableGenome(&g.modes, prey_cells > 4);
    if (!ok) {
        w.genomes[new_slot].active = false;
        return .{ .genome_slot = src_slot, .reset_to_root = false };
    }
    return .{ .genome_slot = new_slot, .reset_to_root = reset_to_root };
}

pub fn divideCellAt(w: *World, parent_idx: u32, mut_chance: f32, step_dist_mult: f32, cfg: *const EnvConfig) void {
    if (parent_idx >= w.cell_count) return;
    const parent = w.cells[parent_idx];
    const mode = w.genomes[parent.genome_slot].modes[if (parent.mode_idx < MODE_COUNT) parent.mode_idx else 0];

    const g1_slot = parent.genome_slot;
    var g2_slot = parent.genome_slot;
    var c2_mode = mode.child2;
    var make_adhesin = mode.adhesin != 0;
    var detached_mutant = false;
    const gen_next = parent.generation + 1;

    if (cfg.mutation_mode != 2 and mut_chance > 0.0) {
        if (cfg.mutation_mode == 1) {
            if (w.rng.float() < mut_chance) {
                g2_slot = mutateGenomeRandom(w, parent.genome_slot);
                if (mode.adhesin != 0) {
                    make_adhesin = false;
                    detached_mutant = true;
                }
            }
        } else if (mode.adhesin == 0 and w.rng.float() < mut_chance) {
            const res = mutateGenomeSmart(w, parent.genome_slot, cfg);
            g2_slot = res.genome_slot;
            if (res.reset_to_root) c2_mode = 0;
        } else if (mode.adhesin != 0 and w.rng.float() < mut_chance * 0.25) {
            const reach_now = getReachableModes(&w.genomes[parent.genome_slot].modes);
            var has_detacher = false;
            for (reach_now.items[0..reach_now.len]) |ri| {
                const rm = &w.genomes[parent.genome_slot].modes[ri];
                if (rm.never_split == 0 and rm.adhesin == 0) {
                    has_detacher = true;
                    break;
                }
            }
            if (!has_detacher) {
                if (cfg.mutation_mode == 0) {
                    const res = mutateGenomeSmart(w, parent.genome_slot, cfg);
                    g2_slot = res.genome_slot;
                } else {
                    g2_slot = mutateGenomeRandom(w, parent.genome_slot);
                }
                c2_mode = 0;
                make_adhesin = false;
                detached_mutant = true;
            }
        }
    }

    // Сохраняем старых соседей по их уникальным cell.id (и индексам до удаления)
    const OldLink = struct {
        nb_id: u32,
        nb_idx: u32,
        parent_rel: f32,
        nb_rel: f32,
    };
    var old_links: [8]OldLink = undefined;
    const old_count = parent.link_count;
    for (0..old_count) |k| {
        const li = parent.link_ids[k];
        const l = &w.links[li];
        if (l.a == parent_idx) {
            old_links[k] = .{
                .nb_id = w.cells[l.b].id,
                .nb_idx = l.b,
                .parent_rel = l.rel_a,
                .nb_rel = l.rel_b,
            };
        } else {
            old_links[k] = .{
                .nb_id = w.cells[l.a].id,
                .nb_idx = l.a,
                .parent_rel = l.rel_b,
                .nb_rel = l.rel_a,
            };
        }
    }

    // Защищаем g1_slot на время удаления родителя (чтобы ref_count не упал в 0 раньше спавна детей)
    w.retainGenome(g1_slot);
    const last_before_remove = w.cell_count - 1;
    w.removeCellAt(parent_idx, false);
    // Если сосед был последним элементом массива, он переехал на parent_idx!
    for (0..old_count) |k| {
        if (old_links[k].nb_idx == last_before_remove) {
            old_links[k].nb_idx = parent_idx;
        }
    }

    const split_rad = cfg_mod.wrapAngle(parent.angle + mode.split_angle * cfg_mod.DEG);
    const ox = @cos(split_rad) * (parent.r * step_dist_mult);
    const oy = @sin(split_rad) * (parent.r * step_dist_mult);
    const half_e = parent.energy * 0.5;
    const a1 = cfg_mod.wrapAngle(split_rad + mode.c1_angle * cfg_mod.DEG);
    const a2 = cfg_mod.wrapAngle(split_rad + mode.c2_angle * cfg_mod.DEG);

    const c1_opt = w.spawnCell(parent.x + ox, parent.y + oy, g1_slot, mode.child1, a1, half_e, gen_next);
    const c2_opt = w.spawnCell(parent.x - ox, parent.y - oy, g2_slot, c2_mode, a2, half_e, gen_next);
    w.releaseGenome(g1_slot);

    if (c1_opt != null and c2_opt != null) {
        const c1_idx = c1_opt.?;
        const c2_idx = c2_opt.?;
        const c1 = &w.cells[c1_idx];
        const c2 = &w.cells[c2_idx];

        c1.split_anim = 1.0;
        c2.split_anim = 1.0;
        c1.split_axis = split_rad;
        c2.split_axis = split_rad;
        c1.split_partner_id = c2.id;
        c2.split_partner_id = c1.id;

        const kick: f32 = if (make_adhesin) 0.35 else 0.65;
        c1.vx = parent.vx + @cos(split_rad) * kick;
        c1.vy = parent.vy + @sin(split_rad) * kick;
        c2.vx = parent.vx - @cos(split_rad) * kick;
        c2.vy = parent.vy - @sin(split_rad) * kick;

        if (make_adhesin) {
            w.linkCells(
                c1_idx,
                c2_idx,
                cfg_mod.wrapAngle(split_rad + cfg_mod.PI - a1),
                cfg_mod.wrapAngle(split_rad - a2),
            );
        }

        const keep1 = mode.keep_adhesin1 != 0;
        const keep2 = if (detached_mutant) false else (mode.keep_adhesin2 != 0);
        for (0..old_count) |k| {
            const item = old_links[k];
            if (item.nb_idx >= w.cell_count or w.cells[item.nb_idx].id != item.nb_id) continue;
            const world_dir = parent.angle + item.parent_rel;
            const dot = @cos(cfg_mod.wrapAngle(item.parent_rel - mode.split_angle * cfg_mod.DEG));
            if (dot > 0.05) {
                if (keep1) w.linkCells(c1_idx, item.nb_idx, cfg_mod.wrapAngle(world_dir - c1.angle), item.nb_rel);
            } else if (dot < -0.05) {
                if (keep2) w.linkCells(c2_idx, item.nb_idx, cfg_mod.wrapAngle(world_dir - c2.angle), item.nb_rel);
            } else {
                if (keep1) w.linkCells(c1_idx, item.nb_idx, cfg_mod.wrapAngle(world_dir - c1.angle), item.nb_rel);
                if (keep2) w.linkCells(c2_idx, item.nb_idx, cfg_mod.wrapAngle(world_dir - c2.angle), item.nb_rel);
            }
        }
    } else if (g2_slot != g1_slot and w.genomes[g2_slot].ref_count == 0) {
        w.genomes[g2_slot].active = false;
    }
}

pub fn spawnPrimordialSoup(w: *World) void {
    var i: u32 = 0;
    while (i < 18) : (i += 1) {
        const a = w.rng.float() * cfg_mod.TWO_PI;
        const d = @sqrt(w.rng.float()) * @max(20.0, w.radius - 80.0);
        var modes: [MODE_COUNT]Mode = undefined;
        for (0..MODE_COUNT) |k| {
            const t: CellType = @enumFromInt(w.rng.index(CELL_TYPE_COUNT));
            var m = Mode.initDefault(t);
            m.hue = @round(@mod(t.defaultHue() + (w.rng.float() - 0.5) * 40.0 + 360.0, 360.0));
            m.split_mass = cfg_mod.roundTo(1.4 + w.rng.float() * 1.1, 0.01);
            m.split_angle = @floatFromInt(w.rng.intRange(-180, 179));
            m.child1 = @intCast(w.rng.index(MODE_COUNT));
            m.child2 = @intCast(w.rng.index(MODE_COUNT));
            m.adhesin = if (w.rng.float() < 0.45) 1 else 0;
            m.swim_force = cfg_mod.roundTo(0.15 + w.rng.float() * 0.25, 0.01);
            m.nutrient_priority = cfg_mod.roundTo(0.5 + w.rng.float() * 1.5, 0.01);
            modes[k] = m;
        }
        const slot = w.allocGenome(0, &modes);
        if (w.spawnCell(@cos(a) * d, @sin(a) * d, slot, 0, w.rng.float() * cfg_mod.TWO_PI, 1.35, 1) == null) {
            w.genomes[slot].active = false;
        }
    }
}
