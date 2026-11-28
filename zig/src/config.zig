//! Константы, типы клеток, структуры Mode, Genome, EnvConfig и базовые математические хелперы.

const std = @import("std");

pub const PI: f32 = 3.14159265358979323846;
pub const TWO_PI: f32 = PI * 2.0;
pub const DEG: f32 = PI / 180.0;

pub const MODE_COUNT: usize = 12;
pub const CELL_TYPE_COUNT: usize = 26;
pub const GRID_SIZE: f32 = 44.0;

pub const MAX_CELLS: usize = 10000;
pub const MAX_LINKS: usize = 40000;
pub const MAX_FOODS: usize = 5000;
pub const MAX_PARTICLES: usize = 256;
pub const MAX_RAD_ZONES: usize = 128;
pub const MAX_CHEMS: usize = 64;
pub const MAX_GENOMES: usize = 2048;
pub const MAX_GRID_COLS: usize = 96; // покрывает dishRadius до 2000 (4000/44 + 2 = 93)
pub const MAX_GRID_CELLS: usize = MAX_GRID_COLS * MAX_GRID_COLS;

pub const NO_LINK: u32 = 0xFFFFFFFF;
pub const NULL_CHAN: i8 = -1;

pub const CellType = enum(u8) {
    phagocyte = 0,
    photocyte = 1,
    flagellocyte = 2,
    devorocyte = 3,
    lipocyte = 4,
    keratinocyte = 5,
    stereocyte = 6,
    senseocyte = 7,
    myocyte = 8,
    neurocyte = 9,
    secrocyte = 10,
    virocyte = 11,
    glueocyte = 12,
    buoyocyte = 13,
    stemocyte = 14,
    nitrocyte = 15,
    gametocyte = 16,
    ciliocyte = 17,
    spinocyte = 18,
    sporocyte = 19,
    vasculocyte = 20,
    osteocyte = 21,
    macrophage = 22,
    hemostocyte = 23,
    electrocyte = 24,
    barocyte = 25,

    pub fn defaultHue(self: CellType) f32 {
        return switch (self) {
            .phagocyte => 155,
            .photocyte => 95,
            .flagellocyte => 195,
            .devorocyte => 350,
            .lipocyte => 45,
            .keratinocyte => 30,
            .stereocyte => 285,
            .senseocyte => 260,
            .myocyte => 10,
            .neurocyte => 225,
            .secrocyte => 120,
            .virocyte => 315,
            .glueocyte => 65,
            .buoyocyte => 175,
            .stemocyte => 205,
            .nitrocyte => 168,
            .gametocyte => 330,
            .ciliocyte => 185,
            .spinocyte => 358,
            .sporocyte => 42,
            .vasculocyte => 5,
            .osteocyte => 40,
            .macrophage => 200,
            .hemostocyte => 340,
            .electrocyte => 54,
            .barocyte => 245,
        };
    }
};

pub const SenseTarget = enum(u8) {
    food = 0,
    cell = 1,
    light = 2,
};

pub const SecType = enum(u8) {
    toxin = 0,
    smell = 1,
};

pub const NeuroMode = enum(u8) {
    osc = 0,
    amp = 1,
    thresh = 2,
    memory = 3,
};

pub const MutationMode = enum(u8) {
    smart = 0,
    random = 1,
    off = 2,
};

