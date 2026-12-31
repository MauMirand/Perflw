//! SQLite with the manners of `node:sqlite`, which the app's rules were written for: statements are prepared once and used
//! many times, foreign keys are on, "double quotes" are names only, whole numbers must fit a JavaScript number.
use crate::fail::{Fail, Res};
use rusqlite::ffi;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::ffi::{CStr, CString};
use std::os::raw::c_int;
use std::ptr;

pub enum Cell { Null, Int(i64), Real(f64), Text(String), Blob(Vec<u8>) }

#[derive(Default)]
pub struct Databases {
    next: RefCell<u32>,
    open: RefCell<HashMap<u32, (*mut ffi::sqlite3, HashSet<u32>)>>,
    statements: RefCell<HashMap<u32, (*mut ffi::sqlite3_stmt, u32)>>,
}
unsafe fn text(p: *const std::os::raw::c_char) -> String {
    if p.is_null() { String::new() } else { CStr::from_ptr(p).to_string_lossy().into_owned() }
}
unsafe fn problem(db: *mut ffi::sqlite3) -> Fail { Fail::new("ERR_SQLITE_ERROR", text(ffi::sqlite3_errmsg(db))) }
fn closed() -> Fail { Fail::new("ERR_INVALID_STATE", "database is not open") }
fn finalized() -> Fail { Fail::new("ERR_INVALID_STATE", "statement has been finalized") }

