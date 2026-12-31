//! Small secrets (who is signed in, keys of local AI apps), encrypted by Windows for this person on this computer (DPAPI).
use crate::fail::{Fail, Res};

#[cfg(windows)]
fn protect(data: &[u8], open: bool) -> Res<Vec<u8>> {
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB};
    unsafe {
        let input = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
        let mut output = CRYPT_INTEGER_BLOB { cbData: 0, pbData: std::ptr::null_mut() };
        let done = if open {
            CryptUnprotectData(&input, std::ptr::null_mut(), std::ptr::null(), std::ptr::null(), std::ptr::null(), CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        } else {
            CryptProtectData(&input, std::ptr::null(), std::ptr::null(), std::ptr::null(), std::ptr::null(), CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        };
        if done == 0 { return Err(Fail::new("ERR_CRYPTO", "Windows could not open the stored secret.")); }
        let out = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(out)
    }
}
const MARK: &[u8] = b"pfw1";

#[cfg(windows)]
pub fn available(_plain: bool) -> bool { true }
#[cfg(not(windows))]
pub fn available(plain: bool) -> bool { plain } // Perflw ships for Windows; elsewhere only a check may store without encryption

pub fn encrypt(text: &str, plain: bool) -> Res<Vec<u8>> {
    let mut out = MARK.to_vec();
    #[cfg(windows)]
    { let _ = plain; out.extend(protect(text.as_bytes(), false)?); }
    #[cfg(not(windows))]
    { if !plain { return Err(Fail::new("ERR_CRYPTO", "Secure storage is unavailable.")); } out.extend(text.bytes().map(|b| b ^ 0x5a)); }
    Ok(out)
}
pub fn decrypt(data: &[u8], plain: bool) -> Res<String> {
    let Some(inner) = data.strip_prefix(MARK) else { return Err(Fail::new("ERR_CRYPTO", "This secret was stored by another version of Perflw.")) };
    #[cfg(windows)]
    let bytes = { let _ = plain; protect(inner, true)? };
    #[cfg(not(windows))]
    let bytes: Vec<u8> = { if !plain { return Err(Fail::new("ERR_CRYPTO", "Secure storage is unavailable.")); } inner.iter().map(|b| b ^ 0x5a).collect() };
    String::from_utf8(bytes).map_err(|_| Fail::new("ERR_CRYPTO", "The stored secret is damaged."))
}
