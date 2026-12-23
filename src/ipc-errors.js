'use strict';
/* What an error may say in the interface. Messages written for people pass through unchanged. Anything raw (a database
   or file-system error, a programming error) is replaced with plain words, so paths and internals never reach a page.
   The original error still goes to the console in main.js. */

const GENERIC = 'The request could not be completed.';
const IN_USE = 'A file could not be opened or saved. Another program may be using it. Close it there and try again.';
const FULL = 'There is no space left on this disk. Free some space and try again.';

// "EBUSY: resource busy or locked, open 'C:\…'", "connect ECONNREFUSED 127.0.0.1:11434", "UNIQUE constraint failed: …"
const RAW = /SQLITE|constraint failed|database (?:is|disk)|^E[A-Z0-9]{2,}: |\bE(?:ACCES|BUSY|EXIST|INVAL|IO|ISDIR|MFILE|NFILE|NOENT|NOSPC|NOTDIR|NOTEMPTY|PERM|ROFS|XDEV|CONNREFUSED|CONNRESET|NOTFOUND|PIPE|TIMEDOUT|HOSTUNREACH|AI_AGAIN)\b/;
const BUGS = [TypeError, ReferenceError, RangeError, SyntaxError];

/* Returns { text, raw }. `raw` is true when the original message was hidden and should be logged. */
function describeError(error) {
  const message = error && typeof error.message === 'string' ? error.message.trim() : '';
  const code = error && typeof error.code === 'string' ? error.code : '';
  const raw = !message || RAW.test(message) || code.startsWith('ERR_') || BUGS.some(type => error instanceof type);
  if (!raw) return { text: message, raw: false };
  if (code === 'ENOSPC' || /ENOSPC/.test(message)) return { text: FULL, raw: true };
  if (/^(?:EBUSY|EPERM|EACCES)$/.test(code) || /\bE(?:BUSY|PERM|ACCES)\b/.test(message)) return { text: IN_USE, raw: true };
  return { text: GENERIC, raw: true };
}

module.exports = { describeError, GENERIC, IN_USE, FULL };
