import React, { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Plus, UsersRound, Network, Settings2, Download, Upload, ChevronRight, MoreHorizontal, Trash2, Pencil, Check, X, Search, Cloud, FileText, FileDown, HardDriveDownload, Menu, CircleHelp, Sun, Moon, BookMarked, ArrowUp, ArrowDown, AlertCircle, Link2, Layers3 } from 'lucide-react'
import Editor from './Editor.jsx'
import RelationshipMap from './RelationshipMap.jsx'
import { FactionModal, RelationModal } from './RelationForms.jsx'
import { loadState, saveState } from './db'
import { uid, newBook, createDemoBook, migrateBook, characterName, endpointName, refreshTokens, textFromHtml, unresolvedCharacters } from './data'
import './character-addresses.css'

const COLORS = ['#a78b72', '#728b86', '#8d86a8', '#c18c84', '#bd9f6a', '#6d91ad']

function formatDate(timestamp) { return new Date(timestamp).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }) }
function countWords(book) { return book.chapters.reduce((total, chapter) => total + textFromHtml(chapter.content, book.characters).replace(/\s/g, '').length, 0) }
function nextCharacterPosition(book, factionId, excludeId) {
  const faction = book.factions.find((item) => item.id === factionId)
  if (faction) {
    const occupied = book.characters.filter((character) => character.id !== excludeId && character.factionId === factionId)
    let slot = 0
    while (occupied.some((character) => Math.abs(character.y - (faction.y + 95 + slot * 95)) < 75)) slot += 1
    return { x: faction.x + 30, y: faction.y + 95 + slot * 95 }
  }
  if (!book.factions.length) {
    const count = book.characters.filter((character) => character.id !== excludeId).length
    return { x: 60 + (count % 4) * 240, y: 80 + Math.floor(count / 4) * 160 }
  }
  const count = book.characters.filter((character) => character.id !== excludeId && !character.factionId).length
  return { x: Math.max(...book.factions.map((item) => item.x + 390)) + 30, y: 80 + count * 95 }
}

