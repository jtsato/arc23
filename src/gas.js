#!/usr/bin/env node
// Builds the gas/ folder: a copy of the editor ready for Google Apps Script, in a single file.
// Usage: node gas.js [--check]
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
// with the line endings of Windows, the result is the same
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');

// Apps Script takes // inside `...` as the start of a comment and breaks the code.
// Here // becomes \/\/ inside texts, which gives the same result, and the real comments are removed.
function clean(js) {
  let out = '',
    i = 0,
    last = ''; // last character that is not a space: says if a slash starts a regular expression
  const stack = [];
  // copies a text up to its end; returns false if it stops at the ${ of a template
  const copyText = end => {
    for (; i < js.length; i++) {
      const c = js[i];
      if (c === '\\') {
        out += c + js[++i];
        continue;
      }
      if (end === '`' && c === '$' && js[i + 1] === '{') {
        out += '${';
        i += 2;
        stack.push('template');
        return false;
      }
      if (c === '/' && js[i + 1] === '/') {
        out += '\\/\\/';
        i++;
        continue;
      }
      out += c;
      if (c === end) {
        i++;
        return true;
      }
    }
    return true;
  };
  const startsRegex = () =>
    /[(,=:[!&|?{};+\-*%<>~^\n]/.test(last) || last === '' || /(?:return|typeof|case)$/.test(out.trimEnd());
  while (i < js.length) {
    const c = js[i],
      next = js[i + 1];
    if (c === '/' && next === '/') {
      while (i < js.length && js[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && next === '*') {
      i = js.indexOf('*/', i) + 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      out += c;
      i++;
      last = copyText(c) ? 'a' : '{';
      continue;
    }
    if (c === '/' && startsRegex()) {
      let inClass = false;
      out += c;
      i++;
      for (; i < js.length; i++) {
        const x = js[i];
        out += x;
        if (x === '\\') {
          out += js[++i];
          continue;
        }
        if (x === '[') inClass = true;
        else if (x === ']') inClass = false;
        else if (x === '/' && !inClass) {
          i++;
          break;
        }
      }
      last = 'a';
      continue;
    }
    if (c === '{') stack.push('block');
    if (c === '}') {
      const kind = stack.pop();
      out += c;
      i++;
      last = kind === 'template' ? (copyText('`') ? 'a' : '{') : '}';
      continue;
    }
    // an empty line is only removed from the code, never from inside a text
    if (c === '\n' && /\n[ \t]*$/.test(out)) {
      out = out.replace(/[ \t]+$/, '');
      i++;
      continue;
    }
    out += c;
    i++;
    if (!/\s/.test(c)) last = c;
  }
  return out.trim();
}

function build() {
  // every file of the page goes inside a single script
  const code = [];
  let html = read('editor.html')
    .replace(/<link rel="stylesheet" href="([^"]+)"[^>]*>/, (_, file) => `<style>\n${read(file).trim()}\n</style>`)
    .replace(/[ \t]*<script src="([^"]+)"><\/script>\n/g, (_, file) => {
      // the file of the team is optional
      if (file === 'clouds.js' && !fs.existsSync(path.join(__dirname, file))) return '';
      const js = clean(read(file));
      new vm.Script(js, { filename: file });
      code.push(js);
      return '';
    });
  html = html
    .replace('</body>', () => `  <script>\n${code.join('\n')}\n</script>\n  </body>`)
    .replace('<head>', () => '<head>\n    <!-- Made by gas.js: do not edit. Change the editor and run node gas.js -->');
  return {
    'index.html': html,
    'Code.js': `// Made by gas.js: do not edit. It only serves the page of the editor.
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Arc23')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
`,
    'appsscript.json':
      JSON.stringify(
        {
          timeZone: 'America/Sao_Paulo',
          exceptionLogging: 'STACKDRIVER',
          runtimeVersion: 'V8',
          webapp: { access: 'DOMAIN', executeAs: 'USER_DEPLOYING' },
        },
        null,
        2,
      ) + '\n',
  };
}

module.exports = { clean, build };

if (require.main === module) {
  const folder = path.join(__dirname, 'gas'),
    files = build();
  const outdated = Object.keys(files).filter(name => {
    try {
      return read(path.join('gas', name)) !== files[name];
    } catch {
      return true;
    }
  });
  if (process.argv.includes('--check')) {
    if (outdated.length) {
      console.error(`Outdated in gas/: ${outdated.join(', ')}. Run node gas.js and commit.`);
      process.exit(1);
    }
    console.log('gas/ is up to date.');
  } else {
    fs.mkdirSync(folder, { recursive: true });
    for (const name in files) fs.writeFileSync(path.join(folder, name), files[name]);
    console.log(`Wrote gas/: ${Object.keys(files).join(', ')}`);
  }
}
