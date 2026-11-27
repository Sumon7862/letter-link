/**
 * Build a signed Play Store AAB (requires JDK 21 + android/keystore.properties).
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const androidDir = path.join(root, 'android');
const propsPath = path.join(androidDir, 'keystore.properties');

function findJdk21Home() {
    if (process.env.JAVA_HOME && /jdk-?21/i.test(process.env.JAVA_HOME)) {
        return process.env.JAVA_HOME;
    }
    const bases = [
        'C:\\Program Files\\Microsoft',
        'C:\\Program Files\\Eclipse Adoptium',
        'C:\\Program Files\\Java'
    ];
    for (const base of bases) {
        if (!fs.existsSync(base)) continue;
        const hit = fs.readdirSync(base)
            .filter(name => /jdk-?21/i.test(name))
            .map(name => path.join(base, name))
            .find(dir => fs.existsSync(path.join(dir, 'bin', 'java.exe')));
        if (hit) return hit;
    }
    return process.env.JAVA_HOME || '';
}

if (!fs.existsSync(propsPath)) {
    console.error('Missing android/keystore.properties. Run: npm run play:keystore');
    process.exit(1);
}

const javaHome = findJdk21Home();
if (!javaHome) {
    console.error('JDK 21 required for Capacitor 7. Install Microsoft OpenJDK 21, then retry.');
    process.exit(1);
}

const env = { ...process.env, JAVA_HOME: javaHome };
env.Path = `${path.join(javaHome, 'bin')};${env.Path || env.PATH || ''}`;

console.log(`Using JAVA_HOME=${javaHome}`);
const gradle = path.join(androidDir, 'gradlew.bat');
const result = spawnSync(`"${gradle}" bundleRelease`, {
    cwd: androidDir,
    env,
    stdio: 'inherit',
    shell: true
});

if (result.status !== 0) process.exit(result.status || 1);

const aab = path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
const outDir = path.join(root, 'play-store', 'release');
fs.mkdirSync(outDir, { recursive: true });
const dest = path.join(outDir, 'LetterLink-1.0.2.aab');
// Drop prior Play upload copies so only the latest AAB remains.
for (const name of fs.readdirSync(outDir)) {
    if (/\.aab$/i.test(name)) {
        fs.unlinkSync(path.join(outDir, name));
    }
}
fs.copyFileSync(aab, dest);
console.log(`\nSigned AAB ready:\n  ${aab}\n  ${dest}`);
