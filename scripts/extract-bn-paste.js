const fs = require('fs');
const p = 'C:/Users/user/.cursor/projects/c-Letter-Link/agent-transcripts/ab0ed905-4024-465e-b00d-f3c2ef038523/ab0ed905-4024-465e-b00d-f3c2ef038523.jsonl';
const startMark = process.argv[2] || 'SABOTAGE';
const endMark = process.argv[3] || 'SYSTEMS';
const lines = fs.readFileSync(p, 'utf8').trim().split('\n');
let lastUser = '';
for (const line of lines) {
  try {
    const o = JSON.parse(line);
    const role = o.role || o.type || (o.message && o.message.role);
    let text = '';
    if (o.message && Array.isArray(o.message.content)) {
      text = o.message.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    } else if (typeof o.content === 'string') text = o.content;
    else if (o.message && typeof o.message.content === 'string') text = o.message.content;
    if ((role === 'user' || o.type === 'user') && text.includes(startMark) && text.includes(endMark)) {
      lastUser = text;
    }
  } catch (e) {}
}
lastUser = lastUser.replace(/^[\s\S]*?<user_query>\s*/, '').replace(/\s*<\/user_query>[\s\S]*$/, '');
fs.writeFileSync(__dirname + '/bn-batch-paste.txt', lastUser, 'utf8');
console.log('chars', lastUser.length, 'lines', lastUser.split('\n').length);
const rows = lastUser.split('\n');
console.log(rows.slice(0, 2).join(' | '));
console.log(rows.slice(-2).join(' | '));
