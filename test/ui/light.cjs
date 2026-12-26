'use strict';
// Throws away at once what nobody needs any more. By itself Node waits until a process has gathered gigabytes, and many of ours run side by side on one PC: a page of the sample holds 100 MB, and after 200 of them the process had 2 GB. Asking costs next to nothing as long as there is little to throw away.
const v8 = require('node:v8');
const ROOM = 150e6; let clean = null; let floor = 0;
const used = () => v8.getHeapStatistics().used_heap_size;
module.exports = function light() {
  if (used() < floor + ROOM) return;
  if (!clean) try { v8.setFlagsFromString('--expose-gc'); clean = require('node:vm').runInNewContext('gc'); } catch { clean = () => {}; }
  clean(); floor = used();
};
