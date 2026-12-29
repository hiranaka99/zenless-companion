//! Four independent builds, with no horizontal reductions or fused operations.
#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;

#[derive(Clone, Copy)]
#[repr(align(16))]
pub(crate) struct Quad(
    #[cfg(target_arch = "wasm32")] [v128; 2],
    #[cfg(not(target_arch = "wasm32"))] [f64; 4],
);

macro_rules! binary {
    ($name:ident,$wasm:ident,$native:expr) => {
        #[inline]
        pub fn $name(self, rhs: Self) -> Self {
            #[cfg(target_arch = "wasm32")]
            return Self([$wasm(self.0[0], rhs.0[0]), $wasm(self.0[1], rhs.0[1])]);
            #[cfg(not(target_arch = "wasm32"))]
            Self(std::array::from_fn(|i| ($native)(self.0[i], rhs.0[i])))
        }
    };
}

macro_rules! select {
    ($name:ident,$wasm:ident,$native:expr) => {
        #[inline]
        pub fn $name(self, rhs: Self, yes: Self, no: Self) -> Self {
            #[cfg(target_arch = "wasm32")]
            return Self(std::array::from_fn(|i| {
                v128_bitselect(yes.0[i], no.0[i], $wasm(self.0[i], rhs.0[i]))
            }));
            #[cfg(not(target_arch = "wasm32"))]
            Self(std::array::from_fn(|i| {
                if ($native)(self.0[i], rhs.0[i]) {
                    yes.0[i]
                } else {
                    no.0[i]
                }
            }))
        }
    };
}

impl Quad {
    #[inline]
    pub fn splat(value: f64) -> Self {
        #[cfg(target_arch = "wasm32")]
        return Self([f64x2_splat(value); 2]);
        #[cfg(not(target_arch = "wasm32"))]
        Self([value; 4])
    }

    #[inline]
    pub fn load(values: [f64; 4]) -> Self {
        #[cfg(target_arch = "wasm32")]
        // SAFETY: v128 accepts all bit patterns, with two consecutive
        // little-endian f64 lanes per register on wasm32.
        return Self(unsafe { std::mem::transmute::<[f64; 4], [v128; 2]>(values) });
        #[cfg(not(target_arch = "wasm32"))]
        Self(values)
    }

    #[inline]
    pub fn lanes(self) -> [f64; 4] {
        #[cfg(target_arch = "wasm32")]
        // SAFETY: inverse of load, including NaNs and signed zeros.
        return unsafe { std::mem::transmute::<[v128; 2], [f64; 4]>(self.0) };
        #[cfg(not(target_arch = "wasm32"))]
        self.0
    }

    binary!(add, f64x2_add, |a, b| a + b);
    binary!(mul, f64x2_mul, |a, b| a * b);
    binary!(div, f64x2_div, |a, b| a / b);
    binary!(min, f64x2_min, crate::graph::js_min);
    binary!(max, f64x2_max, crate::graph::js_max);
    select!(threshold, f64x2_ge, |a, b| a >= b);
    select!(matches, f64x2_eq, |a, b| a == b);
}
