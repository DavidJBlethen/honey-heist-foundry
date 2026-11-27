// Writes tiny PDFs for tests, using the standard fonts every PDF reader knows:
// F1 Helvetica (body), F2 Helvetica-Bold, F3 Courier (a "display" font for headings).

const escapeText = s => s.replace(/[\\()]/g, c => `\\${c}`);

/**
 * Text at (x, y). `tc` is letter-spacing (Tc), the way designers space out headings.
 * Pass an array to write a TJ with kerning numbers between strings.
 */
export function text(x, y, content, { font = "F1", size = 11, tc = 0 } = {}) {
  const show = Array.isArray(content)
    ? `[${content.map(p => (typeof p === "number" ? p : `(${escapeText(p)})`)).join(" ")}] TJ`
    : `(${escapeText(content)}) Tj`;
  return `BT /${font} ${size} Tf ${tc} Tc 1 0 0 1 ${x} ${y} Tm ${show} ET`;
}

/** Build a PDF from one content stream (a list of text() calls) per page. */
export function makePdf(pages, { width = 612, height = 792 } = {}) {
  const objects = [];
  const add = body => objects.push(body) && objects.length;

  const catalog = add(null);
  const pagesId = add(null);
  const fonts = {
    F1: add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"),
    F2: add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"),
    F3: add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>")
  };
  const fontDict = Object.entries(fonts).map(([name, id]) => `/${name} ${id} 0 R`).join(" ");

  const kids = pages.map(lines => {
    const stream = lines.join("\n");
    const contents = add(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${width} ${height}] `
      + `/Resources << /Font << ${fontDict} >> >> /Contents ${contents} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(id => `${id} 0 R`).join(" ")}] /Count ${kids.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(out, "latin1");
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}
