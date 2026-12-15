// Mutantens ersättning (K7 T1). Exakt träff först; finns ingen och arbetskopian har CRLF
// (core.autocrlf=true) provas fran och till med ensamma \n som \r\n. Ersätter bara vid n = 1.
const crlf = s => s.replace(/\r?\n/g, '\r\n');

/** → {text, n}: n = antal förekomster av fran; text = ersatt text när n = 1, annars oförändrad. */
export function ersatt(text, fran, till) {
  let n = text.split(fran).length - 1;
  if (n === 0 && text.includes('\r\n')) {
    fran = crlf(fran);
    till = crlf(till);
    n = text.split(fran).length - 1;
  }
  return { text: n === 1 ? text.replace(fran, () => till) : text, n };
}
