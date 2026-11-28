//! Точка входа WebAssembly (wasm32-freestanding) и C-ABI экспорт для JS-моста.

const cfg_mod = @import("config.zig");
const world_mod = @import("world.zig");
const physics_mod = @import("physics.zig");
const gen_mod = @import("genetics.zig");

var g_world: world_mod.World = undefined;
var g_env: cfg_mod.EnvConfig = .{};
var g_initialized: bool = false;

export fn initWorld(seed_lo: u32, seed_hi: u32) void {
    const seed: u64 = (@as(u64, seed_hi) << 32) | @as(u64, seed_lo);
    g_world.init(if (seed == 0) 0x5EED_CE11_1AB0_E701 else seed);
    g_env = .{};
    g_initialized = true;
}

export fn clearWorld() void {
    if (!g_initialized) initWorld(1, 2);
    g_world.clear();
}

export fn setEnv(
    food_rate: f32,
    food_nutrition: f32,
    viscosity: f32,
    light_base: f32,
    day_night: u32,
    mutation_mode: u32,
    mutation_rate: f32,
    gravity: f32,
    dish_radius: f32,
    max_cells: u32,
    max_food: u32,
    time: f32,
) void {
    g_env.food_rate = food_rate;
    g_env.food_nutrition = food_nutrition;
    g_env.viscosity = viscosity;
    g_env.light_base = light_base;
    g_env.day_night = if (day_night != 0) 1 else 0;
    g_env.mutation_mode = @intCast(@min(@as(u32, 2), mutation_mode));
    g_env.mutation_rate = mutation_rate;
    g_env.gravity = gravity;
    g_env.dish_radius = dish_radius;
    g_env.max_cells = max_cells;
    g_env.time = time;

    g_world.radius = dish_radius;
    g_world.max_cells = max_cells;
    g_world.max_food = max_food;
}

export fn stepSim(steps: u32, turbo: u32) void {
    if (!g_initialized) initWorld(1, 2);
    const is_turbo = turbo != 0;
    var i: u32 = 0;
    while (i < steps) : (i += 1) {
        g_env.time += 0.004;
        physics_mod.stepWorld(&g_world, &g_env, is_turbo);
    }
}

export fn setLightEnv(style: u32, rotate: u32, angle: f32, rot_speed: f32, range: f32) void {
    g_env.light_style = @intCast(@min(@as(u32, 2), style));
    g_env.light_rotate = if (rotate != 0) 1 else 0;
    g_env.light_angle = angle;
    g_env.light_rot_speed = rot_speed;
    g_env.light_range = range;
}

export fn getEnvTime() f32 {
    return g_env.time;
}

export fn syncRender() void {
    g_world.syncRenderBuffers();
}

// === Буфер обмена геномом (12 x Mode) ===
export fn getStagingModesPtr() [*]cfg_mod.Mode {
    return &g_world.staging_modes;
}

export fn getModeStructSize() u32 {
    return @sizeOf(cfg_mod.Mode);
}

export fn getRenderCellStructSize() u32 {
    return @sizeOf(world_mod.RenderCell);
}

export fn getRenderLinkStructSize() u32 {
    return @sizeOf(world_mod.RenderLink);
}

export fn getFoodStructSize() u32 {
    return @sizeOf(world_mod.Food);
}

export fn getParticleStructSize() u32 {
    return @sizeOf(world_mod.Particle);
}

export fn getRadZoneStructSize() u32 {
    return @sizeOf(world_mod.RadZone);
}

export fn getChemStructSize() u32 {
    return @sizeOf(world_mod.Chem);
}

/// Создаёт клетку, используя геном из staging_modes. Возвращает cell.id или 0 при неудаче.
export fn spawnCellFromStaging(
    x: f32,
    y: f32,
    genome_id: u32,
    mode_idx: u32,
    angle: f32,
    energy: f32,
    gen: u32,
) u32 {
    if (!g_initialized) initWorld(1, 2);
    const slot = g_world.allocGenome(genome_id, &g_world.staging_modes);
    const idx_opt = g_world.spawnCell(x, y, slot, @intCast(mode_idx % cfg_mod.MODE_COUNT), angle, energy, gen);
    if (idx_opt) |idx| {
        return g_world.cells[idx].id;
    } else {
        g_world.genomes[slot].active = false;
        return 0;
    }
}

