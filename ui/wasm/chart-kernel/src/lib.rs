//! Small, dependency-free WASM kernels for the DataLens UI chart hot path.
//!
//! The module is intentionally narrow: it only does work where JS pays for
//! per-element boxing (byte scanning, numeric arrays). JSON -> JS objects is
//! still left to the browser's native `JSON.parse`, which is faster than any
//! WASM parser once the resulting JS objects are needed.

/// Result layout of `scan_ndjson`: 4 u32 per event.
pub const NDJSON_STRIDE: usize = 4; // line_start, line_len, index, status

#[inline]
fn is_ws(b: u8) -> bool {
    b == b' ' || b == b'\t' || b == b'\r'
}

/// Parse an unsigned integer after `"key"` at the current object level.
/// Returns (value, position after number) or None.
fn parse_u32(bytes: &[u8], mut pos: usize) -> Option<(u32, usize)> {
    while pos < bytes.len() && is_ws(bytes[pos]) {
        pos += 1;
    }
    if pos < bytes.len() && bytes[pos] == b':' {
        pos += 1;
    }
    while pos < bytes.len() && is_ws(bytes[pos]) {
        pos += 1;
    }
    let start = pos;
    let mut value: u32 = 0;
    while pos < bytes.len() && bytes[pos].is_ascii_digit() {
        value = value.saturating_mul(10).saturating_add((bytes[pos] - b'0') as u32);
        pos += 1;
    }
    if pos == start {
        None
    } else {
        Some((value, pos))
    }
}

/// Find `"key"` at object depth 1 (the NDJSON envelope is flat) and return the
/// value position after the colon. Strings are skipped, so keys inside `body`
/// cannot shadow the envelope fields.
fn find_top_level_key(bytes: &[u8], key: &[u8]) -> Option<usize> {
    let mut depth: i32 = 0;
    let mut in_string = false;
    let mut escaped = false;
    let mut i = 0usize;

    while i < bytes.len() {
        let b = bytes[i];
        if in_string {
            if escaped {
                escaped = false;
            } else if b == b'\\' {
                escaped = true;
            } else if b == b'"' {
                in_string = false;
            }
            i += 1;
            continue;
        }
        match b {
            b'"' => {
                if depth == 1 {
                    // Compare the string literal without allocating.
                    let mut j = i + 1;
                    let mut k = 0usize;
                    while j < bytes.len() && bytes[j] != b'"' {
                        if k < key.len() {
                            if bytes[j] != key[k] {
                                break;
                            }
                            k += 1;
                        }
                        j += 1;
                    }
                    if k == key.len() && j < bytes.len() && bytes[j] == b'"' {
                        // Skip whitespace and ':'.
                        let mut p = j + 1;
                        while p < bytes.len() && is_ws(bytes[p]) {
                            p += 1;
                        }
                        if p < bytes.len() && bytes[p] == b':' {
                            return Some(p + 1);
                        }
                    }
                    // Skip the whole string correctly (handles escapes).
                    i += 1;
                    while i < bytes.len() {
                        if bytes[i] == b'\\' {
                            i += 2;
                            continue;
                        }
                        if bytes[i] == b'"' {
                            break;
                        }
                        i += 1;
                    }
                    i += 1;
                    continue;
                }
                in_string = true;
            }
            b'{' | b'[' => depth += 1,
            b'}' | b']' => depth -= 1,
            _ => {}
        }
        i += 1;
    }
    None
}

/// Scan a UTF-8 NDJSON batch. For every non-empty line writes:
/// `line_start, line_len, index, status` into `out`.
///
/// Returns the number of events written, or `usize::MAX` on out-of-bounds.
///
/// # Safety
/// `ptr..ptr+len` and `out..out+out_capacity*4` must be valid for the duration
/// of the call; the caller owns both buffers.
#[no_mangle]
pub unsafe extern "C" fn scan_ndjson(
    ptr: *const u8,
    len: usize,
    out: *mut u32,
    out_capacity: usize,
) -> usize {
    if ptr.is_null() || out.is_null() {
        return usize::MAX;
    }
    let bytes = core::slice::from_raw_parts(ptr, len);
    let slots = core::slice::from_raw_parts_mut(out, out_capacity * NDJSON_STRIDE);

    let mut written = 0usize;
    let mut line_start = 0usize;
    let mut i = 0usize;

    while i <= bytes.len() {
        if i == bytes.len() || bytes[i] == b'\n' {
            let mut start = line_start;
            let mut end = i;
            while start < end && is_ws(bytes[start]) {
                start += 1;
            }
            while end > start && is_ws(bytes[end - 1]) {
                end -= 1;
            }
            if end > start {
                if written >= out_capacity {
                    return usize::MAX;
                }
                let line = &bytes[start..end];
                let index = find_top_level_key(line, b"index")
                    .and_then(|p| parse_u32(line, p).map(|(v, _)| v))
                    .unwrap_or(u32::MAX);
                let status = find_top_level_key(line, b"status")
                    .and_then(|p| parse_u32(line, p).map(|(v, _)| v))
                    .unwrap_or(0);
                let base = written * NDJSON_STRIDE;
                slots[base] = start as u32;
                slots[base + 1] = (end - start) as u32;
                slots[base + 2] = index;
                slots[base + 3] = status;
                written += 1;
            }
            line_start = i + 1;
        }
        i += 1;
    }
    written
}

/// Min/max/sum over an f64 slice. `out` receives `[min, max, sum]`.
///
/// # Safety
/// `ptr..ptr+len*8` and `out..out+24` must be valid.
#[no_mangle]
pub unsafe extern "C" fn series_stats(ptr: *const f64, len: usize, out: *mut f64) -> usize {
    if ptr.is_null() || out.is_null() || len == 0 {
        return 0;
    }
    let values = core::slice::from_raw_parts(ptr, len);
    let mut min = f64::INFINITY;
    let mut max = f64::NEG_INFINITY;
    let mut sum = 0.0f64;
    for &value in values {
        if value.is_nan() {
            continue;
        }
        if value < min {
            min = value;
        }
        if value > max {
            max = value;
        }
        sum += value;
    }
    *out = min;
    *out.add(1) = max;
    *out.add(2) = sum;
    1
}