export default function App() {
  const [books, setBooks] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [page, setPage] = useState('library')
  const [ready, setReady] = useState(false)
  const [saveStatus, setSaveStatus] = useState('正在读取')
  const [toast, setToast] = useState('')
  const [modal, setModal] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [theme, setTheme] = useState('paper')
  const [fontSize, setFontSize] = useState(18)
  const [lineHeight, setLineHeight] = useState(1.95)
  const [exportKeep, setExportKeep] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [tokenVersion, setTokenVersion] = useState(0)
  const [cloudBooks, setCloudBooks] = useState([])
  const [cloudBusy, setCloudBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [connecting, setConnecting] = useState(false)
  const fileRef = useRef(null)
  const editorRef = useRef(null)
  const toastTimer = useRef(null)
  const latestState = useRef(null)
  const activeBook = books.find((book) => book.id === activeId) || null
  const activeChapter = activeBook?.chapters.find((chapter) => chapter.id === activeBook.activeChapterId) || activeBook?.chapters[0]
  const unresolved = activeBook ? unresolvedCharacters(activeBook) : []
  const totalWords = activeBook ? countWords(activeBook) : 0
  latestState.current = { books, activeId, theme, fontSize, lineHeight }

  function say(message) {
    setToast(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3500)
  }

  useEffect(() => {
    loadState().then((state) => {
      if (state && Array.isArray(state.books)) {
        setBooks(state.books.map(migrateBook))
        setActiveId(state.activeId || null)
        setTheme(state.theme || 'paper')
        setFontSize(state.fontSize || 18)
        setLineHeight(state.lineHeight || 1.95)
      } else {
        const demo = createDemoBook()
        setBooks([demo])
        setActiveId(demo.id)
        setModal({ type: 'tutorial', firstRun: true })
      }
      setReady(true)
      setSaveStatus('已保存到本机')
    }).catch(() => { setReady(true); setSaveStatus('本机存储不可用'); say('无法打开本机存储，请检查浏览器设置') })
  }, [])

  useEffect(() => {
    if (!ready) return
    setSaveStatus('保存中…')
    const timer = setTimeout(() => saveState(latestState.current).then(() => setSaveStatus('已保存到本机')).catch(() => { setSaveStatus('保存失败'); say('保存失败，请立即导出备份') }), 400)
    return () => clearTimeout(timer)
  }, [ready, books, activeId, theme, fontSize, lineHeight])

  useEffect(() => {
    if (!ready) return
    const flush = () => saveState(latestState.current).catch(() => {})
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => { document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('pagehide', flush) }
  }, [ready])

  useEffect(() => {
    const toy = window.toy
    if (!toy?.isSupport) return
    let off
    let cancelled = false
    toy.isSupport('getContainerState').then((supported) => {
      if (!supported || cancelled) return
      toy.getContainerState().then((state) => applySafeArea(state)).catch(() => {})
      off = toy.onContainerChange?.(applySafeArea)
    }).catch(() => {})
    return () => { cancelled = true; off?.() }
  }, [])

  function applySafeArea(state) {
    if (!state?.safeArea) return
    document.documentElement.style.setProperty('--safe-top', `${state.safeArea.top}px`)
    document.documentElement.style.setProperty('--safe-bottom', `${state.safeArea.bottom}px`)
  }

  function updateBook(id, updater) {
    setBooks((current) => current.map((book) => book.id === id ? { ...updater(book), updatedAt: Date.now() } : book))
  }

  function createBook() {
    const book = newBook()
    setBooks((current) => [book, ...current])
    setActiveId(book.id)
    setPage('write')
    setSidebarOpen(false)
    say('新作品已创建')
  }

  function createDemo() {
    const demo = createDemoBook()
    setBooks((current) => [demo, ...current])
    setActiveId(demo.id)
    setPage('write')
    say('示范案例已添加到书架')
  }

  function openBook(id) { setActiveId(id); setPage('write'); setSidebarOpen(false) }
  function addChapter() {
    if (!activeBook) return
    const chapter = { id: uid(), title: `第${activeBook.chapters.length + 1}章`, content: '<p></p>' }
    updateBook(activeBook.id, (book) => ({ ...book, chapters: [...book.chapters, chapter], activeChapterId: chapter.id }))
  }
  function deleteChapter(chapterId) {
    if (!activeBook || activeBook.chapters.length <= 1) return say('至少保留一个章节')
    if (!window.confirm('删除这个章节及其内容？此操作无法撤销。')) return
    updateBook(activeBook.id, (book) => {
      const chapters = book.chapters.filter((chapter) => chapter.id !== chapterId)
      return { ...book, chapters, activeChapterId: book.activeChapterId === chapterId ? chapters[0].id : book.activeChapterId }
    })
  }
  function moveChapter(chapterId, direction) {
    if (!activeBook) return
    updateBook(activeBook.id, (book) => {
      const chapters = [...book.chapters]
      const index = chapters.findIndex((chapter) => chapter.id === chapterId)
      const target = index + direction
      if (index < 0 || target < 0 || target >= chapters.length) return book
      const moved = chapters[index]
      chapters[index] = chapters[target]
      chapters[target] = moved
      return { ...book, chapters }
    })
    setModal(null)
  }
  function deleteBook(id) {
    const book = books.find((item) => item.id === id)
    if (!book || !window.confirm(`删除《${book.title}》及其全部章节？建议先导出项目备份。`)) return
    setBooks((current) => current.filter((item) => item.id !== id))
    if (activeId === id) { setActiveId(null); setPage('library') }
    say('作品已从本机删除')
  }
  function saveCharacter(character) {
    if (!activeBook) return
    const isNew = !character.id
    const id = character.id || uid()
    updateBook(activeBook.id, (book) => {
      const previous = book.characters.find((item) => item.id === id)
      const retained = new Set((character.addresses || []).map((item) => item.id))
      const removedForms = new Set((previous?.addresses || []).filter((item) => !retained.has(item.id)).map((item) => `address:${item.id}`))
      const characters = isNew
        ? [...book.characters, { ...character, id, factionId: character.factionId || null, ...nextCharacterPosition(book, character.factionId), color: character.color || COLORS[book.characters.length % COLORS.length] }]
        : book.characters.map((item) => item.id === id ? { ...item, ...character, factionId: character.factionId || null, ...(item.factionId !== (character.factionId || null) ? nextCharacterPosition(book, character.factionId, id) : {}) } : item)
      return { ...book, characters, chapters: book.chapters.map((chapter) => {
        let content = chapter.content
        if (removedForms.size) {
          const doc = new DOMParser().parseFromString(content, 'text/html')
          doc.querySelectorAll('[data-character-id]').forEach((element) => {
            if (element.getAttribute('data-character-id') === id && removedForms.has(element.getAttribute('data-form'))) element.replaceWith(doc.createTextNode(element.textContent || ''))
          })
          content = doc.body.innerHTML
        }
        return { ...chapter, content: refreshTokens(content, characters) }
      }) }
    })
    setTokenVersion((value) => value + 1)
    setModal(null)
    say(isNew ? '角色已添加' : '角色和正文引用已更新')
  }
  function deleteCharacter(id) {
    if (!activeBook || !window.confirm('删除角色？正文中的引用会保留为普通文字，关联关系会被删除。')) return
    updateBook(activeBook.id, (book) => {
      const chapters = book.chapters.map((chapter) => {
        const doc = new DOMParser().parseFromString(chapter.content, 'text/html')
        doc.querySelectorAll(`[data-character-id="${id}"]`).forEach((element) => element.replaceWith(doc.createTextNode(element.textContent || '')))
        return { ...chapter, content: doc.body.innerHTML }
      })
      return { ...book, chapters, characters: book.characters.filter((character) => character.id !== id), relations: book.relations.filter((relation) => !((relation.fromType !== 'faction' && relation.from === id) || (relation.toType !== 'faction' && relation.to === id))) }
    })
    setTokenVersion((value) => value + 1)
    setModal(null)
  }
  function saveFaction(faction, memberIds) {
    if (!activeBook) return
    const id = faction.id || uid()
    updateBook(activeBook.id, (book) => {
      const existing = book.factions.find((item) => item.id === id)
      const nextFaction = existing ? { ...existing, ...faction } : { ...faction, id, x: book.factions.length ? Math.max(...book.factions.map((item) => item.x + 430)) : Math.max(35, ...book.characters.map((item) => item.x + 210)), y: 55 }
      const factions = existing ? book.factions.map((item) => item.id === id ? nextFaction : item) : [...book.factions, nextFaction]
      const selected = new Set(memberIds)
      const occupied = book.characters.filter((character) => character.factionId === id && selected.has(character.id))
      let unassignedIndex = book.characters.filter((character) => !character.factionId).length
      const characters = book.characters.map((character) => {
        if (selected.has(character.id)) {
          if (character.factionId === id) return character
          const position = nextCharacterPosition({ ...book, factions, characters: occupied }, id, character.id)
          const moved = { ...character, factionId: id, ...position }
          occupied.push(moved)
          return moved
        }
        if (character.factionId !== id) return character
        const position = { x: Math.max(...factions.map((item) => item.x + 390)) + 30, y: 80 + unassignedIndex * 95 }
        unassignedIndex += 1
        return { ...character, factionId: null, ...position }
      })
      return { ...book, factions, characters }
    })
    setModal(null)
    say('阵营已保存')
  }
  function deleteFaction(id) {
    if (!activeBook || !window.confirm('删除这个阵营？成员会变成未分配，阵营关系会删除。')) return
    updateBook(activeBook.id, (book) => {
      const factions = book.factions.filter((faction) => faction.id !== id)
      let index = 0
      const right = Math.max(35, ...factions.map((faction) => faction.x + 390), ...book.characters.filter((character) => character.factionId !== id).map((character) => character.x + 205))
      const characters = book.characters.map((character) => {
        if (character.factionId !== id) return character
        const moved = { ...character, factionId: null, x: right + 30, y: 80 + index * 95 }
        index += 1
        return moved
      })
      const relations = book.relations.filter((relation) => !((relation.fromType === 'faction' && relation.from === id) || (relation.toType === 'faction' && relation.to === id)))
      return { ...book, factions, characters, relations }
    })
    setModal(null)
    say('阵营已删除，角色保留在作品中')
  }
  function moveFaction(id, x, y) {
    updateBook(activeBook.id, (book) => {
      const faction = book.factions.find((item) => item.id === id)
      if (!faction) return book
      const dx = x - faction.x, dy = y - faction.y
      return { ...book, factions: book.factions.map((item) => item.id === id ? { ...item, x, y } : item), characters: book.characters.map((character) => character.factionId === id ? { ...character, x: character.x + dx, y: character.y + dy } : character) }
    })
  }
  function assignCharacter(id, factionId) {
    updateBook(activeBook.id, (book) => ({ ...book, characters: book.characters.map((character) => character.id === id ? { ...character, factionId, ...nextCharacterPosition(book, factionId, id) } : character) }))
    say(factionId ? '角色已加入阵营' : '角色已移出阵营')
  }
  async function handleImport(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const { importFile } = await import('./io')
      const book = await importFile(file)
      setBooks((current) => [book, ...current])
      setSearch('')
      setActiveId(book.id)
      setPage('write')
      setModal(null)
      say(`已导入《${book.title}》，请检查分章结果`)
    } catch (error) { say(`导入失败：${error.message}`) }
  }
  async function doExport(kind) {
    if (!activeBook) return
    setExportBusy(true)
    try {
      const { exportTxt, exportDocx, exportBackup, exportPdf } = await import('./io')
      if (kind === 'txt') exportTxt(activeBook, exportKeep)
      if (kind === 'docx') await exportDocx(activeBook, exportKeep)
      if (kind === 'pdf') exportPdf(activeBook, exportKeep)
      if (kind === 'backup') exportBackup(activeBook)
      say(kind === 'pdf' ? '请在打印窗口选择“另存为 PDF”' : '文件已生成')
    } catch (error) { say(`导出失败：${error.message}`) }
    finally { setExportBusy(false) }
  }
  async function syncCloud() {
    const toy = window.toy
    if (!toy?.setCloudStorage) return say('请在 B站 Toy 页面中使用云端目录')
    setCloudBusy(true)
    try {
      const items = Object.fromEntries(books.slice(0, 100).map((book) => [`book_${book.id.replaceAll('-', '')}`, JSON.stringify({ title: book.title, chapters: book.chapters.length, updatedAt: book.updatedAt })]))
      if (Object.keys(items).length) await toy.setCloudStorage(items)
      const all = await toy.getCloudStorage()
      setCloudBooks(Object.entries(all).filter(([key]) => key.startsWith('book_')).map(([key, value]) => { try { return { key, ...JSON.parse(value) } } catch { return null } }).filter(Boolean))
      say('云端目录已更新；正文仍保存在本机')
    } catch (error) { say(`云端目录失败：${error.message || '请确认已登录 B站'}`) }
    finally { setCloudBusy(false) }
  }

  const filteredBooks = useMemo(() => books.filter((book) => book.title.toLowerCase().includes(search.toLowerCase())), [books, search])

  if (!ready) return <div className="loading-screen">未名 <span>正在打开写作台…</span></div>
  return <div className={`app theme-${theme}`}>
    <input ref={fileRef} type="file" accept=".txt,.docx,.json" hidden onChange={handleImport} />
    {sidebarOpen && <div className="mobile-scrim" onClick={() => setSidebarOpen(false)} />}
    <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
      <div className="brand" onClick={() => { setPage('library'); setSidebarOpen(false) }}><span className="brand-mark">未</span><span><strong>未名</strong><small>把故事写成自己的模样</small></span></div>
      <button className="primary new-book" onClick={createBook}><Plus size={17} /> 新建作品</button>
      <div className="side-label">工作台</div>
      <nav>
        <button className={page === 'library' ? 'active' : ''} onClick={() => { setPage('library'); setSidebarOpen(false) }}><BookOpen size={18} /> 我的作品</button>
        <button className={page === 'write' ? 'active' : ''} onClick={() => { setPage('write'); setSidebarOpen(false) }} disabled={!activeBook}><Pencil size={18} /> 写作空间</button>
        <button className={page === 'characters' ? 'active' : ''} onClick={() => { setPage('characters'); setSidebarOpen(false) }} disabled={!activeBook}><UsersRound size={18} /> 角色档案</button>
        <button className={page === 'relations' ? 'active' : ''} onClick={() => { setPage('relations'); setSidebarOpen(false) }} disabled={!activeBook}><Network size={18} /> 人物关系</button>
      </nav>
      <div className="side-label recent-label">最近作品</div>
      <div className="recent-list">{books.slice(0, 4).map((book) => <button key={book.id} className={book.id === activeId ? 'current' : ''} onClick={() => openBook(book.id)}><span className="recent-dot" /> <span>{book.title}</span></button>)}{!books.length && <div className="muted little">故事从这里开始</div>}</div>
      <div className="sidebar-bottom"><div className="save-indicator"><span className={saveStatus === '已保存到本机' ? 'save-dot' : 'save-dot warning'} />{saveStatus}</div><button onClick={() => setModal({ type: 'tutorial' })}><CircleHelp size={16} /> 功能教学 · ?</button></div>
    </aside>

    <div className="main-column">
      <header className="topbar"><button className="mobile-menu icon-btn" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button><div className="breadcrumbs"><span onClick={() => setPage('library')}>我的作品</span>{page !== 'library' && activeBook && <><ChevronRight size={15} /><strong>{activeBook.title}</strong></>}</div><div className="top-actions"><span className="top-save">{saveStatus}</span><button className="icon-btn" title="设置" onClick={() => setModal({ type: 'settings' })}><Settings2 size={19} /></button></div></header>

      {page === 'library' && <main className="library page-in"><div className="library-hero"><div><span className="eyebrow">YOUR WRITING SPACE</span><h1>让每个故事，<br /><em>从未名开始。</em></h1><p>先写下灵感，再慢慢给每个人一个名字。</p><div className="hero-actions"><button className="primary" onClick={createBook}><Plus size={17} /> 开始新作品</button><button className="ghost" onClick={() => fileRef.current?.click()}><Upload size={17} /> 导入文稿</button></div></div><div className="hero-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-paper"><div className="paper-line short"/><div className="paper-line"/><div className="paper-line"/><div className="paper-line mid"/><span>未名</span></div><div className="art-spark spark-one">✦</div><div className="art-spark spark-two">✧</div></div></div>
        <div className="section-heading"><div><span className="eyebrow">LIBRARY</span><h2>我的作品 <span>{books.length}</span></h2><button className="demo-link" onClick={() => { const demo = books.find((book) => book.isDemo); if (demo) openBook(demo.id); else createDemo() }}><BookMarked size={14}/> {books.some((book) => book.isDemo) ? '查看示范案例' : '创建示范案例'}</button></div><div className="section-tools"><label className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索作品" /></label><button className="outline" onClick={() => fileRef.current?.click()}><Upload size={16} /> 导入</button></div></div>
        {books.length ? <div className="book-grid">{filteredBooks.map((book, index) => <article className="book-card" key={book.id} onClick={() => openBook(book.id)}><div className="book-cover" style={{ '--cover-color': COLORS[index % COLORS.length] }}><div className="cover-lines"><span /><span /><span /></div><BookMarked size={28} strokeWidth={1.4} /></div><div className="book-info"><span className="book-kicker">{book.isDemo ? '示范案例' : '正在创作'} · {book.chapters.length} 章</span><h3>{book.title}</h3><p>{book.subtitle || '一个故事，正在这里生长。'}</p><div className="book-meta"><span>{countWords(book).toLocaleString()} 字 · {formatDate(book.updatedAt)} 更新</span><button className="icon-btn" title="更多操作" onClick={(event) => { event.stopPropagation(); setModal({ type: 'bookMenu', bookId: book.id }) }}><MoreHorizontal size={19} /></button></div></div></article>)}{!filteredBooks.length && <p className="empty-search">没有找到符合条件的作品。</p>}</div> : <div className="empty-library"><BookOpen size={36} /><h3>书架还是空的</h3><p>新建一部作品，或者导入已有的 TXT / DOCX 文稿。</p><button className="primary" onClick={createBook}><Plus size={16} /> 新建第一部作品</button></div>}
        <div className="library-footer"><div><Cloud size={18} /><span>作品正文保存在当前设备。定期导出项目备份，可在其他设备继续写作。</span></div><button onClick={() => setModal({ type: 'cloud' })}>了解云端目录 <ChevronRight size={15}/></button></div>
      </main>}

      {page === 'write' && activeBook && <main className="workspace page-in"><aside className="chapter-pane"><div className="pane-heading"><span>目录</span><button className="icon-btn" title="新建章节" onClick={addChapter}><Plus size={18}/></button></div><div className="book-small"><span className="book-small-cover">未</span><div><strong>{activeBook.title}</strong><small>{activeBook.chapters.length} 章 · {totalWords.toLocaleString()} 字</small></div></div><div className="chapter-list">{activeBook.chapters.map((chapter, index) => <div key={chapter.id} className={`chapter-row ${chapter.id === activeChapter?.id ? 'active' : ''}`}><button onClick={() => updateBook(activeBook.id, (book) => ({ ...book, activeChapterId: chapter.id }))}><span>{String(index + 1).padStart(2, '0')}</span>{chapter.title}</button><button className="chapter-more" title="章节选项" onClick={() => setModal({ type: 'chapterMenu', chapterId: chapter.id })}><MoreHorizontal size={16}/></button></div>)}</div><button className="add-chapter" onClick={addChapter}><Plus size={16}/> 添加章节</button><div className="chapter-pane-bottom"><button onClick={() => setModal({ type: 'export' })}><Download size={16}/> 导出作品</button><button onClick={() => setPage('characters')}><UsersRound size={16}/> 角色档案</button></div></aside>
        <section className="writing-area"><div className="writing-header"><div><span className="eyebrow">WRITING DESK</span><input aria-label="章节标题" className="chapter-title-input" value={activeChapter?.title || ''} onChange={(event) => updateBook(activeBook.id, (book) => ({ ...book, chapters: book.chapters.map((chapter) => chapter.id === activeChapter.id ? { ...chapter, title: event.target.value } : chapter) }))} /></div><div className="writing-header-actions"><button className="outline compact" onClick={() => setModal({ type: 'export' })}><Download size={16}/> <span>导出</span></button></div></div><Editor key={`${activeChapter?.id}-${tokenVersion}`} ref={editorRef} chapter={activeChapter} characters={activeBook.characters} onChange={(html) => updateBook(activeBook.id, (book) => ({ ...book, chapters: book.chapters.map((chapter) => chapter.id === activeChapter.id ? { ...chapter, content: html } : chapter) }))} onTokenClick={(id) => { const character = activeBook.characters.find((item) => item.id === id); if (character) setModal({ type: 'character', character }) }} fontSize={fontSize} lineHeight={lineHeight} onRequestCharacter={() => setModal({ type: 'insert' })} onDropCharacter={(character, position) => setModal({ type: 'dropInsert', characterId: character.id, position, chapterId: activeChapter.id })} /><div className="writing-status"><span>{textFromHtml(activeChapter?.content || '', activeBook.characters).replace(/\s/g, '').length.toLocaleString()} 字 · 自动保存</span><span>{unresolved.length ? `${unresolved.length} 位角色待命名` : '角色名称已就绪'}</span></div></section>
        <aside className="context-pane"><div className="context-head"><span>创作助手</span><span className="context-star">✦</span></div><div className="context-card"><span className="eyebrow">CHARACTERS</span><h3>角色速览</h3>{activeBook.characters.length ? <><p className="drag-hint">拖入正文后选择本名、别名或称呼；点击可编辑档案。</p><div className="mini-characters">{activeBook.characters.map((character) => <button key={character.id} draggable title={`拖动插入${characterName(character)}，点击编辑档案`} onDragStart={(event) => { event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-writer-character-id', character.id); event.dataTransfer.setData('text/plain', characterName(character)) }} onClick={() => setModal({ type: 'character', character })}><span className="avatar" style={{ background: character.color }}>{characterName(character).slice(0, 1)}</span><span><strong>{characterName(character)}</strong><small>{character.name ? character.placeholder : '待命名'}</small></span><ChevronRight size={15}/></button>)}</div></> : <p>为故事添加第一个角色，让占位写作真正开始。</p>}<button className="text-button" onClick={() => setModal({ type: 'character', character: null })}><Plus size={15}/> 添加角色</button></div><div className="context-card subtle"><span className="eyebrow">REMINDER</span><h3>待完善</h3><p>{unresolved.length ? `正文中有 ${unresolved.length} 位角色仍在使用占位名。你可以随时为他们命名。` : '人物名字已经确定，可以安心继续写作。'}</p>{unresolved.length > 0 && <button className="text-button" onClick={() => setPage('characters')}>查看角色档案 <ChevronRight size={15}/></button>}</div><button className="relation-teaser" onClick={() => setPage('relations')}><Network size={19}/><span><strong>人物关系网络</strong><small>梳理角色之间的故事</small></span><ChevronRight size={16}/></button></aside>
      </main>}

      {page === 'characters' && activeBook && <main className="content-page page-in"><div className="content-heading"><div><span className="eyebrow">CHARACTER ARCHIVE</span><h1>角色档案</h1><p>为角色留下一个位置，名字可以以后再决定。</p></div><button className="primary" onClick={() => setModal({ type: 'character', character: null })}><Plus size={17}/> 新建角色</button></div>{activeBook.characters.length ? <div className="character-grid">{activeBook.characters.map((character) => <article className="character-card" key={character.id}><div className="character-top"><span className="character-avatar" style={{ background: character.color }}>{characterName(character).slice(0, 1)}</span><span className={`status-badge ${character.name ? '' : 'unresolved'}`}>{character.name ? '已命名' : '待命名'}</span></div><h3>{characterName(character)}</h3><p className="character-placeholder">占位标签 · {character.placeholder}</p><p className="character-note">{character.note || '这个角色还没有简介。'}</p><div className="character-fields"><span>别名 <strong>{character.alias || '—'}</strong></span><span>称呼 <strong>{[character.address, ...(character.addresses || []).map((item) => item.value)].filter(Boolean).join('、') || '—'}</strong></span></div><div className="character-actions"><button onClick={() => setModal({ type: 'character', character })}><Pencil size={15}/> 编辑档案</button><button onClick={() => { setPage('write'); setModal({ type: 'insert', selectedId: character.id }) }}><Plus size={15}/> 插入正文</button></div></article>)}</div> : <div className="empty-state"><UsersRound size={40}/><h3>人物尚未登场</h3><p>先为角色创建一个占位标签，写作时就可以直接引用。</p><button className="primary" onClick={() => setModal({ type: 'character', character: null })}>创建第一个角色</button></div>}</main>}

      {page === 'relations' && activeBook && <main className="content-page relations-page page-in">
        <div className="content-heading"><div><span className="eyebrow">RELATIONSHIP MAP</span><h1>人物关系</h1><p>角色可拖入阵营；从卡片边缘的连线点拖向另一端，也可依次点选两端。</p></div><div className="heading-actions"><button className="outline" onClick={() => setModal({ type: 'character', character: null })}><Plus size={16}/> 添加角色</button><button className="outline" onClick={() => setModal({ type: 'faction', faction: null })}><Layers3 size={16}/> 添加阵营</button><button className={`outline ${connecting ? 'connect-active' : ''}`} onClick={() => setConnecting((value) => !value)}><Link2 size={16}/> {connecting ? '取消连线' : '连线模式'}</button><button className="outline" onClick={() => setModal({ type: 'relation', relation: null })} disabled={activeBook.characters.length + activeBook.factions.length < 2}><Network size={16}/> 建立关系</button></div></div>
        <div className="graph-legend"><span><i className="legend-dot"/> 角色</span><span><i className="legend-faction"/> 阵营</span><span><i className="legend-line"/> 关系</span><em>{connecting ? '请依次点击两个角色或阵营；也可以拖动卡片边缘的连线点' : '拖动角色进入阵营，拖动阵营标题可整体移动'}</em></div>
        <RelationshipMap book={activeBook} connecting={connecting} onConnect={(draft) => { setConnecting(false); setModal({ type: 'relation', relation: draft }) }} onMoveCharacter={(id, x, y) => updateBook(activeBook.id, (book) => ({ ...book, characters: book.characters.map((character) => character.id === id ? { ...character, x, y } : character) }))} onMoveFaction={moveFaction} onAssignCharacter={assignCharacter} onCharacter={(character) => setModal({ type: 'character', character })} onFaction={(faction) => setModal({ type: 'faction', faction })} onRelation={(relation) => setModal({ type: 'relation', relation })} />
        {!activeBook.characters.length && !activeBook.factions.length && <div className="graph-empty"><Network size={36}/><h3>从第一个角色或阵营开始</h3><p>添加角色和阵营，再用连线讲清他们的关系。</p><button className="primary" onClick={() => setModal({ type: 'character', character: null })}>添加角色</button></div>}
        {activeBook.relations.length > 0 && <div className="relation-list"><h2>关系清单 <span>{activeBook.relations.length}</span></h2><div>{activeBook.relations.map((relation) => <button key={relation.id} onClick={() => setModal({ type: 'relation', relation })}><span>{endpointName(activeBook, relation.fromType, relation.from)}</span><i>— {relation.label} —</i><span>{endpointName(activeBook, relation.toType, relation.to)}</span><ChevronRight size={15}/></button>)}</div></div>}
      </main>}
    </div>

    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
    {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}>
      {modal.type === 'character' && <CharacterModal initial={modal.character} existing={activeBook?.characters || []} factions={activeBook?.factions || []} onClose={() => setModal(null)} onSave={saveCharacter} onDelete={deleteCharacter} />}
      {modal.type === 'faction' && <FactionModal initial={modal.faction} factions={activeBook?.factions || []} characters={activeBook?.characters || []} onClose={() => setModal(null)} onSave={saveFaction} onDelete={deleteFaction} />}
      {modal.type === 'dropInsert' && <DropInsertModal character={activeBook?.characters.find((item) => item.id === modal.characterId)} onClose={() => setModal(null)} onChoose={(form) => { const character = activeBook?.characters.find((item) => item.id === modal.characterId); if (character && activeChapter?.id === modal.chapterId) editorRef.current?.insertCharacterAt(character, form, modal.position); setModal(null) }} />}
      {modal.type === 'relation' && <RelationModal initial={modal.relation} characters={activeBook?.characters || []} factions={activeBook?.factions || []} onClose={() => setModal(null)} onSave={(relation) => { const isNew = !relation.id; updateBook(activeBook.id, (book) => ({ ...book, relations: isNew ? [...book.relations, { ...relation, id: uid() }] : book.relations.map((item) => item.id === relation.id ? relation : item) })); setModal(null); say('关系已保存') }} onDelete={(id) => { updateBook(activeBook.id, (book) => ({ ...book, relations: book.relations.filter((item) => item.id !== id) })); setModal(null) }} />}
      {modal.type === 'insert' && <div className="modal small-modal"><ModalHead title="插入角色引用" onClose={() => setModal(null)}/>{activeBook?.characters.length ? <div className="insert-list">{activeBook.characters.map((character) => <div className="insert-item" key={character.id}><span className="avatar" style={{ background: character.color }}>{characterName(character).slice(0, 1)}</span><div><strong>{characterName(character)}</strong><small>{character.placeholder}</small></div><select aria-label={`${characterName(character)}的引用形式`} id={`form-${character.id}`}><option value="name">本名</option><option value="alias">别名</option><option value="address">称呼1{character.address ? ` · ${character.address}` : ''}</option>{(character.addresses || []).map((item, index) => <option key={item.id} value={`address:${item.id}`}>称呼{index + 2}{item.value ? ` · ${item.value}` : ''}</option>)}</select><button className="primary compact" onClick={() => { const form = document.getElementById(`form-${character.id}`).value; editorRef.current?.insertCharacter(character, form); setModal(null) }}>插入</button></div>)}</div> : <div className="modal-empty">还没有角色。先创建一位角色，再插入正文。</div>}<div className="modal-actions"><button className="outline" onClick={() => setModal({ type: 'character', character: null })}><Plus size={15}/> 新建角色</button></div></div>}
      {modal.type === 'export' && <div className="modal"><ModalHead title="导出作品" onClose={() => setModal(null)}/><p className="modal-intro">导出前，请确认角色名称和文件格式。</p>{unresolved.length > 0 && <div className="unresolved-box"><AlertCircle size={18}/><div><strong>{unresolved.length} 位角色尚未命名</strong><p>{unresolved.map((character) => character.placeholder).join('、')}</p></div></div>}<label className="check-row"><input type="checkbox" checked={exportKeep} onChange={(event) => setExportKeep(event.target.checked)}/><span>未命名角色保留为「【占位标签】」</span></label><div className="export-grid"><button disabled={exportBusy} onClick={() => doExport('txt')}><FileText size={23}/><strong>TXT</strong><small>纯文本</small></button><button disabled={exportBusy} onClick={() => doExport('docx')}><FileDown size={23}/><strong>Word</strong><small>DOCX 文档</small></button><button disabled={exportBusy} onClick={() => doExport('pdf')}><Download size={23}/><strong>PDF</strong><small>通过打印保存</small></button><button disabled={exportBusy} onClick={() => doExport('backup')}><HardDriveDownload size={23}/><strong>项目备份</strong><small>可恢复角色与关系</small></button></div><p className="fine-print">TXT / Word / PDF 是阅读文件；只有项目备份能恢复占位引用、角色档案和人物关系。</p></div>}
      {modal.type === 'settings' && <div className="modal small-modal"><ModalHead title="写作偏好" onClose={() => setModal(null)}/><div className="setting-group"><label>阅读背景</label><div className="theme-options"><button className={theme === 'paper' ? 'selected' : ''} onClick={() => setTheme('paper')}><Sun size={17}/> 纸白</button><button className={theme === 'warm' ? 'selected' : ''} onClick={() => setTheme('warm')}><BookOpen size={17}/> 暖纸</button><button className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><Moon size={17}/> 深夜</button></div></div><div className="setting-group"><label>正文字号 <strong>{fontSize}px</strong></label><input type="range" min="15" max="26" value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))}/></div><div className="setting-group"><label>行距 <strong>{lineHeight.toFixed(2)}</strong></label><input type="range" min="1.5" max="2.5" step="0.05" value={lineHeight} onChange={(event) => setLineHeight(Number(event.target.value))}/></div><p className="fine-print">偏好和作品一起保存在当前设备。</p></div>}
      {modal.type === 'cloud' && <div className="modal"><ModalHead title="Toy 云端目录" onClose={() => setModal(null)}/><p className="modal-intro">Toy 云存储可以记录作品标题、章节数和更新时间。受容量限制，<strong>正文、角色和关系网仍只保存在当前设备</strong>；换设备写作请先导出项目备份，再在新设备导入。</p><button className="primary" disabled={cloudBusy} onClick={syncCloud}><Cloud size={17}/>{cloudBusy ? '正在同步…' : '记录当前作品并读取云端目录'}</button>{cloudBooks.length > 0 && <div className="cloud-list">{cloudBooks.map((item) => <div key={item.key}><BookOpen size={17}/><span>{item.title}</span><small>{item.chapters} 章 · {formatDate(item.updatedAt)}</small></div>)}</div>}<p className="fine-print">需要在已登录 B站的 Toy 页面使用。云端目录不会自动恢复作品正文。</p></div>}
      {modal.type === 'tutorial' && <TutorialModal firstRun={modal.firstRun} onClose={() => setModal(null)} onOpenSample={() => { const demo = books.find((book) => book.isDemo); if (demo) openBook(demo.id); else createDemo(); setModal(null) }} />}
      {modal.type === 'bookMenu' && <div className="modal small-modal"><ModalHead title="作品操作" onClose={() => setModal(null)}/><div className="menu-list"><button onClick={() => { openBook(modal.bookId); setModal(null) }}><Pencil size={17}/> 打开作品</button><button onClick={() => { setActiveId(modal.bookId); setModal({ type: 'renameBook', bookId: modal.bookId }) }}><FileText size={17}/> 修改书名</button><button onClick={() => { setActiveId(modal.bookId); setModal({ type: 'export' }) }}><Download size={17}/> 导出作品</button><button className="danger" onClick={() => { deleteBook(modal.bookId); setModal(null) }}><Trash2 size={17}/> 删除作品</button></div></div>}
      {modal.type === 'renameBook' && <RenameModal title="修改书名" initial={books.find((book) => book.id === modal.bookId)?.title || ''} onClose={() => setModal(null)} onSave={(title) => { updateBook(modal.bookId, (book) => ({ ...book, title })); setModal(null) }}/ >}
      {modal.type === 'chapterMenu' && <div className="modal small-modal"><ModalHead title="章节操作" onClose={() => setModal(null)}/><div className="menu-list"><button onClick={() => { const chapter = activeBook.chapters.find((item) => item.id === modal.chapterId); setModal({ type: 'renameChapter', chapterId: chapter.id }) }}><Pencil size={17}/> 重命名章节</button><button disabled={activeBook.chapters.findIndex((chapter) => chapter.id === modal.chapterId) === 0} onClick={() => moveChapter(modal.chapterId, -1)}><ArrowUp size={17}/> 上移章节</button><button disabled={activeBook.chapters.findIndex((chapter) => chapter.id === modal.chapterId) === activeBook.chapters.length - 1} onClick={() => moveChapter(modal.chapterId, 1)}><ArrowDown size={17}/> 下移章节</button><button className="danger" onClick={() => { deleteChapter(modal.chapterId); setModal(null) }}><Trash2 size={17}/> 删除章节</button></div></div>}
      {modal.type === 'renameChapter' && <RenameModal title="重命名章节" initial={activeBook.chapters.find((chapter) => chapter.id === modal.chapterId)?.title || ''} onClose={() => setModal(null)} onSave={(title) => { updateBook(activeBook.id, (book) => ({ ...book, chapters: book.chapters.map((chapter) => chapter.id === modal.chapterId ? { ...chapter, title } : chapter) })); setModal(null) }}/ >}
    </div>}
  </div>
}

function ModalHead({ title, onClose }) { return <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose}><X size={20}/></button></div> }

