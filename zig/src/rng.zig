//! Быстрый детерминированный PRNG (Xoshiro256++), не зависящий от версии std.Random.

pub const Rng = struct {
    s: [4]u64,

    pub fn init(seed: u64) Rng {
        var z = seed +% 0x9e3779b97f4a7c15;
        var out: Rng = undefined;
        inline for (0..4) |i| {
            z = (z ^ (z >> 30)) *% 0xbf58476d1ce4e5b9;
            z = (z ^ (z >> 27)) *% 0x94d049bb133111eb;
            out.s[i] = z ^ (z >> 31);
            z +%= 0x9e3779b97f4a7c15;
        }
        return out;
    }

    inline fn rotl(x: u64, comptime k: u6) u64 {
        return (x << k) | (x >> (@as(u6, @intCast(64 - @as(u7, k)))));
    }

    pub inline fn nextU64(self: *Rng) u64 {
        const result = rotl(self.s[0] +% self.s[3], 23) +% self.s[0];
        const t = self.s[1] << 17;
        self.s[2] ^= self.s[0];
        self.s[3] ^= self.s[1];
        self.s[1] ^= self.s[2];
        self.s[0] ^= self.s[3];
        self.s[2] ^= t;
        self.s[3] = rotl(self.s[3], 45);
        return result;
    }

    /// Равномерное число в диапазоне [0.0, 1.0)
    pub inline fn float(self: *Rng) f32 {
        return @as(f32, @floatFromInt(self.nextU64() >> 40)) * (1.0 / 16777216.0);
    }

    /// Равномерное число в диапазоне [a, b)
    pub inline fn range(self: *Rng, a: f32, b: f32) f32 {
        return a + self.float() * (b - a);
    }

    /// Целое число в диапазоне [a, b] включительно
    pub inline fn intRange(self: *Rng, a: i32, b: i32) i32 {
        if (b <= a) return a;
        const span: u64 = @intCast(b - a + 1);
        return a + @as(i32, @intCast(self.nextU64() % span));
    }

    /// Индекс в диапазоне [0, n)
    pub inline fn index(self: *Rng, n: usize) usize {
        if (n <= 1) return 0;
        return @intCast(self.nextU64() % @as(u64, @intCast(n)));
    }

    /// Случайный знак -1.0 или +1.0
    pub inline fn sign(self: *Rng) f32 {
        return if ((self.nextU64() & 1) == 0) 1.0 else -1.0;
    }
};
