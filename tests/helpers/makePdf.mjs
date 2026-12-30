// Builds small, entirely synthetic PDFs so no real document is ever needed in the repository.
const escape = (text) => text.replace(/[\\()]/g, "\\$&");

/** Each page is { lines: string[] }, { jpeg: Uint8Array, width, height } or {} for a blank page. */
export function makePdf(pages, { title = "" } = {}) {
  const objects = [];
  const add = (body) => { objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1")); return objects.length; };
  const stream = (dictionary, data) => Buffer.concat([Buffer.from(`<< ${dictionary} /Length ${data.length} >>\nstream\n`, "latin1"), Buffer.from(data), Buffer.from("\nendstream")]);
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("");
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const kids = [];
  for (const page of pages) {
    let content = "";
    let resources = `/Font << /F1 ${font} 0 R >>`;
    if (page.lines) {
      const rows = page.lines.map((line) => `(${escape(line)}) Tj T*`).join("\n");
      content = `BT /F1 11 Tf 14 TL 50 790 Td\n${rows}\nET`;
    } else if (page.jpeg) {
      const image = add(stream(`/Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, page.jpeg));
      resources += ` /XObject << /Im1 ${image} 0 R >>`;
      content = "q 595 0 0 842 0 0 cm /Im1 Do Q";
    }
    const body = add(stream("", Buffer.from(content, "latin1")));
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << ${resources} >> /Contents ${body} 0 R >>`));
  }
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(" ")}] /Count ${kids.length} >>`);
  const info = add(`<< /Title (${escape(title)}) /Producer (Vision Space synthetic fixture) >>`);
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets = [];
  let position = parts[0].length;
  objects.forEach((body, index) => {
    const chunk = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    offsets.push(position);
    position += chunk.length;
    parts.push(chunk);
  });
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${position}\n%%EOF\n`));
  return Buffer.concat(parts);
}

export const pdfFile = (pages, name = "synthetic.pdf", options) => new File([makePdf(pages, options)], name, { type: "application/pdf" });