function RenameModal({ title, initial, onClose, onSave }) {
  const [value, setValue] = useState(initial)
  return <div className="modal small-modal"><ModalHead title={title} onClose={onClose}/><form onSubmit={(event) => { event.preventDefault(); if (value.trim()) onSave(value.trim()) }}><label className="field"><span>名称</span><input autoFocus value={value} onChange={(event) => setValue(event.target.value)} maxLength={80}/></label><div className="modal-actions"><button type="button" className="outline" onClick={onClose}>取消</button><button className="primary" type="submit">保存</button></div></form></div>
}

function DropInsertModal({ character, onClose, onChoose }) {
  if (!character) return null
  const options = [
    { form: 'name', title: '本名', value: characterName(character) },
    ...(character.alias ? [{ form: 'alias', title: '别名', value: character.alias }] : []),
    ...(character.address ? [{ form: 'address', title: '称呼1', value: character.address }] : []),
    ...(character.addresses || []).map((item, index) => ({ form: `address:${item.id}`, title: `称呼${index + 2}`, value: item.value })).filter((item) => item.value),
  ]
  return <div className="modal small-modal drop-insert-modal"><ModalHead title="选择引用形式" onClose={onClose}/><p className="modal-intro">选择“{characterName(character)}”在正文中的显示方式。</p><div className="drop-form-list">{options.map((option) => <button key={option.form} onClick={() => onChoose(option.form)}><span>{option.title}</span><strong>{option.value}</strong><ChevronRight size={16}/></button>)}</div><div className="modal-actions"><button className="outline" onClick={onClose}>取消插入</button></div></div>
}

