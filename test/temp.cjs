'use strict';
// A folder for one test. All of them are gone again when the test file is through. A run that is stopped in the middle can't tidy up, so the next one does it.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ALL = path.join(os.tmpdir(), 'haulers-handbook-tests');
const own = path.join(ALL, String(process.pid));
const remove = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* still in use */ } };
const runs = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } }; // only asks, sends nothing

fs.mkdirSync(own, { recursive: true });
for (const pid of fs.readdirSync(ALL)) if (!runs(Number(pid))) remove(path.join(ALL, pid));
process.on('exit', () => { remove(own); try { fs.rmdirSync(ALL); } catch { /* others are still at it */ } });
module.exports = () => fs.mkdtempSync(path.join(own, 'test-'));
