// Rebuilds positioned text from a PDF's drawing operations.
//
// pdf.js's getTextContent() puts a space between every letter of letter-spaced text, which loses
// the real word breaks ("C u n n i n g a n d S l y"). The operator list keeps the actual glyphs,
// including real space glyphs, so we walk it ourselves and track where each glyph lands.
// Nothing here touches Foundry: it takes a pdf.js document and pdf.js's OPS table.

/** Gaps wider than this many ems inside one text-showing operation start a new run. */
const RUN_BREAK_EMS = 0.6;

const IDENTITY = [1, 0, 0, 1, 0, 0];

/** Same convention as pdf.js Util.transform: apply m2, then m1. */
function multiply(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
  ];
}

const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const matrixArg = args => (Array.isArray(args[0]) || ArrayBuffer.isView(args[0]) ? [...args[0]] : [...args]);

/**
 * @param {object} pdf   A pdf.js PDFDocumentProxy
 * @param {object} OPS   pdf.js's OPS table
 * @returns {Promise<{width: number, height: number, runs: TextRun[]}[]>}
 */
export async function extractPages(pdf, OPS) {
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const [x0, y0, x1, y1] = page.view;
    const operators = await page.getOperatorList();
    pages.push({ width: x1 - x0, height: y1 - y0, runs: runsFromOperators(operators, OPS) });
  }
  return pages;
}

/**
 * @typedef {object} TextRun
 * @property {string} text   The glyphs' text, with real spaces
 * @property {number} x0     Left edge in page units
 * @property {number} x1     Right edge
 * @property {number} y      Baseline, measured up from the bottom of the page
 * @property {number} size   Font size on the page
 * @property {string} font   pdf.js's name for the font
 */

/**
 * Walk one page's operator list and collect text runs.
 * @param {{fnArray: number[], argsArray: any[]}} operators
 * @param {object} OPS
 * @returns {TextRun[]}
 */
export function runsFromOperators({ fnArray, argsArray }, OPS) {
  const runs = [];
  const stack = [];
  let ctm = IDENTITY;
  let text = freshTextState();

  function freshTextState() {
    return { tm: IDENTITY, tlm: IDENTITY, font: "", size: 0, charSpacing: 0, wordSpacing: 0, hScale: 1, leading: 0, rise: 0 };
  }

  const moveLine = (tx, ty) => {
    text.tlm = multiply(text.tlm, [1, 0, 0, 1, tx, ty]);
    text.tm = text.tlm;
  };

  function show(glyphs) {
    let run = null;
    const finish = () => {
      if (run && run.text.trim()) runs.push(run);
      run = null;
    };
    for (const glyph of glyphs) {
      if (typeof glyph === "number") {
        const shift = (-glyph / 1000) * text.size * text.hScale;
        if (-glyph / 1000 > RUN_BREAK_EMS) finish();
        text.tm = multiply(text.tm, [1, 0, 0, 1, shift, 0]);
        continue;
      }
      if (!glyph) continue;
      const m = multiply(ctm, text.tm);
      const [x, y] = apply(m, 0, text.rise);
      const scale = Math.hypot(m[2], m[3]);
      const advance = ((glyph.width ?? 0) / 1000 * text.size + text.charSpacing
        + (glyph.isSpace ? text.wordSpacing : 0)) * text.hScale;
      const [xEnd] = apply(m, advance, text.rise);
      const char = glyph.unicode ?? "";
      if (!run) run = { text: "", x0: x, x1: x, y, size: Math.abs(text.size) * scale, font: text.font };
      run.text += char;
      if (char.trim()) run.x1 = Math.max(run.x1, xEnd - text.charSpacing * text.hScale * m[0]);
      text.tm = multiply(text.tm, [1, 0, 0, 1, advance, 0]);
    }
    finish();
  }

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i] ?? [];
    switch (fn) {
      case OPS.save: stack.push({ ctm, text: { ...text } }); break;
      case OPS.restore: {
        const saved = stack.pop();
        if (saved) {
          ctm = saved.ctm;
          text = { ...saved.text, tm: text.tm, tlm: text.tlm };
        }
        break;
      }
      case OPS.transform: ctm = multiply(ctm, matrixArg(args)); break;
      case OPS.paintFormXObjectBegin:
        stack.push({ ctm, text: { ...text } });
        if (args[0]) ctm = multiply(ctm, matrixArg([args[0]]));
        break;
      case OPS.paintFormXObjectEnd: {
        const saved = stack.pop();
        if (saved) {
          ctm = saved.ctm;
          text = { ...saved.text, tm: text.tm, tlm: text.tlm };
        }
        break;
      }
      case OPS.beginText: text.tm = IDENTITY; text.tlm = IDENTITY; break;
      case OPS.setFont: text.font = String(args[0]); text.size = Number(args[1]) || 0; break;
      case OPS.setCharSpacing: text.charSpacing = args[0]; break;
      case OPS.setWordSpacing: text.wordSpacing = args[0]; break;
      case OPS.setHScale: text.hScale = args[0] / 100; break;
      case OPS.setLeading: text.leading = args[0]; break;
      case OPS.setTextRise: text.rise = args[0]; break;
      case OPS.setTextMatrix: text.tm = text.tlm = matrixArg(args); break;
      case OPS.moveText: moveLine(args[0], args[1]); break;
      case OPS.setLeadingMoveText: text.leading = -args[1]; moveLine(args[0], args[1]); break;
      case OPS.nextLine: moveLine(0, -text.leading); break;
      case OPS.showText:
      case OPS.showSpacedText: show(args[0] ?? []); break;
      case OPS.nextLineShowText: moveLine(0, -text.leading); show(args[0] ?? []); break;
      case OPS.nextLineSetSpacingShowText:
        text.wordSpacing = args[0];
        text.charSpacing = args[1];
        moveLine(0, -text.leading);
        show(args[2] ?? []);
        break;
    }
  }
  return runs;
}