function CharacterModal({ initial, existing, factions, onClose, onSave, onDelete }) {
  const [placeholder, setPlaceholder] = useState(initial?.placeholder || '')
  const [name, setName] = useState(initial?.name || '')
  const [alias, setAlias] = useState(initial?.alias || '')
  const [address, setAddress] = useState(initial?.address || '')
  const [addresses, setAddresses] = useState(initial?.addresses || [])
  const [note, setNote] = useState(initial?.note || '')
  const [color, setColor] = useState(initial?.color || COLORS[existing.length % COLORS.length])
  const [factionId, setFactionId] = useState(initial?.factionId || '')
  const duplicate = existing.some((item) => item.id !== initial?.id && item.placeholder.trim() === placeholder.trim())
  function submit(event) {
    event.preventDefault()
    if (!placeholder.trim() || duplicate) return
    onSave({ ...initial, placeholder: placeholder.trim(), name: name.trim(), alias: alias.trim(), address: address.trim(), addresses: addresses.map((item) => ({ ...item, value: item.value.trim() })), note: note.trim(), color, factionId: factionId || null })
  }
  return <div className="modal character-modal"><ModalHead title={initial ? '编辑角色档案' : '新建角色'} onClose={onClose}/><form onSubmit={submit}>
    <div className="form-grid"><label className="field"><span>占位标签 <em>必填</em></span><input autoFocus value={placeholder} onChange={(event) => setPlaceholder(event.target.value)} placeholder="例如：主角、神秘来客" maxLength={30}/>{duplicate && <small className="field-error">该占位标签已存在</small>}</label><label className="field"><span>正式姓名 <em>可稍后填写</em></span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="尚未确定就留空" maxLength={40}/></label><label className="field"><span>别名</span><input value={alias} onChange={(event) => setAlias(event.target.value)} placeholder="例如：阿云" maxLength={40}/></label></div>
    <div className="address-section"><div className="address-section-heading"><strong>角色称呼</strong><span>每个称呼都可单独插入正文并同步修改</span></div><div className="address-list"><label className="field"><span>称呼1</span><input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="例如：师父" maxLength={40}/></label>{addresses.map((item, index) => <div className="address-extra" key={item.id}><label className="field"><span>称呼{index + 2}</span><input value={item.value} onChange={(event) => setAddresses((current) => current.map((entry) => entry.id === item.id ? { ...entry, value: event.target.value } : entry))} placeholder="例如：老师" maxLength={40}/></label><button type="button" className="icon-btn" aria-label={`删除称呼${index + 2}`} title={`删除称呼${index + 2}`} onClick={() => setAddresses((current) => current.filter((entry) => entry.id !== item.id))}><X size={16}/></button></div>)}</div><button type="button" className="text-button add-address" onClick={() => setAddresses((current) => [...current, { id: uid(), value: '' }])}><Plus size={15}/> 添加称呼</button></div>
    <label className="field"><span>所属阵营</span><select aria-label="所属阵营" value={factionId} onChange={(event) => setFactionId(event.target.value)}><option value="">未分配</option>{factions.map((faction) => <option key={faction.id} value={faction.id}>{faction.name}</option>)}</select></label>
    <label className="field"><span>人物简介</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="性格、背景、故事线索……" rows={4}/></label>
    <div className="color-field"><span>识别颜色</span><div>{COLORS.map((option) => <button type="button" key={option} className={color === option ? 'selected' : ''} style={{ background: option }} onClick={() => setColor(option)} aria-label={`选择颜色 ${option}`}>{color === option && <Check size={14}/>}</button>)}</div></div>
    <div className="modal-actions between">{initial ? <button type="button" className="text-danger" onClick={() => onDelete(initial.id)}><Trash2 size={15}/> 删除角色</button> : <span/>}<div><button type="button" className="outline" onClick={onClose}>取消</button><button type="submit" className="primary" disabled={!placeholder.trim() || duplicate}>保存角色</button></div></div>
  </form></div>
}

