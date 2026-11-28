//! Состояние мира, структуры сущностей, пул геномов с ref-counting и пространственная сетка.

const cfg_mod = @import("config.zig");
const rng_mod = @import("rng.zig");

const Mode = cfg_mod.Mode;
const Genome = cfg_mod.Genome;
const Rng = rng_mod.Rng;

pub const RenderCell = extern struct {
    x: f32,
    y: f32,
    r: f32,
    angle: f32,
    hue: f32,
    energy: f32,
    tail_phase: f32,
    stretch: f32,
    grip: f32,
    armor: f32,
    mitosis_prep: f32,
    split_anim: f32,
    split_axis: f32,
    sig0: f32,
    sig1: f32,
    sig2: f32,
    sig3: f32,
    id: u32,
    age: u32,
    generation: u32,
    genome_id: u32,
    cell_type: u8,
    mode_idx: u8,
    dormant: u8,
    sec_type: u8,
    sig_out: u8,
    link_count: u8,
    _pad0: u8,
    _pad1: u8,
};

pub const RenderLink = extern struct {
    ax: f32,
    ay: f32,
    ar: f32,
    bx: f32,
    by: f32,
    br: f32,
    best_sig: f32,
};

pub const Cell = struct {
    id: u32 = 0,
    x: f32 = 0,
    y: f32 = 0,
    vx: f32 = 0,
    vy: f32 = 0,
    angle: f32 = 0,
    energy: f32 = 1.25,
    mass: f32 = 1.25,
    r: f32 = 10.0,
    genome_slot: u16 = 0,
    mode_idx: u8 = 0,
    dormant: u8 = 0,
    wants_divide: u8 = 0,
    link_count: u8 = 0,
    gx: u16 = 0,
    gy: u16 = 0,
    generation: u32 = 1,
    age: u32 = 0,
    fusion_cooldown: u16 = 0,
    _pad: u16 = 0,
    tail_phase: f32 = 0,
    signals: [4]f32 = .{ 0, 0, 0, 0 },
    osc_phase: f32 = 0,
    has_osc_phase: bool = false,
    mem: f32 = 0,
    stretch: f32 = 0,
    prev_sig: f32 = 0,
    has_prev_sig: bool = false,
    grip: f32 = 0,
    armor: f32 = 1.0,
    mitosis_prep: f32 = 0,
    split_anim: f32 = 0,
    split_axis: f32 = 0,
    split_partner_id: u32 = 0,
    link_ids: [8]u32 = @splat(cfg_mod.NO_LINK),
};

pub const Link = struct {
    a: u32 = 0,
    b: u32 = 0,
    rel_a: f32 = 0,
    rel_b: f32 = 0,
    bend_offset: f32 = 0,
    stretch_offset: f32 = 0,
};

pub const Food = extern struct {
    x: f32 = 0,
    y: f32 = 0,
    vx: f32 = 0,
    vy: f32 = 0,
    val: f32 = 0.55,
    r: f32 = 3.6,
    eaten: u8 = 0,
    _p0: u8 = 0,
    _p1: u8 = 0,
    _p2: u8 = 0,
};

pub const Particle = extern struct {
    x: f32 = 0,
    y: f32 = 0,
    vx: f32 = 0,
    vy: f32 = 0,
    life: f32 = 1.0,
    color_rgb: u32 = 0x38bdf8,
};

pub const RadZone = extern struct {
    x: f32 = 0,
    y: f32 = 0,
    r: f32 = 65.0,
    life: f32 = 1.0,
};

pub const Chem = extern struct {
    x: f32 = 0,
    y: f32 = 0,
    r: f32 = 16.0,
    life: f32 = 1.0,
    owner_genome_id: u32 = 0,
    chem_type: u8 = 0, // 0=toxin, 1=smell
    _p0: u8 = 0,
    _p1: u8 = 0,
    _p2: u8 = 0,
};