/// Плоская C-совместимая структура режима клетки (используется и в WASM ABI).
/// Размер и порядок полей синхронизированы с js/wasm_bridge.js.
pub const Mode = extern struct {
    cell_type: u8 = 0,
    child1: u8 = 0,
    child2: u8 = 0,
    adhesin: u8 = 0,
    keep_adhesin1: u8 = 1,
    keep_adhesin2: u8 = 1,
    max_connections: u8 = 4,
    never_split: u8 = 0,

    sig_in: u8 = 0,
    sig_out: u8 = 0,
    sense_target: u8 = 0,
    sec_type: u8 = 0,
    neuro_mode: u8 = 0,
    sig_in_contract: i8 = NULL_CHAN,
    sig_in_lift: i8 = NULL_CHAN,
    sig_in_turn: i8 = NULL_CHAN,

    sig_in2: i8 = NULL_CHAN,
    sig_in_freq: i8 = NULL_CHAN,
    _pad0: u8 = 0,
    _pad1: u8 = 0,

    hue: f32 = 155.0,
    split_mass: f32 = 2.0,
    split_angle: f32 = 0.0,
    c1_angle: f32 = 0.0,
    c2_angle: f32 = 0.0,
    nutrient_priority: f32 = 1.0,
    swim_force: f32 = 0.30,
    sig_mult: f32 = 0.0,
    buoyancy: f32 = 0.8,
    osc_freq: f32 = 1.0,
    sig_bias: f32 = 0.0,
    myo_contract: f32 = 0.0,
    myo_lift: f32 = 0.0,
    myo_turn: f32 = 0.0,
    sig_mult2: f32 = 0.0,
    freq_mult: f32 = 0.0,

    pub fn initDefault(t: CellType) Mode {
        return .{
            .cell_type = @intFromEnum(t),
            .hue = t.defaultHue(),
        };
    }

    pub inline fn getType(self: *const Mode) CellType {
        if (self.cell_type >= CELL_TYPE_COUNT) return .phagocyte;
        return @enumFromInt(self.cell_type);
    }

    pub inline fn effSigInContract(self: *const Mode) usize {
        return if (self.sig_in_contract >= 0 and self.sig_in_contract < 4)
            @intCast(self.sig_in_contract)
        else
            @min(@as(usize, 3), self.sig_in);
    }

    pub inline fn effSigInLift(self: *const Mode) usize {
        return if (self.sig_in_lift >= 0 and self.sig_in_lift < 4)
            @intCast(self.sig_in_lift)
        else
            @min(@as(usize, 3), self.sig_in);
    }

    pub inline fn effSigInTurn(self: *const Mode) usize {
        return if (self.sig_in_turn >= 0 and self.sig_in_turn < 4)
            @intCast(self.sig_in_turn)
        else
            @min(@as(usize, 3), self.sig_in);
    }

    pub inline fn effSigIn2(self: *const Mode) usize {
        return if (self.sig_in2 >= 0 and self.sig_in2 < 4)
            @intCast(self.sig_in2)
        else
            @min(@as(usize, 3), self.sig_in);
    }

    pub inline fn effSigInFreq(self: *const Mode) usize {
        return if (self.sig_in_freq >= 0 and self.sig_in_freq < 4)
            @intCast(self.sig_in_freq)
        else
            @min(@as(usize, 3), self.sig_in);
    }
};

pub const Genome = struct {
    id: u32 = 0,
    ref_count: u32 = 0,
    active: bool = false,
    modes: [MODE_COUNT]Mode = @splat(.{}),
};

pub const EnvConfig = extern struct {
    food_rate: f32 = 0.48,
    food_nutrition: f32 = 1.0,
    viscosity: f32 = 0.94,
    light_base: f32 = 1.0,
    day_night: u8 = 1,
    mutation_mode: u8 = 0, // 0=smart, 1=random, 2=off
    _pad0: u8 = 0,
    _pad1: u8 = 0,
    mutation_rate: f32 = 0.16,
    gravity: f32 = 0.0,
    dish_radius: f32 = 540.0,
    max_cells: u32 = 420,
    time: f32 = 0.0,
    light_style: u8 = 1,
    light_rotate: u8 = 0,
    _p2: u8 = 0,
    _p3: u8 = 0,
    light_angle: f32 = -90.0,
    light_rot_speed: f32 = 0.35,
    light_range: f32 = 0.85,
};

pub inline fn wrapAngle(a_in: f32) f32 {
    var a = a_in;
    while (a > PI) a -= TWO_PI;
    while (a < -PI) a += TWO_PI;
    return a;
}

pub inline fn getLightAt(cfg: *const EnvConfig, x: f32, y: f32, radius: f32) f32 {
    const base = getLight(cfg);
    if (cfg.light_style == 0 or radius <= 1.0) return base;
    const base_ang = cfg.light_angle * DEG;
    const ang = if (cfg.light_rotate != 0) base_ang + cfg.time * cfg.light_rot_speed else base_ang;
    const proj = (x * @cos(ang) + y * @sin(ang)) / radius;
    const rng = @max(0.25, cfg.light_range);
    if (cfg.light_style == 1) {
        const dist_edge = @max(0.0, 1.0 - proj);
        const att = @max(0.06, 1.0 - dist_edge / (rng * 1.45));
        return base * (att * att * 0.7 + att * 0.3);
    }
    return base * clampf((proj + 1.0) * 0.5 / rng, 0.05, 1.0);
}

pub inline fn getLight(cfg: *const EnvConfig) f32 {
    if (cfg.day_night != 0) {
        return @max(0.08, cfg.light_base * (0.55 + 0.45 * @sin(cfg.time)));
    }
    return cfg.light_base;
}

pub inline fn clampf(v: f32, lo: f32, hi: f32) f32 {
    return @max(lo, @min(hi, v));
}

pub inline fn roundTo(v: f32, step: f32) f32 {
    return @round(v / step) * step;
}

pub inline fn tanhf(x: f32) f32 {
    if (x > 10.0) return 1.0;
    if (x < -10.0) return -1.0;
    const e2x = @exp(2.0 * x);
    return (e2x - 1.0) / (e2x + 1.0);
}

pub inline fn hypotf(x: f32, y: f32) f32 {
    return @sqrt(x * x + y * y);
}

pub inline fn atan2f(y: f32, x: f32) f32 {
    return std.math.atan2(y, x);
}