const TUTORIAL_STEPS = [
  { title: '从示范案例开始', kicker: '01 / 05 · 作品', text: '书架里已经放好《雾港灯影》。它是一部可编辑的短篇，包含使用说明、故事正文、角色、阵营和关系。你可以直接打开试写，也可以新建自己的作品。' },
  { title: '先写角色，再确定名字', kicker: '02 / 05 · 占位引用', text: '在角色档案中创建“主角”这样的占位标签，还能添加多个称呼。写作时点“插入角色”，选择本名、别名或具体称呼。后来修改角色资料，对应的正文引用会一起更新。' },
  { title: '把角色放进阵营', kicker: '03 / 05 · 阵营', text: '在人物关系页创建阵营，勾选成员，或直接把角色卡拖入阵营区域。每个角色当前属于一个阵营，也能随时换到另一边。' },
  { title: '在画布上连接关系', kicker: '04 / 05 · 连线', text: '点“连线模式”后依次点选两个角色或阵营；也可以从卡片边缘的连线点拖向目标。填写关系名称与备注后，连线和下方清单都会出现。原有“建立关系”表单仍可使用。' },
  { title: '保存并带走你的故事', kicker: '05 / 05 · 备份', text: '编辑会自动保存在本机。你还可以调整背景、字号、行距，导入 TXT / DOCX，导出 TXT / Word / PDF。跨设备继续写作时，请导出“项目备份”，它会保留角色引用、阵营和人物关系。' },
]

function TutorialModal({ firstRun, onClose, onOpenSample }) {
  const [step, setStep] = useState(0)
  const current = TUTORIAL_STEPS[step]
  return <div className="modal tutorial-modal"><ModalHead title={firstRun ? '欢迎使用未名' : '功能教学'} onClose={onClose}/><div className="tutorial-progress">{TUTORIAL_STEPS.map((_, index) => <span key={index} className={index <= step ? 'active' : ''}/>)}</div><span className="eyebrow">{current.kicker}</span><h3>{current.title}</h3><p>{current.text}</p><div className="tutorial-actions"><button className="text-button" onClick={onClose}>跳过教学</button><div>{step > 0 && <button className="outline" onClick={() => setStep((value) => value - 1)}>上一步</button>}{step < TUTORIAL_STEPS.length - 1 ? <button className="primary" onClick={() => setStep((value) => value + 1)}>下一步 <ChevronRight size={16}/></button> : <button className="primary" onClick={onOpenSample}><BookOpen size={16}/> 打开示范案例</button>}</div></div></div>
}
