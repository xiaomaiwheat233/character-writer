let fallbackCounter = 0

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  fallbackCounter += 1
  return `${Date.now().toString(16)}-${fallbackCounter.toString(16)}-${Math.random().toString(16).slice(2)}`
}

export function newBook(title = '未命名作品') {
  const chapterId = uid()
  return {
    id: uid(), title, subtitle: '', createdAt: Date.now(), updatedAt: Date.now(),
    chapters: [{ id: chapterId, title: '第一章', content: '<p></p>' }],
    characters: [], factions: [], relations: [], activeChapterId: chapterId,
  }
}

export function migrateBook(book) {
  const factions = Array.isArray(book.factions) ? book.factions : []
  const factionIds = new Set(factions.map((faction) => faction.id))
  return {
    ...book,
    factions,
    characters: (book.characters || []).map((character) => ({ ...character, addresses: Array.isArray(character.addresses) ? character.addresses : [], factionId: factionIds.has(character.factionId) ? character.factionId : null })),
    relations: (book.relations || []).map((relation) => ({ fromType: 'character', toType: 'character', ...relation })),
  }
}

export const characterName = (character, form = 'name') => {
  if (!character) return '未知角色'
  if (form === 'alias') return character.alias || character.name || character.placeholder
  if (form === 'address') return character.address || character.name || character.placeholder
  if (form.startsWith('address:')) return character.addresses?.find((item) => item.id === form.slice(8))?.value || character.name || character.placeholder
  return character.name || character.placeholder || '未命名角色'
}

export function endpointName(book, type, id) {
  if (type === 'faction') return book.factions?.find((faction) => faction.id === id)?.name || '未知阵营'
  return characterName(book.characters.find((character) => character.id === id))
}

export function refreshTokens(html, characters) {
  const doc = new DOMParser().parseFromString(html || '<p></p>', 'text/html')
  doc.querySelectorAll('[data-character-id]').forEach((element) => {
    const character = characters.find((item) => item.id === element.getAttribute('data-character-id'))
    element.textContent = characterName(character, element.getAttribute('data-form') || 'name')
  })
  return doc.body.innerHTML
}

export function textFromHtml(html, characters, keepUnresolved = false) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  doc.querySelectorAll('[data-character-id]').forEach((element) => {
    const character = characters.find((item) => item.id === element.getAttribute('data-character-id'))
    const form = element.getAttribute('data-form') || 'name'
    element.textContent = keepUnresolved && character && !character.name ? `【${character.placeholder}】` : characterName(character, form)
  })
  doc.querySelectorAll('br').forEach((element) => element.replaceWith(doc.createTextNode('\n')))
  return [...doc.body.childNodes].map((node) => node.textContent || '').join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function unresolvedCharacters(book) {
  const ids = new Set()
  book.chapters.forEach((chapter) => {
    const doc = new DOMParser().parseFromString(chapter.content || '', 'text/html')
    doc.querySelectorAll('[data-character-id]').forEach((element) => ids.add(element.getAttribute('data-character-id')))
  })
  return book.characters.filter((character) => !character.name && ids.has(character.id))
}

export function normalizeBook(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.chapters) || !Array.isArray(value.characters) || !Array.isArray(value.relations)) throw new Error('文件不是有效的作品备份')
  const chapters = value.chapters.filter((chapter) => chapter && typeof chapter.title === 'string' && typeof chapter.content === 'string').map((chapter) => ({ id: uid(), title: chapter.title, content: chapter.content }))
  if (!chapters.length) throw new Error('备份中没有可用章节')
  const idMap = new Map()
  const factionIdMap = new Map()
  const factions = (Array.isArray(value.factions) ? value.factions : []).filter((faction) => faction && typeof faction === 'object').map((faction, index) => {
    const id = uid()
    factionIdMap.set(faction.id, id)
    return { id, name: String(faction.name || `阵营${index + 1}`), note: String(faction.note || ''), color: String(faction.color || '#728b86'), x: Number.isFinite(Number(faction.x)) ? Number(faction.x) : 40 + (index % 2) * 440, y: Number.isFinite(Number(faction.y)) ? Number(faction.y) : 60 + Math.floor(index / 2) * 340 }
  })
  const characters = value.characters.filter((character) => character && typeof character === 'object').map((character, index) => {
    const id = uid()
    idMap.set(character.id, id)
    return { id, placeholder: String(character.placeholder || `角色${index + 1}`), name: String(character.name || ''), alias: String(character.alias || ''), address: String(character.address || ''), addresses: (Array.isArray(character.addresses) ? character.addresses : []).filter((item) => item && typeof item === 'object').map((item) => ({ id: String(item.id || uid()), value: String(item.value || '') })), note: String(character.note || ''), color: String(character.color || '#ac917b'), factionId: factionIdMap.get(character.factionId) || null, x: Number.isFinite(Number(character.x)) ? Number(character.x) : 60 + (index % 4) * 240, y: Number.isFinite(Number(character.y)) ? Number(character.y) : 80 + Math.floor(index / 4) * 160 }
  })
  const mappedChapters = chapters.map((chapter) => {
    const doc = new DOMParser().parseFromString(chapter.content, 'text/html')
    doc.querySelectorAll('[data-character-id]').forEach((element) => {
      const mappedId = idMap.get(element.getAttribute('data-character-id'))
      if (mappedId) element.setAttribute('data-character-id', mappedId)
      else element.replaceWith(doc.createTextNode(element.textContent || '未知角色'))
    })
    return { ...chapter, content: doc.body.innerHTML }
  })
  const mapEndpoint = (id, type) => type === 'faction' ? factionIdMap.get(id) : idMap.get(id)
  const relations = value.relations.map((relation) => ({ ...relation, fromType: relation.fromType === 'faction' ? 'faction' : 'character', toType: relation.toType === 'faction' ? 'faction' : 'character' })).filter((relation) => mapEndpoint(relation.from, relation.fromType) && mapEndpoint(relation.to, relation.toType)).map((relation) => ({ id: uid(), fromType: relation.fromType, toType: relation.toType, from: mapEndpoint(relation.from, relation.fromType), to: mapEndpoint(relation.to, relation.toType), label: String(relation.label || '关联'), note: String(relation.note || '') }))
  return { id: uid(), title: String(value.title || '导入的作品'), subtitle: String(value.subtitle || ''), createdAt: Date.now(), updatedAt: Date.now(), chapters: mappedChapters, characters, factions, relations, activeChapterId: mappedChapters[0].id, isDemo: Boolean(value.isDemo) }
}

