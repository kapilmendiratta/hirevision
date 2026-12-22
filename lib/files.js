import { stop } from './forms.js';

export const MAX_MB = 4;
const TYPES = {
  pdf: { mime: 'application/pdf', starts: ['25504446'] },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', starts: ['504b0304'] },
  doc: { mime: 'application/msword', starts: ['d0cf11e0', '7b5c7274'] } // Word 97 and RTF saved as .doc
};
const ending = (name) => name.toLowerCase().split('.').pop();
export const mimeOf = (name) => TYPES[ending(name)]?.mime || 'application/octet-stream';

export async function readUpload(file) {
  if (!file || typeof file === 'string' || !file.size) stop('Choose a file first.');
  if (file.size > MAX_MB * 1024 * 1024) stop(`${file.name} is over ${MAX_MB} MB. Save a smaller copy and try again.`);
  const type = TYPES[ending(file.name)];
  const data = Buffer.from(await file.arrayBuffer());
  if (!type || !type.starts.some((s) => data.subarray(0, 4).toString('hex') === s)) stop(`${file.name} is not a PDF or Word file.`);
  return { name: file.name.replace(/[\r\n"\\/]/g, '_').slice(-150), data };
}

export async function textOf({ name, data }) {
  try {
    if (ending(name) === 'pdf') {
      const { extractText, getDocumentProxy } = await import('unpdf');
      return (await extractText(await getDocumentProxy(new Uint8Array(data)), { mergePages: true })).text;
    }
    if (ending(name) === 'docx') return (await (await import('mammoth')).default.extractRawText({ buffer: data })).value;
  } catch (e) {
    console.error('Could not read text from an uploaded resume:', e.message);
  }
  return '';
}