/// Копирует геном выбранной клетки (по индексу в массиве cells) в staging_modes для инспектора/редактора.
export fn loadCellGenomeToStaging(cell_idx: u32) u32 {
    if (cell_idx >= g_world.cell_count) return 0;
    const slot = g_world.cells[cell_idx].genome_slot;
    g_world.staging_modes = g_world.genomes[slot].modes;
    return g_world.genomes[slot].id;
}

export fn spawnFoodRandom(val: f32, force: u32) void {
    g_world.spawnFoodRandom(val, force != 0);
}

export fn spawnFoodAt(x: f32, y: f32, val: f32, force: u32) void {
    g_world.spawnFoodAt(x, y, val, force != 0);
}

export fn spawnParticle(x: f32, y: f32, color_rgb: u32, count: u32) void {
    g_world.spawnParticle(x, y, color_rgb, count);
}

export fn addRadZone(x: f32, y: f32, r: f32) void {
    if (g_world.rad_count >= 120) {
        // Сдвигаем старейшую
        for (0..119) |i| g_world.rad_zones[i] = g_world.rad_zones[i + 1];
        g_world.rad_count = 119;
    }
    g_world.rad_zones[g_world.rad_count] = .{ .x = x, .y = y, .r = r, .life = 1.0 };
    g_world.rad_count += 1;
}

export fn zapAt(x: f32, y: f32, radius: f32) u32 {
    var killed: u32 = 0;
    var i: u32 = g_world.cell_count;
    while (i > 0) {
        i -= 1;
        const c = &g_world.cells[i];
        const dx = c.x - x;
        const dy = c.y - y;
        const rr = c.r + radius;
        if (dx * dx + dy * dy < rr * rr) {
            g_world.spawnParticle(c.x, c.y, 0xf43f5e, 6);
            g_world.removeCellAt(i, true);
            killed += 1;
        }
    }
    return killed;
}

/// Ищет ближайшую клетку к точке (x, y). Возвращает индекс в cells или 0xFFFFFFFF если не найдено.
export fn findCellAt(x: f32, y: f32) u32 {
    var best_idx: u32 = cfg_mod.NO_LINK;
    var best_d2: f32 = 40.0 * 40.0;
    var i: u32 = 0;
    while (i < g_world.cell_count) : (i += 1) {
        const c = &g_world.cells[i];
        const dx = c.x - x;
        const dy = c.y - y;
        const d2 = dx * dx + dy * dy;
        const limit = @max(best_d2, (c.r + 14.0) * (c.r + 14.0));
        if (d2 < limit) {
            best_d2 = d2;
            best_idx = i;
        }
    }
    return best_idx;
}

export fn spawnPrimordialSoup() void {
    if (!g_initialized) initWorld(1, 2);
    gen_mod.spawnPrimordialSoup(&g_world);
}

// === Геттеры счётчиков и указателей на буферы ===
export fn getCellCount() u32 {
    return g_world.cell_count;
}
export fn getLinkCount() u32 {
    return g_world.link_count;
}
export fn getFoodCount() u32 {
    return g_world.food_count;
}
export fn getParticleCount() u32 {
    return g_world.particle_count;
}
export fn getRadCount() u32 {
    return g_world.rad_count;
}
export fn getChemCount() u32 {
    return g_world.chem_count;
}
export fn getTicks() u32 {
    return g_world.ticks;
}
export fn getMaxGeneration() u32 {
    var max_g: u32 = 1;
    var i: u32 = 0;
    while (i < g_world.cell_count) : (i += 1) {
        if (g_world.cells[i].generation > max_g) max_g = g_world.cells[i].generation;
    }
    return max_g;
}

export fn getRenderCellsPtr() [*]const world_mod.RenderCell {
    return &g_world.render_cells;
}
export fn getRenderLinksPtr() [*]const world_mod.RenderLink {
    return &g_world.render_links;
}
export fn getFoodsPtr() [*]const world_mod.Food {
    return &g_world.foods;
}
export fn getParticlesPtr() [*]const world_mod.Particle {
    return &g_world.particles;
}
export fn getRadZonesPtr() [*]const world_mod.RadZone {
    return &g_world.rad_zones;
}
export fn getChemsPtr() [*]const world_mod.Chem {
    return &g_world.chems;
}
