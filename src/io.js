import mammoth from 'mammoth/mammoth.browser'
import { Document, Packer, Paragraph, TextRun } from 'docx'
import { uid, newBook, characterName, textFromHtml, normalizeBook } from './data'

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const safeFilename = (name) => (name || '未命名作品').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)

export async function importFile(file) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.json')) {
    const payload = JSON.parse(await file.text())
    return normalizeBook(payload.book || payload)
  }
  if (!name.endsWith('.txt') && !name.endsWith('.docx')) throw new Error('仅支持 TXT、DOCX 和项目备份 JSON')
  let html
  if (name.endsWith('.docx')) {
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
    html = result.value
  } else {
    const bytes = await file.arrayBuffer()
    let text
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    catch { text = new TextDecoder('gb18030').decode(bytes) }
    html = text.split(/\n\s*\n/).map((paragraph) => `<p>${escapeHtml(paragraph.trim()).replace(/\n/g, '<br>')}</p>`).join('')
  }
  const book = newBook(file.name.replace(/\.(txt|docx)$/i, ''))
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,iframe,img,video,audio').forEach((element) => element.remove())
  const paragraphs = [...doc.body.querySelectorAll('p,h1,h2,h3')]
  if (paragraphs[0]?.textContent.trim() === book.title) paragraphs.shift()
  const heading = /^\s*(第[一二三四五六七八九十百千万零〇两\d]+[章节回部卷篇集节]|序章|楔子|尾声|后记|Chapter\s+\d+)\s*.*$/i
  const chapters = []
  let current = null
  paragraphs.forEach((paragraph) => {
    const title = paragraph.textContent.trim()
    if (title.length <= 50 && (heading.test(title) || /^H[123]$/.test(paragraph.tagName))) {
      if (current) chapters.push(current)
      current = { id: uid(), title, content: '' }
    } else {
      if (!current) current = { id: uid(), title: '正文', content: '' }
      current.content += paragraph.outerHTML
    }
  })
  if (current) chapters.push(current)
  if (!chapters.length) chapters.push({ id: uid(), title: '正文', content: doc.body.innerHTML || '<p></p>' })
  book.chapters = chapters
  book.activeChapterId = chapters[0].id
  return book
}

function escapeHtml(text) { return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;') }

export function bookText(book, keepUnresolved = false) {
  return `${book.title}\n\n${book.chapters.map((chapter) => `${chapter.title}\n\n${textFromHtml(chapter.content, book.characters, keepUnresolved)}`).join('\n\n\n')}`
}

export function exportTxt(book, keepUnresolved) {
  downloadBlob(new Blob(['\ufeff', bookText(book, keepUnresolved)], { type: 'text/plain;charset=utf-8' }), `${safeFilename(book.title)}.txt`)
}

function resolvedDocument(html, characters, keepUnresolved) {
  const doc = new DOMParser().parseFromString(html || '<p></p>', 'text/html')
  doc.querySelectorAll('[data-character-id]').forEach((element) => {
    const character = characters.find((item) => item.id === element.getAttribute('data-character-id'))
    const form = element.getAttribute('data-form') || 'name'
    const label = keepUnresolved && character && !character.name ? `【${character.placeholder}】` : characterName(character, form)
    element.replaceWith(doc.createTextNode(label))
  })
  return doc
}

function wordRuns(node, marks = {}) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ? [new TextRun({ text: node.nodeValue, ...marks })] : []
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const tag = node.tagName.toLowerCase()
  if (tag === 'br') return [new TextRun({ break: 1, ...marks })]
  const next = { ...marks, bold: marks.bold || tag === 'strong' || tag === 'b', italics: marks.italics || tag === 'em' || tag === 'i' }
  return [...node.childNodes].flatMap((child) => wordRuns(child, next))
}

export async function exportDocx(book, keepUnresolved) {
  const children = [new Paragraph({ text: book.title, heading: 'Title' })]
  book.chapters.forEach((chapter) => {
    children.push(new Paragraph({ text: chapter.title, heading: 'Heading1', pageBreakBefore: true }))
    const doc = resolvedDocument(chapter.content, book.characters, keepUnresolved)
    const nodes = [...doc.body.childNodes]
    nodes.forEach((node) => {
      const runs = wordRuns(node)
      children.push(new Paragraph({ children: runs.length ? runs : [new TextRun(' ')] }))
    })
  })
  const document = new Document({ sections: [{ children }] })
  downloadBlob(await Packer.toBlob(document), `${safeFilename(book.title)}.docx`)
}

export function exportBackup(book) {
  downloadBlob(new Blob([JSON.stringify({ format: 'weiming-writer', version: 1, book }, null, 2)], { type: 'application/json' }), `${safeFilename(book.title)}.writer.json`)
}

function printNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.nodeValue || '')
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const tag = node.tagName.toLowerCase()
  const content = [...node.childNodes].map(printNode).join('')
  if (tag === 'br') return '<br>'
  if (['p', 'strong', 'em', 'b', 'i'].includes(tag)) return `<${tag}>${content}</${tag}>`
  return content
}

export function exportPdf(book, keepUnresolved) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(book.title)}</title><style>@page{size:A4;margin:22mm}body{font-family:"Noto Serif SC","Songti SC",serif;color:#222;font-size:12pt;line-height:1.85}h1{text-align:center;font-size:22pt;margin:0 0 2em}h2{font-size:17pt;page-break-before:always;margin:0 0 1.4em}p{margin:0 0 .7em;white-space:pre-wrap;text-indent:2em}</style></head><body><h1>${escapeHtml(book.title)}</h1>${book.chapters.map((chapter) => `<h2>${escapeHtml(chapter.title)}</h2>${[...resolvedDocument(chapter.content, book.characters, keepUnresolved).body.childNodes].map(printNode).join('')}`).join('')}</body></html>`
  const popup = window.open('', '_blank')
  if (!popup) throw new Error('浏览器拦截了打印窗口，请允许弹窗后重试')
  popup.document.write(html)
  popup.document.close()
  popup.focus()
  setTimeout(() => popup.print(), 400)
}
