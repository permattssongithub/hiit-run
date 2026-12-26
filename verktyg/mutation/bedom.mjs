// S8c2 (D70): mutera2:s bedömning av en körning, som ren funktion (inga processer, ingen väntan).
//   in  {typ: 'js' | 'py', status, felkod (t.ex. 'ETIMEDOUT'), stdout, stderr}
//   ut  {utfall: 'ÖVERLEVER' | 'FÄLLD' | 'OAVGJORD', timeout, fallda (testnamn)}
// js: TAP från node --test. Varje "not ok" räknas som bevis, även för en testfil som inte går att ladda;
//     fallda tar bara testnamnen (inte tests/...). timeout = ETIMEDOUT eller testTimeoutFailure i TAP.
// py: unittest på stderr. FAIL/ERROR-rader är bevis; fall='…' ger fallets namn. timeout = ETIMEDOUT.
// ÖVERLEVER = kod 0 utan timeout. Annars FÄLLD när det finns minst ett bevis, OAVGJORD utan (en runner som
// dör av minnesbrist eller når spawnSync-gränsen utan att något har fallit).
const ut = t => (t ?? '').toString();

export function bedom({ typ, status, felkod, stdout, stderr }) {
  let fallda, timeout, nagot;
  if (typ === 'py') {
    fallda = ut(stderr).split(/\r?\n/)
      .filter(l => /^(FAIL|ERROR): /.test(l))
      .map(l => { const f = l.match(/fall='([^']+)'/); return f ? f[1] : l.split(' ')[1]; });
    timeout = felkod === 'ETIMEDOUT';
    nagot = fallda.length > 0;
  } else {
    const notOk = [...ut(stdout).matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(x => x[1]);
    fallda = notOk.filter(x => !/^tests[\\/]/.test(x));
    nagot = notOk.length > 0;   // även "not ok" för en testfil (som inte går att ladda) räknas
    timeout = felkod === 'ETIMEDOUT' || /failureType: 'testTimeoutFailure'/.test(ut(stdout));
  }
  const overlever = status === 0 && !timeout;
  const oavgjord = !overlever && !nagot;
  return { utfall: overlever ? 'ÖVERLEVER' : oavgjord ? 'OAVGJORD' : 'FÄLLD', timeout, fallda };
}