impl Databases {
    fn id(&self) -> u32 { let mut n = self.next.borrow_mut(); *n += 1; *n }
    pub fn open(&self, path: &str, read_only: bool, foreign_keys: bool) -> Res<u32> {
        let name = CString::new(path).map_err(|_| Fail::new("ERR_INVALID_ARG_VALUE", "The path must not contain null bytes."))?;
        let flags = ffi::SQLITE_OPEN_URI | if read_only { ffi::SQLITE_OPEN_READONLY } else { ffi::SQLITE_OPEN_READWRITE | ffi::SQLITE_OPEN_CREATE };
        unsafe {
            let mut db = ptr::null_mut();
            let code = ffi::sqlite3_open_v2(name.as_ptr(), &mut db, flags, ptr::null());
            if code != ffi::SQLITE_OK {
                let fail = if db.is_null() { Fail::new("ERR_SQLITE_ERROR", "out of memory") } else { problem(db) };
                ffi::sqlite3_close(db);
                return Err(fail);
            }
            let mut now: c_int = 0;
            ffi::sqlite3_db_config(db, ffi::SQLITE_DBCONFIG_ENABLE_FKEY, foreign_keys as c_int, &mut now as *mut c_int);
            ffi::sqlite3_db_config(db, ffi::SQLITE_DBCONFIG_DQS_DML, 0 as c_int, &mut now as *mut c_int);
            ffi::sqlite3_db_config(db, ffi::SQLITE_DBCONFIG_DQS_DDL, 0 as c_int, &mut now as *mut c_int);
            let id = self.id();
            self.open.borrow_mut().insert(id, (db, HashSet::new()));
            Ok(id)
        }
    }
    fn db(&self, id: u32) -> Res<*mut ffi::sqlite3> { self.open.borrow().get(&id).map(|x| x.0).ok_or_else(closed) }
    pub fn close(&self, id: u32) -> Res<()> {
        let (db, statements) = self.open.borrow_mut().remove(&id).ok_or_else(closed)?;
        unsafe {
            for s in statements { if let Some((stmt, _)) = self.statements.borrow_mut().remove(&s) { ffi::sqlite3_finalize(stmt); } }
            ffi::sqlite3_close(db);
        }
        Ok(())
    }
    pub fn in_transaction(&self, id: u32) -> Res<bool> { let db = self.db(id)?; Ok(unsafe { ffi::sqlite3_get_autocommit(db) } == 0) }
    pub fn exec(&self, id: u32, sql: &str) -> Res<()> {
        let db = self.db(id)?;
        let sql = CString::new(sql).map_err(|_| Fail::new("ERR_INVALID_ARG_VALUE", "SQL must not contain null bytes."))?;
        unsafe {
            if ffi::sqlite3_exec(db, sql.as_ptr(), None, ptr::null_mut(), ptr::null_mut()) != ffi::SQLITE_OK { return Err(problem(db)); }
        }
        Ok(())
    }
    pub fn prepare(&self, id: u32, sql: &str) -> Res<u32> {
        let db = self.db(id)?;
        unsafe {
            let mut stmt = ptr::null_mut();
            if ffi::sqlite3_prepare_v2(db, sql.as_ptr().cast(), sql.len() as c_int, &mut stmt, ptr::null_mut()) != ffi::SQLITE_OK { return Err(problem(db)); }
            let sid = self.id();
            self.statements.borrow_mut().insert(sid, (stmt, id));
            if let Some(entry) = self.open.borrow_mut().get_mut(&id) { entry.1.insert(sid); }
            Ok(sid)
        }
    }
    /// The page of rules let go of a statement.
    pub fn finalize(&self, sid: u32) {
        if let Some((stmt, id)) = self.statements.borrow_mut().remove(&sid) {
            if let Some(entry) = self.open.borrow_mut().get_mut(&id) { entry.1.remove(&sid); }
            unsafe { ffi::sqlite3_finalize(stmt); }
        }
    }
    fn stmt(&self, sid: u32) -> Res<(*mut ffi::sqlite3_stmt, *mut ffi::sqlite3)> {
        let (stmt, id) = *self.statements.borrow().get(&sid).ok_or_else(finalized)?;
        Ok((stmt, self.db(id)?))
    }
    pub fn names(&self, sid: u32) -> Res<Vec<String>> {
        let (stmt, _) = self.stmt(sid)?;
        unsafe { Ok((0..ffi::sqlite3_column_count(stmt)).map(|i| text(ffi::sqlite3_column_name(stmt, i))).collect()) }
    }
    /// Where a named value goes: `:name`, `@name`, `$name`, or the bare name. 0: the statement does not know it.
    pub fn slot(&self, sid: u32, name: &str) -> Res<i32> {
        let (stmt, _) = self.stmt(sid)?;
        let mut tries = vec![name.to_owned()];
        if !name.starts_with([':', '@', '$']) { tries = [":", "$", "@"].iter().map(|p| format!("{p}{name}")).collect(); }
        for t in tries {
            if let Ok(c) = CString::new(t) {
                let at = unsafe { ffi::sqlite3_bind_parameter_index(stmt, c.as_ptr()) };
                if at > 0 { return Ok(at); }
            }
        }
        Ok(0)
    }
    /// The places without a name, in order: where values given by position go.
    pub fn open_slots(&self, sid: u32) -> Res<Vec<i32>> {
        let (stmt, _) = self.stmt(sid)?;
        unsafe {
            Ok((1..=ffi::sqlite3_bind_parameter_count(stmt)).filter(|i| {
                let name = ffi::sqlite3_bind_parameter_name(stmt, *i);
                name.is_null() || text(name).starts_with('?')
            }).collect())
        }
    }
    pub fn reset(&self, sid: u32) -> Res<()> {
        let (stmt, _) = self.stmt(sid)?;
        unsafe { ffi::sqlite3_reset(stmt); ffi::sqlite3_clear_bindings(stmt); }
        Ok(())
    }
    pub fn bind(&self, sid: u32, at: i32, value: &Cell) -> Res<()> {
        let (stmt, db) = self.stmt(sid)?;
        let code = unsafe {
            match value {
                Cell::Null => ffi::sqlite3_bind_null(stmt, at),
                Cell::Int(n) => ffi::sqlite3_bind_int64(stmt, at, *n),
                Cell::Real(n) => ffi::sqlite3_bind_double(stmt, at, *n),
                Cell::Text(s) => ffi::sqlite3_bind_text(stmt, at, s.as_ptr().cast(), s.len() as c_int, ffi::SQLITE_TRANSIENT()),
                Cell::Blob(b) => ffi::sqlite3_bind_blob(stmt, at, if b.is_empty() { [0u8].as_ptr().cast() } else { b.as_ptr().cast() }, b.len() as c_int, ffi::SQLITE_TRANSIENT()),
            }
        };
        if code != ffi::SQLITE_OK { return Err(unsafe { problem(db) }); }
        Ok(())
    }
    pub fn step(&self, sid: u32) -> Res<Option<Vec<Cell>>> {
        let (stmt, db) = self.stmt(sid)?;
        unsafe {
            match ffi::sqlite3_step(stmt) {
                ffi::SQLITE_ROW => {
                    let mut row = Vec::new();
                    for i in 0..ffi::sqlite3_column_count(stmt) {
                        row.push(match ffi::sqlite3_column_type(stmt, i) {
                            ffi::SQLITE_INTEGER => Cell::Int(ffi::sqlite3_column_int64(stmt, i)),
                            ffi::SQLITE_FLOAT => Cell::Real(ffi::sqlite3_column_double(stmt, i)),
                            ffi::SQLITE_TEXT => {
                                let p = ffi::sqlite3_column_text(stmt, i);
                                let n = ffi::sqlite3_column_bytes(stmt, i) as usize;
                                Cell::Text(if n == 0 { String::new() } else { String::from_utf8_lossy(std::slice::from_raw_parts(p.cast(), n)).into_owned() })
                            }
                            ffi::SQLITE_BLOB => {
                                let p = ffi::sqlite3_column_blob(stmt, i);
                                let n = ffi::sqlite3_column_bytes(stmt, i) as usize;
                                Cell::Blob(if n == 0 { Vec::new() } else { std::slice::from_raw_parts(p.cast::<u8>(), n).to_vec() })
                            }
                            _ => Cell::Null,
                        });
                    }
                    Ok(Some(row))
                }
                ffi::SQLITE_DONE => Ok(None),
                _ => { let fail = problem(db); ffi::sqlite3_reset(stmt); Err(fail) }
            }
        }
    }
    pub fn changes(&self, sid: u32) -> Res<(i64, i64)> {
        let (_, db) = self.stmt(sid)?;
        unsafe { Ok((ffi::sqlite3_changes64(db), ffi::sqlite3_last_insert_rowid(db))) }
    }
    pub fn close_all(&self) {
        let ids: Vec<u32> = self.open.borrow().keys().copied().collect();
        for id in ids { let _ = self.close(id); }
    }
}
impl Drop for Databases { fn drop(&mut self) { self.close_all(); } }