pub const World = struct {
    radius: f32 = 540.0,
    max_cells: u32 = 420,
    max_food: u32 = 520,
    is_preview: bool = false,
    next_cell_id: u32 = 1,
    next_genome_id: u32 = 100,
    ticks: u32 = 0,

    rng: Rng = undefined,

    cell_count: u32 = 0,
    link_count: u32 = 0,
    food_count: u32 = 0,
    particle_count: u32 = 0,
    rad_count: u32 = 0,
    chem_count: u32 = 0,

    grid_cols: u32 = 0,
    grid_radius: f32 = 0,
    grid_half: f32 = 0,
    inv_cell: f32 = 1.0 / cfg_mod.GRID_SIZE,

    cells: [cfg_mod.MAX_CELLS]Cell = undefined,
    links: [cfg_mod.MAX_LINKS]Link = undefined,
    foods: [cfg_mod.MAX_FOODS]Food = undefined,
    particles: [cfg_mod.MAX_PARTICLES]Particle = undefined,
    rad_zones: [cfg_mod.MAX_RAD_ZONES]RadZone = undefined,
    chems: [cfg_mod.MAX_CHEMS]Chem = undefined,
    genomes: [cfg_mod.MAX_GENOMES]Genome = undefined,

    // Пространственная сетка на статических связных списках (0 аллокаций!)
    c_head: [cfg_mod.MAX_GRID_CELLS]u32 = undefined,
    c_next: [cfg_mod.MAX_CELLS]u32 = undefined,
    f_head: [cfg_mod.MAX_GRID_CELLS]u32 = undefined,
    f_next: [cfg_mod.MAX_FOODS]u32 = undefined,

    // Плоские буферы для мгновенного чтения из JS (zero-copy)
    render_cells: [cfg_mod.MAX_CELLS]RenderCell = undefined,
    render_links: [cfg_mod.MAX_LINKS]RenderLink = undefined,

    // Временный буфер обмена геномом JS <-> WASM
    staging_modes: [cfg_mod.MODE_COUNT]Mode = undefined,

    pub fn init(self: *World, seed: u64) void {
        self.radius = 540.0;
        self.max_cells = 420;
        self.max_food = 520;
        self.is_preview = false;
        self.next_cell_id = 1;
        self.next_genome_id = 100;
        self.ticks = 0;
        self.rng = Rng.init(seed);
        self.cell_count = 0;
        self.link_count = 0;
        self.food_count = 0;
        self.particle_count = 0;
        self.rad_count = 0;
        self.chem_count = 0;
        self.grid_cols = 0;
        self.grid_radius = 0;
        for (0..cfg_mod.MAX_GENOMES) |i| {
            self.genomes[i].active = false;
            self.genomes[i].ref_count = 0;
            self.genomes[i].id = 0;
        }
        self.ensureGrids();
    }

    pub fn clear(self: *World) void {
        self.cell_count = 0;
        self.link_count = 0;
        self.food_count = 0;
        self.particle_count = 0;
        self.rad_count = 0;
        self.chem_count = 0;
        self.ticks = 0;
        for (0..cfg_mod.MAX_GENOMES) |i| {
            self.genomes[i].active = false;
            self.genomes[i].ref_count = 0;
        }
    }

    pub fn ensureGrids(self: *World) void {
        if (self.grid_cols > 0 and self.grid_radius == self.radius) return;
        self.grid_radius = self.radius;
        const raw_cols: u32 = @intFromFloat(@ceil((self.radius * 2.0) / cfg_mod.GRID_SIZE) + 2.0);
        const cols: u32 = @min(@as(u32, cfg_mod.MAX_GRID_COLS), @max(@as(u32, 4), raw_cols));
        self.grid_cols = cols;
        self.grid_half = @as(f32, @floatFromInt(cols)) * cfg_mod.GRID_SIZE * 0.5;
        self.inv_cell = 1.0 / cfg_mod.GRID_SIZE;
    }

    pub fn genGenomeId(self: *World) u32 {
        const id = self.next_genome_id;
        self.next_genome_id +%= 1;
        if (self.next_genome_id == 0) self.next_genome_id = 1;
        return id;
    }

    pub fn allocGenome(self: *World, id_opt: u32, modes: *const [cfg_mod.MODE_COUNT]Mode) u16 {
        for (0..cfg_mod.MAX_GENOMES) |i| {
            if (!self.genomes[i].active) {
                self.genomes[i] = .{
                    .id = if (id_opt != 0) id_opt else self.genGenomeId(),
                    .ref_count = 0,
                    .active = true,
                    .modes = modes.*,
                };
                return @intCast(i);
            }
        }
        // Fallback: если пул полон, переиспользуем любой слот с ref_count == 0
        for (0..cfg_mod.MAX_GENOMES) |i| {
            if (self.genomes[i].ref_count == 0) {
                self.genomes[i] = .{
                    .id = if (id_opt != 0) id_opt else self.genGenomeId(),
                    .ref_count = 0,
                    .active = true,
                    .modes = modes.*,
                };
                return @intCast(i);
            }
        }
        return 0;
    }

    pub fn cloneGenomeSlot(self: *World, src_slot: u16, new_id: bool) u16 {
        const src = &self.genomes[src_slot];
        const gid = if (new_id) self.genGenomeId() else src.id;
        return self.allocGenome(gid, &src.modes);
    }

    pub inline fn retainGenome(self: *World, slot: u16) void {
        if (slot < cfg_mod.MAX_GENOMES) {
            self.genomes[slot].ref_count += 1;
        }
    }

    pub inline fn releaseGenome(self: *World, slot: u16) void {
        if (slot < cfg_mod.MAX_GENOMES) {
            if (self.genomes[slot].ref_count > 0) {
                self.genomes[slot].ref_count -= 1;
                if (self.genomes[slot].ref_count == 0) {
                    self.genomes[slot].active = false;
                }
            }
        }
    }

    pub inline fn getMode(self: *const World, c: *const Cell) *const Mode {
        const idx = if (c.mode_idx < cfg_mod.MODE_COUNT) c.mode_idx else 0;
        return &self.genomes[c.genome_slot].modes[idx];
    }

    pub fn spawnParticle(self: *World, x: f32, y: f32, color_rgb: u32, count: u32) void {
        var i: u32 = 0;
        while (i < count) : (i += 1) {
            if (self.particle_count >= cfg_mod.MAX_PARTICLES) {
                // Сдвигаем кольцом или перезаписываем случайную старую
                const slot = self.rng.index(cfg_mod.MAX_PARTICLES);
                const a = self.rng.float() * cfg_mod.TWO_PI;
                const s = 0.6 + self.rng.float() * 1.9;
                self.particles[slot] = .{
                    .x = x,
                    .y = y,
                    .vx = @cos(a) * s,
                    .vy = @sin(a) * s,
                    .life = 1.0,
                    .color_rgb = color_rgb,
                };
            } else {
                const a = self.rng.float() * cfg_mod.TWO_PI;
                const s = 0.6 + self.rng.float() * 1.9;
                self.particles[self.particle_count] = .{
                    .x = x,
                    .y = y,
                    .vx = @cos(a) * s,
                    .vy = @sin(a) * s,
                    .life = 1.0,
                    .color_rgb = color_rgb,
                };
                self.particle_count += 1;
            }
        }
    }

    pub fn spawnFoodRandom(self: *World, val: f32, force: bool) void {
        if (!force and self.food_count >= self.max_food) return;
        const a = self.rng.float() * cfg_mod.TWO_PI;
        const d = @sqrt(self.rng.float()) * @max(10.0, self.radius - 20.0);
        self.spawnFoodAt(@cos(a) * d, @sin(a) * d, val, force);
    }

    pub fn spawnFoodAt(self: *World, x: f32, y: f32, val: f32, force: bool) void {
        if (!force and self.food_count >= self.max_food) return;
        if (self.food_count >= cfg_mod.MAX_FOODS) {
            // Заменяем самую старую
            self.foods[0] = .{
                .x = x,
                .y = y,
                .vx = 0,
                .vy = 0,
                .val = val,
                .r = 2.5 + val * 2.1,
                .eaten = 0,
            };
            return;
        }
        self.foods[self.food_count] = .{
            .x = x,
            .y = y,
            .vx = 0,
            .vy = 0,
            .val = val,
            .r = 2.5 + val * 2.1,
            .eaten = 0,
        };
        self.food_count += 1;
    }

    pub fn spawnCell(
        self: *World,
        x: f32,
        y: f32,
        genome_slot: u16,
        mode_idx: u8,
        angle: f32,
        energy: f32,
        gen: u32,
    ) ?u32 {
        const cap = @min(self.max_cells, @as(u32, cfg_mod.MAX_CELLS));
        if (self.cell_count >= cap) return null;
        const safe_mode: u8 = if (mode_idx < cfg_mod.MODE_COUNT) mode_idx else 0;
        const m = &self.genomes[genome_slot].modes[safe_mode];
        const max_cap: f32 = if (m.getType() == .lipocyte) 5.5 else 3.0;
        const e = @min(max_cap, energy);
        const mass = cfg_mod.clampf(e, 0.55, 2.8);
        const r = 5.5 + @sqrt(mass) * 4.5;

        const idx = self.cell_count;
        const cid = self.next_cell_id;
        self.next_cell_id +%= 1;
        if (self.next_cell_id == 0) self.next_cell_id = 1;

        self.cells[idx] = .{
            .id = cid,
            .x = x,
            .y = y,
            .vx = 0,
            .vy = 0,
            .angle = cfg_mod.wrapAngle(angle),
            .energy = e,
            .mass = mass,
            .r = r,
            .genome_slot = genome_slot,
            .mode_idx = safe_mode,
            .generation = gen,
            .age = 0,
            .tail_phase = self.rng.float() * cfg_mod.TWO_PI,
            .armor = 1.0,
        };
        self.retainGenome(genome_slot);
        self.cell_count += 1;
        return idx;
    }

    pub fn areLinked(self: *const World, a_idx: u32, b_idx: u32) bool {
        const a = &self.cells[a_idx];
        var i: usize = 0;
        while (i < a.link_count) : (i += 1) {
            const li = a.link_ids[i];
            const l = &self.links[li];
            if (l.a == b_idx or l.b == b_idx) return true;
        }
        return false;
    }

    pub fn linkCells(
        self: *World,
        a_idx: u32,
        b_idx: u32,
        custom_rel_a: ?f32,
        custom_rel_b: ?f32,
    ) void {
        if (a_idx == b_idx) return;
        if (self.link_count >= cfg_mod.MAX_LINKS) return;
        const a = &self.cells[a_idx];
        const b = &self.cells[b_idx];
        if (a.link_count >= 8 or b.link_count >= 8) return;
        if (self.areLinked(a_idx, b_idx)) return;

        const dir_ab = cfg_mod.atan2f(b.y - a.y, b.x - a.x);
        const li = self.link_count;
        self.links[li] = .{
            .a = a_idx,
            .b = b_idx,
            .rel_a = custom_rel_a orelse cfg_mod.wrapAngle(dir_ab - a.angle),
            .rel_b = custom_rel_b orelse cfg_mod.wrapAngle(dir_ab + cfg_mod.PI - b.angle),
            .bend_offset = 0,
            .stretch_offset = 0,
        };
        a.link_ids[a.link_count] = li;
        a.link_count += 1;
        b.link_ids[b.link_count] = li;
        b.link_count += 1;
        self.link_count += 1;
    }

    fn detachLinkFromCell(c: *Cell, li: u32) void {
        var i: usize = 0;
        while (i < c.link_count) : (i += 1) {
            if (c.link_ids[i] == li) {
                c.link_count -= 1;
                c.link_ids[i] = c.link_ids[c.link_count];
                c.link_ids[c.link_count] = cfg_mod.NO_LINK;
                return;
            }
        }
    }

    fn replaceLinkInCell(c: *Cell, old_li: u32, new_li: u32) void {
        var i: usize = 0;
        while (i < c.link_count) : (i += 1) {
            if (c.link_ids[i] == old_li) {
                c.link_ids[i] = new_li;
                return;
            }
        }
    }

    pub fn removeLinkAt(self: *World, li: u32) void {
        if (li >= self.link_count) return;
        const l = self.links[li];
        detachLinkFromCell(&self.cells[l.a], li);
        detachLinkFromCell(&self.cells[l.b], li);

        const last_li = self.link_count - 1;
        if (li != last_li) {
            const moved = self.links[last_li];
            self.links[li] = moved;
            replaceLinkInCell(&self.cells[moved.a], last_li, li);
            replaceLinkInCell(&self.cells[moved.b], last_li, li);
        }
        self.link_count -= 1;
    }

    pub fn removeCellAt(self: *World, cell_idx: u32, drop_food: bool) void {
        if (cell_idx >= self.cell_count) return;
        while (self.cells[cell_idx].link_count > 0) {
            const li = self.cells[cell_idx].link_ids[0];
            self.removeLinkAt(li);
        }
        const dead = self.cells[cell_idx];
        self.releaseGenome(dead.genome_slot);

        if (drop_food and !self.is_preview and self.food_count < self.max_food and self.rng.float() < 0.7) {
            self.spawnFoodAt(dead.x, dead.y, 0.45, false);
        }

        const last_idx = self.cell_count - 1;
        if (cell_idx != last_idx) {
            self.cells[cell_idx] = self.cells[last_idx];
            const moved = &self.cells[cell_idx];
            var i: usize = 0;
            while (i < moved.link_count) : (i += 1) {
                const li = moved.link_ids[i];
                if (self.links[li].a == last_idx) self.links[li].a = cell_idx;
                if (self.links[li].b == last_idx) self.links[li].b = cell_idx;
            }
        }
        self.cell_count -= 1;
    }

    /// Синхронизирует плоские рендер-буферы перед отрисовкой кадра в JS.
    pub fn syncRenderBuffers(self: *World) void {
        var i: u32 = 0;
        while (i < self.cell_count) : (i += 1) {
            const c = &self.cells[i];
            const g = &self.genomes[c.genome_slot];
            const m = &g.modes[if (c.mode_idx < cfg_mod.MODE_COUNT) c.mode_idx else 0];
            self.render_cells[i] = .{
                .x = c.x,
                .y = c.y,
                .r = c.r,
                .angle = c.angle,
                .hue = m.hue,
                .energy = c.energy,
                .tail_phase = c.tail_phase,
                .stretch = c.stretch,
                .grip = c.grip,
                .armor = c.armor,
                .mitosis_prep = c.mitosis_prep,
                .split_anim = c.split_anim,
                .split_axis = c.split_axis,
                .sig0 = c.signals[0],
                .sig1 = c.signals[1],
                .sig2 = c.signals[2],
                .sig3 = c.signals[3],
                .id = c.id,
                .age = c.age,
                .generation = c.generation,
                .genome_id = g.id,
                .cell_type = m.cell_type,
                .mode_idx = c.mode_idx,
                .dormant = c.dormant,
                .sec_type = m.sec_type,
                .sig_out = m.sig_out,
                .link_count = c.link_count,
                ._pad0 = 0,
                ._pad1 = 0,
            };
        }

        var li: u32 = 0;
        while (li < self.link_count) : (li += 1) {
            const l = &self.links[li];
            const a = &self.cells[l.a];
            const b = &self.cells[l.b];
            var best: f32 = 0;
            for (0..4) |s| {
                const avg = (a.signals[s] + b.signals[s]) * 0.5;
                if (@abs(avg) > @abs(best)) best = avg;
            }
            self.render_links[li] = .{
                .ax = a.x,
                .ay = a.y,
                .ar = a.r,
                .bx = b.x,
                .by = b.y,
                .br = b.r,
                .best_sig = best,
            };
        }
    }
};