export function createDemoBook() {
  const book = newBook('示范案例 · 雾港灯影')
  book.subtitle = '一部可以随意改写的功能示例'
  book.isDemo = true
  const patrol = { id: uid(), name: '巡灯局', note: '守护雾港灯塔的巡夜者。', color: '#728b86', x: 35, y: 55 }
  const tide = { id: uid(), name: '灰潮会', note: '追寻旧海图秘密的地下组织。', color: '#8d86a8', x: 465, y: 55 }
  book.factions = [patrol, tide]
  const lin = { id: uid(), placeholder: '男主角', name: '林澈', alias: '阿澈', address: '队长', addresses: [{ id: uid(), value: '阿澈哥' }], note: '年轻的巡灯员，执着于灯塔失火的真相。', color: '#728b86', factionId: patrol.id, x: 65, y: 150 }
  const keeper = { id: uid(), placeholder: '守灯人', name: '', alias: '', address: '老师', note: '真正的姓名尚未确定，适合演示占位改名。', color: '#a78b72', factionId: patrol.id, x: 65, y: 245 }
  const wan = { id: uid(), placeholder: '女主角', name: '钟婉', alias: '小婉', address: '', note: '灰潮会成员，与林澈有一段未说完的过去。', color: '#8d86a8', factionId: tide.id, x: 495, y: 150 }
  const gu = { id: uid(), placeholder: '联络人', name: '顾行舟', alias: '', address: '先生', note: '灰潮会的联络人，总在潮水上涨前现身。', color: '#bd9f6a', factionId: tide.id, x: 495, y: 245 }
  book.characters = [lin, keeper, wan, gu]
  const token = (character, form = 'name') => `<span data-character-id="${character.id}" data-form="${form}">${characterName(character, form)}</span>`
  const intro = { id: uid(), title: '使用说明', content: `<p><strong>欢迎来到未名。</strong>这是一部可编辑的示范作品。先读完后面的短篇，再试着改写它。</p><p>正文里带浅绿色底的文字是角色引用。试着把“守灯人”改成一个正式姓名：你会看到所有引用同步更新，普通文字不会被替换。角色还可以分别使用本名、别名和多个称呼；林澈的“队长”和“阿澈哥”就是两个独立称呼。</p><p>打开“人物关系”，看看巡灯局与灰潮会。拖动角色卡可以更换阵营；打开连线模式，点选两个角色或阵营建立关系。也可以使用原有的“建立关系”表单。</p><p><em>建议亲手试一遍：</em>新建章节、移动章节、调整主题与字号，再从“导出作品”保存 TXT、Word、PDF 和项目备份。你也可以导入本地 TXT / DOCX，或把项目备份重新导入。</p>` }
  const first = { id: uid(), title: '第一章 · 灯灭时', content: `<p>雾港的灯第三次熄灭时，${token(lin)}把旧钥匙交给了${token(keeper)}。海风吹过空荡荡的码头，钥匙上的铜锈像一小片凝固的潮水。</p><p>“${token(lin, 'address')}，灯塔里有人等你。”${token(wan)}的声音从暗处传来。她袖口露出灰潮会的徽记，${token(lin, 'alias')}忽然想起三年前那场无人解释的火。</p><p><strong>灯没有坏。</strong>有人在等它熄灭。</p>` }
  const second = { id: uid(), title: '第二章 · 潮声之后', content: `<p>${token(gu)}站在两座阵营的交界处，递来一张被海水浸软的地图。“${token(wan, 'alias')}说你会来，${token(lin, `address:${lin.addresses[0].id}`)}。”</p><p>${token(keeper, 'address')}没有回答。他将手按在地图边缘，那里写着一行已经褪色的字：<em>天亮前，别替任何人点灯。</em></p><p>林澈抬头看向灯塔。这个名字是普通文字；旁边可点击的${token(lin)}才是会随角色档案同步更新的引用。</p>` }
  book.chapters = [intro, first, second]
  book.activeChapterId = intro.id
  book.relations = [
    { id: uid(), fromType: 'character', from: keeper.id, toType: 'character', to: lin.id, label: '师徒', note: '守灯人教林澈认识灯塔。' },
    { id: uid(), fromType: 'character', from: lin.id, toType: 'character', to: wan.id, label: '旧友', note: '在不同阵营中仍互相信任。' },
    { id: uid(), fromType: 'faction', from: patrol.id, toType: 'faction', to: tide.id, label: '暗中对峙', note: '双方都在寻找失落的海图。' },
  ]
  return book
}
