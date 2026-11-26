import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Node, mergeAttributes } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Italic, Undo2, Redo2, UserRoundPlus } from 'lucide-react'
import { characterName } from './data'
import './editor-drag.css'

const CharacterToken = Node.create({
  name: 'characterToken',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      characterId: { default: null, parseHTML: (element) => element.getAttribute('data-character-id'), renderHTML: (attributes) => ({ 'data-character-id': attributes.characterId }) },
      form: { default: 'name', parseHTML: (element) => element.getAttribute('data-form') || 'name', renderHTML: (attributes) => ({ 'data-form': attributes.form }) },
      label: { default: '', parseHTML: (element) => element.textContent, renderHTML: () => ({}) },
    }
  },
  parseHTML() { return [{ tag: 'span[data-character-id]' }] },
  renderHTML({ node, HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: 'character-token', contenteditable: 'false' }), node.attrs.label] },
})

const Editor = forwardRef(function Editor({ chapter, characters, onChange, onTokenClick, fontSize, lineHeight, onRequestCharacter, onDropCharacter }, ref) {
  const [dragOver, setDragOver] = useState(false)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const charactersRef = useRef(characters)
  charactersRef.current = characters
  const onDropCharacterRef = useRef(onDropCharacter)
  onDropCharacterRef.current = onDropCharacter
  const chapterIdRef = useRef(chapter?.id)
  const editor = useEditor({
    extensions: [StarterKit, CharacterToken],
    content: chapter?.content || '<p></p>',
    editorProps: {
      attributes: { class: 'writing-surface', spellcheck: 'false' },
      handleClick: (_view, _pos, event) => {
        const element = event.target.closest?.('[data-character-id]')
        if (element) { onTokenClick?.(element.getAttribute('data-character-id')); return true }
        return false
      },
      handleDrop: (view, event) => {
        const characterId = event.dataTransfer?.getData('application/x-writer-character-id')
        const character = charactersRef.current.find((item) => item.id === characterId)
        const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        if (!character || position == null) return false
        event.preventDefault()
        setDragOver(false)
        onDropCharacterRef.current?.(character, position)
        return true
      },
    },
    onUpdate: ({ editor: current }) => onChangeRef.current?.(current.getHTML()),
  })

  useEffect(() => {
    if (!editor || !chapter) return
    if (chapterIdRef.current !== chapter.id) {
      chapterIdRef.current = chapter.id
      editor.commands.setContent(chapter.content || '<p></p>', false)
    } else if (editor.getHTML() !== chapter.content && document.activeElement !== editor.view.dom) {
      editor.commands.setContent(chapter.content || '<p></p>', false)
    }
  }, [editor, chapter?.id, chapter?.content])

  useEffect(() => {
    if (!editor) return
    const click = (_view, _pos, event) => {
      const element = event.target.closest?.('[data-character-id]')
      if (element) { onTokenClick?.(element.getAttribute('data-character-id')); return true }
      return false
    }
    editor.setOptions({ editorProps: { ...editor.options.editorProps, handleClick: click } })
  }, [editor, onTokenClick])

  function insertCharacter(character, form = 'name') {
    if (!editor || !character) return
    editor.chain().focus().insertContent([
      { type: 'characterToken', attrs: { characterId: character.id, form, label: characterName(character, form) } },
      { type: 'text', text: ' ' },
    ]).run()
  }

  function insertCharacterAt(character, form, position) {
    if (!editor || !character || position == null) return
    editor.chain().focus().insertContentAt(position, [
      { type: 'characterToken', attrs: { characterId: character.id, form, label: characterName(character, form) } },
      { type: 'text', text: ' ' },
    ]).run()
  }

  useImperativeHandle(ref, () => ({ insertCharacter, insertCharacterAt }), [editor, characters])

  if (!chapter) return <div className="editor-empty">选择或新建章节，开始写作。</div>
  return <>
    <div className="editor-toolbar">
      <button title="加粗" className={editor?.isActive('bold') ? 'pressed' : ''} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold size={16} /></button>
      <button title="斜体" className={editor?.isActive('italic') ? 'pressed' : ''} onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic size={16} /></button>
      <span className="tool-separator" />
      <button title="撤销" onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={16} /></button>
      <button title="重做" onClick={() => editor?.chain().focus().redo().run()}><Redo2 size={16} /></button>
      <span className="tool-separator" />
      <div className="insert-wrap">
        <button className="insert-trigger" onClick={onRequestCharacter}><UserRoundPlus size={16} /> 插入角色</button>
      </div>
      <span className="toolbar-tip">输入 / 继续创作</span>
    </div>
    <div className={`editor-scroll ${dragOver ? 'drag-target' : ''}`} style={{ '--writing-size': `${fontSize}px`, '--writing-line-height': lineHeight }} onDragOver={(event) => { if (event.dataTransfer.types.includes('application/x-writer-character-id')) { event.preventDefault(); setDragOver(true) } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragOver(false) }} onDrop={() => setDragOver(false)}>
      <EditorContent editor={editor} />
    </div>
  </>
})

export default Editor
