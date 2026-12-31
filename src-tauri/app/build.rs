fn main() {
    println!("cargo:rerun-if-changed=../page");
    println!("cargo:rerun-if-changed=../rules.bin");
    tauri_build::build()
}
