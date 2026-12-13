/* A tiny test runner, no library needed.
   test('name', () => { ... })   runs a test; it fails if anything inside throws
   eq(actual, expected)          checks two values are equal (compared as JSON)
   ok(value)                     checks a value is truthy
   report()                      shows the results on the page */

const results = [];

export function test(name, fn) {
  try { fn(); results.push({ name, error: null }); }
  catch (error) { results.push({ name, error }); }
}

export function eq(actual, expected, msg = '') {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg ? msg + '\n' : ''}expected ${b}\ngot      ${a}`);
}

export function ok(value, msg = 'expected a truthy value') {
  if (!value) throw new Error(msg);
}

export function report() {
  const failed = results.filter(r => r.error);
  const list = document.getElementById('results');
  for (const r of results) {
    const li = document.createElement('li');
    li.className = r.error ? 'fail' : 'pass';
    li.textContent = (r.error ? '✗ ' : '✓ ') + r.name;
    if (r.error) {
      const pre = document.createElement('pre');
      pre.textContent = r.error.message;
      li.appendChild(pre);
    }
    list.appendChild(li);
  }
  const summary = `${results.length - failed.length} / ${results.length} tests passed`;
  document.getElementById('summary').textContent = summary;
  document.getElementById('summary').className = failed.length ? 'fail' : 'pass';
  document.title = (failed.length ? '✗ ' : '✓ ') + summary;
}
