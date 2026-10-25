// Raw emscripten_fetch FFI transport -- copied from the validated p2-fetch/src/lib.rs PoC,
// generalized into a reusable fetch() helper for the Server trait impl below.
use std::ffi::{CStr, CString};
use std::os::raw::{c_char, c_void};
use std::ptr;
use std::slice;

const EMSCRIPTEN_FETCH_LOAD_TO_MEMORY: u32 = 1;

#[repr(C)]
#[allow(non_snake_case)]
struct EmscriptenFetchAttr {
    requestMethod: [c_char; 32],
    userData: *mut c_void,
    onsuccess: *mut c_void,
    onerror: *mut c_void,
    onprogress: *mut c_void,
    onreadystatechange: *mut c_void,
    attributes: u32,
    timeoutMSecs: u32,
    withCredentials: u8,
    _padding1: [u8; 3],
    destinationPath: *const c_char,
    userName: *const c_char,
    password: *const c_char,
    requestHeaders: *const *const c_char,
    overriddenMimeType: *const c_char,
    requestData: *const c_char,
    requestDataSize: usize,
}

#[repr(C)]
#[allow(non_snake_case)]
struct EmscriptenFetch {
    id: u32,
    userData: *mut c_void,
    url: *const c_char,
    data: *const c_char,
    numBytes: u64,
    dataOffset: u64,
    totalBytes: u64,
    readyState: u16,
    status: u16,
    statusText: [c_char; 64],
}

extern "C" {
    fn emscripten_fetch_attr_init(attr: *mut EmscriptenFetchAttr);
    fn emscripten_fetch(attr: *const EmscriptenFetchAttr, url: *const c_char) -> *mut EmscriptenFetch;
    fn emscripten_fetch_close(fetch: *mut EmscriptenFetch) -> i32;
    fn emscripten_fetch_get_response_headers_length(fetch: *const EmscriptenFetch) -> usize;
    fn emscripten_fetch_get_response_headers(
        fetch: *const EmscriptenFetch,
        dst: *mut c_char,
        dst_size_bytes: usize,
    ) -> usize;
    fn emscripten_sleep(ms: u32);
}

extern "C" fn fetch_onsuccess(fetch: *mut EmscriptenFetch) {
    unsafe {
        let state_ptr = (*fetch).userData as *mut FetchState;
        (*state_ptr).done = true;
    }
}

extern "C" fn fetch_onerror(fetch: *mut EmscriptenFetch) {
    unsafe {
        let state_ptr = (*fetch).userData as *mut FetchState;
        (*state_ptr).done = true;
    }
}

struct FetchState {
    done: bool,
}

pub struct Response {
    pub status: u16,
    pub body: Vec<u8>,
    pub headers: Vec<(String, String)>,
}

impl Response {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }
}

pub fn fetch(
    method: &str,
    url: &str,
    headers: &[(&str, &str)],
    body: Option<&[u8]>,
) -> Result<Response, String> {
    unsafe {
        let mut attr: EmscriptenFetchAttr = std::mem::zeroed();
        emscripten_fetch_attr_init(&mut attr);

        let c_method = CString::new(method).unwrap();
        let method_bytes = c_method.as_bytes_with_nul();
        if method_bytes.len() > 32 {
            return Err("Method too long".to_string());
        }
        ptr::copy_nonoverlapping(
            method_bytes.as_ptr() as *const c_char,
            attr.requestMethod.as_mut_ptr(),
            method_bytes.len(),
        );

        attr.attributes = EMSCRIPTEN_FETCH_LOAD_TO_MEMORY;

        let mut state = FetchState { done: false };
        attr.userData = &mut state as *mut FetchState as *mut c_void;
        attr.onsuccess = fetch_onsuccess as *mut c_void;
        attr.onerror = fetch_onerror as *mut c_void;

        let mut c_headers: Vec<CString> = Vec::new();
        for (k, v) in headers {
            c_headers.push(CString::new(*k).unwrap());
            c_headers.push(CString::new(*v).unwrap());
        }
        let mut header_ptrs: Vec<*const c_char> = c_headers.iter().map(|s| s.as_ptr()).collect();
        header_ptrs.push(ptr::null());
        attr.requestHeaders = header_ptrs.as_ptr();

        if let Some(data) = body {
            attr.requestData = data.as_ptr() as *const c_char;
            attr.requestDataSize = data.len();
        }

        let c_url = CString::new(url).unwrap();
        let fetch_ptr = emscripten_fetch(&attr, c_url.as_ptr());

        if fetch_ptr.is_null() {
            return Err(format!("Fetch failed to initialize for URL: {}", url));
        }

        while !state.done {
            emscripten_sleep(10);
        }

        let fetch = &*fetch_ptr;

        let headers_len = emscripten_fetch_get_response_headers_length(fetch);
        let mut headers_buf = vec![0u8; headers_len + 1];
        emscripten_fetch_get_response_headers(fetch, headers_buf.as_mut_ptr() as *mut c_char, headers_len + 1);
        let headers_str = CStr::from_ptr(headers_buf.as_ptr() as *const c_char).to_string_lossy();
        let mut response_headers = Vec::new();
        for line in headers_str.lines() {
            if let Some((key, value)) = line.split_once(':') {
                response_headers.push((key.trim().to_string(), value.trim().to_string()));
            }
        }

        let response_body = if fetch.data.is_null() || fetch.numBytes == 0 {
            Vec::new()
        } else {
            slice::from_raw_parts(fetch.data as *const u8, fetch.numBytes as usize).to_vec()
        };

        let response = Response {
            status: fetch.status,
            body: response_body,
            headers: response_headers,
        };

        let _ = emscripten_fetch_close(fetch_ptr);

        // Note: status == 0 happens on network error OR CORS failure -- can't distinguish here,
        // same ambiguity a browser's fetch()/XHR has in JS too.
        if response.status == 0 {
            Err(format!("Network error (status 0) for {} {}", method, url))
        } else {
            Ok(response)
        }
    }
}
