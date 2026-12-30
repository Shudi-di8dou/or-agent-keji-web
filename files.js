const limit = 10 * 1024 * 1024;
export const maxText = 60000;

async function docxText(buffer) {
  const {unzipSync, strFromU8} = await import("./vendor/fflate/esm/browser.js");
  const path = "word/document.xml";
  const contents = unzipSync(new Uint8Array(buffer), {filter(entry) {
    if (entry.name !== path) return false;
    if (entry.originalSize > limit) throw Error("Word 正文解压后超过 10 MB。");
    return true;
  }});
  if (!contents[path]) throw Error("找不到 Word 正文，请检查文件格式。");
  const doc = new DOMParser().parseFromString(strFromU8(contents[path]), "application/xml");
  if (doc.querySelector("parsererror")) throw Error("Word 正文格式损坏。");
  const paragraphs = [...doc.getElementsByTagNameNS("*", "p")];
  return paragraphs.map(p => {
    const words = [...p.getElementsByTagNameNS("*", "t")];
    const end = p.parentNode.localName === "tc" && p.parentNode.nextElementSibling ? "\t" : "\n";
    return words.map(w => w.textContent).join("") + end;
  }).join("");
}

async function pdfText(buffer) {
  const pdf = await import("./vendor/pdfjs-dist/build/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const loading = pdf.getDocument({
    data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: true,
    cMapUrl: new URL("./vendor/pdfjs-dist/cmaps/", import.meta.url).href, cMapPacked: true
  });
  try {
    const doc = await loading.promise;
    if (doc.numPages > 100) throw Error("请截取需要处理的 100 页以内的内容。");
    let result = "";
    const blank = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const text = (await page.getTextContent()).items.map(item => item.str + (item.hasEOL ? "\n" : " ")).join("");
      if (!text.trim()) blank.push(i);
      result += text + "\n";
      page.cleanup();
      if (result.length > maxText) throw Error("PDF 正文过长，请分段上传。");
    }
    return {text: result, note: blank.length ? "第 " + blank.join("、") + " 页无可提取文字" : ""};
  } finally {
    await loading.destroy();
  }
}

export async function readFile(file) {
  if (file.size > limit) throw Error("单个文件最多 10 MB。");
  const ext = file.name.split(".").pop().toLowerCase();
  const buffer = await file.arrayBuffer();
  let text, note = "";
  if (ext === "docx") text = await docxText(buffer);
  else if (ext === "pdf") ({text, note} = await pdfText(buffer));
  else if (["md", "txt", "py", "json", "csv", "lp"].includes(ext)) {
    try { text = new TextDecoder("utf-8", {fatal: true}).decode(buffer); }
    catch { text = new TextDecoder("gb18030").decode(buffer); }
    if (text.includes("\0")) throw Error("请上传纯文本文件。");
  } else throw Error("暂不支持此格式。");
  if (!text.trim()) throw Error("未读到文字。扫描件请先做文字识别。");
  if (text.length > maxText) throw Error("正文超过 6 万字，请分段上传。");
  return {name: file.name, text: text.trim(), note};
}
