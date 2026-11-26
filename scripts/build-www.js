/**
 * Copy the static web game into www/ for Capacitor.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');

function rm(dir) {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

function copy(src, dest) {
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
        fs.mkdirSync(dest, { recursive: true });
        for (const name of fs.readdirSync(src)) {
            copy(path.join(src, name), path.join(dest, name));
        }
        return;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
}

rm(out);
fs.mkdirSync(out, { recursive: true });

const files = [
    'index.html',
    'privacy-policy.html',
    'manifest.webmanifest',
    'capacitor.config.json'
];
const dirs = ['css', 'js', 'assets'];

for (const file of files) {
    const src = path.join(root, file);
    if (fs.existsSync(src)) copy(src, path.join(out, path.basename(file)));
}
for (const dir of dirs) {
    copy(path.join(root, dir), path.join(out, dir));
}

console.log('www/ ready for Capacitor');
