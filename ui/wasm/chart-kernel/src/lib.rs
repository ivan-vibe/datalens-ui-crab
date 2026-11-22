//! Small, dependency-free WASM kernels for the DataLens UI chart hot path.
//!
//! The NDJSON scanner works on raw UTF-8 bytes and returns the byte span of the
//! envelope fields and of the `body` value. That lets the caller skip decoding
//! the envelope and hand only the body slice to the native `JSON.parse`.

/// Result layout of `scan_ndjson`: 6 u32 per event.
/// line_start, line_len, index, status, body_start, body_len
pub const NDJSON_STRIDE: usize = 6;

#[inline]
fn is_ws(b: u8) -> bool {
    b == b' ' || b == b'\t' || b == b'\r'
}

#[inline]
fn skip_ws(bytes: &[u8], mut pos: usize) -> usize {
    while pos < bytes.len() && is_ws(bytes[pos]) {
        pos += 1;
    }
    pos
}

fn parse_u32(bytes: &[u8], mut pos: usize) -> Option<u32> {
    pos = skip_ws(bytes, pos);
    if pos < bytes.len() && bytes[pos] == b':' {
        pos = skip_ws(bytes, pos + 1);
    }
    let start = pos;
    let mut value: u32 = 0;
    while pos < bytes.len() && bytes[pos].is_ascii_digit() {
        value = value.saturating_mul(10).saturating_add((bytes[pos] - b'0') as u32);
        pos += 1;
    }
    if pos == start { None } else { Some(value) }
}

/// Find a top-level object key and return the position of its value.
fn find_top_level_value(bytes: &[u8], key: &[u8]) -> Option<usize> {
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
                if depth == 1 && matches_key(bytes, i + 1, key) {
                    let mut p = i + 1 + key.len() + 1;
                    p = skip_ws(bytes, p);
                    if p < bytes.len() && bytes[p] == b':' {
                        return Some(skip_ws(bytes, p + 1));
                    }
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

#[inline]
fn matches_key(bytes: &[u8], start: usize, key: &[u8]) -> bool {
    if start + key.len() >= bytes.len() {
        return false;
    }
    for (offset, expected) in key.iter().enumerate() {
        if bytes[start + offset] != *expected {
            return false;
        }
    }
    bytes[start + key.len()] == b'"'
}

/// Given the start of a JSON value, return its exclusive end. Handles nested
/// objects/arrays and strings; works for scalars as well.
fn value_end(bytes: &[u8], start: usize) -> Option<usize> {
    if start >= bytes.len() {
        return None;
    }
    let first = bytes[start];
    if first == b'{' || first == b'[' {
        let mut depth: i32 = 0;
        let mut in_string = false;
        let mut escaped = false;
        let mut i = start;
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
                b'"' => in_string = true,
                b'{' | b'[' => depth += 1,
                b'}' | b']' => {
                    depth -= 1;
                    if depth == 0 {
                        return Some(i + 1);
                    }
                }
                _ => {}
            }
            i += 1;
        }
        return None;
    }
    if first == b'"' {
        let mut i = start + 1;
        let mut escaped = false;
        while i < bytes.len() {
            let b = bytes[i];
            if escaped {
                escaped = false;
            } else if b == b'\\' {
                escaped = true;
            } else if b == b'"' {
                return Some(i + 1);
            }
            i += 1;
        }
        return None;
    }
    // number / true / false / null: up to the next ',' or '}' at this level.
    let mut i = start;
    while i < bytes.len() {
        match bytes[i] {
            b',' | b'}' | b']' => return Some(i),
            _ => i += 1,
        }
    }
    None
}

/// Scan a UTF-8 NDJSON batch. For every non-empty line writes 6 u32:
/// `line_start, line_len, index, status, body_start, body_len`.
/// `body_len == 0` means the event has no `body` field (error line).
///
/// The server emits a flat envelope with `body` as the last key, so the body
/// span is `"body":` value start .. line end minus the envelope's closing `}`.
/// That keeps the scan to one pass over the envelope prefix instead of
/// re-walking the (potentially megabyte) body.
///
/// Returns the number of events written, or `usize::MAX` on out-of-bounds.
///
/// # Safety
/// `ptr..ptr+len` and `out..out+out_capacity*NDJSON_STRIDE` must be valid.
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
            let start = skip_ws(bytes, line_start);
            let mut end = i;
            while end > start && is_ws(bytes[end - 1]) {
                end -= 1;
            }
            if end > start {
                if written >= out_capacity {
                    return usize::MAX;
                }
                let line = &bytes[start..end];

                let mut index = u32::MAX;
                let mut status = 0u32;
                let mut body_start = 0u32;
                let mut body_len = 0u32;

                // Walk only the envelope: keys are at depth 1 and `body` is last.
                let mut pos = 0usize;
                while pos + 6 < line.len() {
                    if line[pos] != b'"' {
                        pos += 1;
                        continue;
                    }
                    let key_start = pos + 1;
                    let mut key_end = key_start;
                    while key_end < line.len() && line[key_end] != b'"' {
                        key_end += 1;
                    }
                    if key_end >= line.len() {
                        break;
                    }
                    let key = &line[key_start..key_end];
                    let mut colon = skip_ws(line, key_end + 1);
                    if colon < line.len() && line[colon] == b':' {
                        colon = skip_ws(line, colon + 1);
                    }
                    if key == b"body" {
                        if let Some(body_end) = value_end(line, colon) {
                            body_start = (start + colon) as u32;
                            body_len = (body_end - colon) as u32;
                        }
                        break;
                    } else if key == b"index" {
                        if let Some(value) = parse_u32(line, colon) {
                            index = value;
                        }
                    } else if key == b"status" {
                        if let Some(value) = parse_u32(line, colon) {
                            status = value;
                        }
                    }
                    // Skip the value to stay at depth 1: strings and scalars.
                    if colon < line.len() && line[colon] == b'"' {
                        pos = colon + 1;
                        while pos < line.len() {
                            if line[pos] == b'\\' {
                                pos += 2;
                                continue;
                            }
                            if line[pos] == b'"' {
                                break;
                            }
                            pos += 1;
                        }
                        pos += 1;
                    } else {
                        while pos < line.len() && line[pos] != b',' {
                            pos += 1;
                        }
                        pos += 1;
                    }
                }

                let base = written * NDJSON_STRIDE;
                slots[base] = start as u32;
                slots[base + 1] = (end - start) as u32;
                slots[base + 2] = index;
                slots[base + 3] = status;
                slots[base + 4] = body_start;
                slots[base + 5] = body_len;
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
