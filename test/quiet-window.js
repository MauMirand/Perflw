'use strict';
/* Loaded before the app by the checks that use a real mouse and real keys (electron -r ./test/quiet-window.js .). The window opens
   behind the others, never takes the focus, and does not get the mouse or keys of the person at the computer: a single arrow key
   from them would move the schedule that a check has just dropped. The input of the checks goes to the page itself and still arrives;
   they turn on Emulation.setFocusEmulationEnabled, so the page behaves as the window in front. */
const { app } = require('electron');
app.on('browser-window-created', (_event, window) => {
  window.setIgnoreMouseEvents(true); window.setFocusable(false);
  window.show = () => window.showInactive(); window.focus = () => {};
});
