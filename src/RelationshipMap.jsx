import React, { useRef, useState } from 'react'
import { Grip, Link2, Pencil } from 'lucide-react'
import { characterName } from './data'
import './relationship.css'

const FRAME_WIDTH = 350
const CARD_WIDTH = 165
const CARD_HEIGHT = 75

export default function RelationshipMap({ book, connecting, onConnect, onMoveCharacter, onMoveFaction, onAssignCharacter, onCharacter, onFaction, onRelation }) {
  const surface = useRef(null)
  const dragPosition = useRef(null)
  const suppressClick = useRef(false)
  const [drag, setDrag] = useState(null)
  const [linkDrag, setLinkDrag] = useState(null)
  const [selected, setSelected] = useState(null)
  const frameHeight = (faction) => {
    const members = book.characters.filter((character) => character.factionId === faction.id)
    return Math.max(290, 95 + members.length * 95, ...members.map((character) => character.y - faction.y + CARD_HEIGHT + 20))
  }
  const width = Math.max(1000, ...book.characters.map((character) => (character.x || 0) + 225), ...book.factions.map((faction) => (faction.x || 0) + FRAME_WIDTH + 40))
  const height = Math.max(550, ...book.characters.map((character) => (character.y || 0) + 180), ...book.factions.map((faction) => (faction.y || 0) + frameHeight(faction) + 40))

  function item(endpoint) {
    return endpoint.type === 'faction' ? book.factions.find((faction) => faction.id === endpoint.id) : book.characters.find((character) => character.id === endpoint.id)
  }
  function center(endpoint) {
    const value = item(endpoint)
    if (!value) return null
    return endpoint.type === 'faction' ? { x: value.x + FRAME_WIDTH / 2, y: value.y + 27 } : { x: value.x + CARD_WIDTH / 2, y: value.y + CARD_HEIGHT / 2 }
  }
  function anchor(endpoint, other) {
    const value = item(endpoint)
    const point = center(endpoint)
    if (!value || !point) return null
    if (endpoint.type === 'faction') return { x: other.x >= point.x ? value.x + FRAME_WIDTH : value.x, y: point.y }
    return point
  }
  function relationPoints(relation) {
    const from = { type: relation.fromType || 'character', id: relation.from }
    const to = { type: relation.toType || 'character', id: relation.to }
    const fromCenter = center(from)
    const toCenter = center(to)
    if (!fromCenter || !toCenter) return null
    return { a: anchor(from, toCenter), b: anchor(to, fromCenter) }
  }
  function pointFromEvent(event) {
    const rect = surface.current.getBoundingClientRect()
    return { x: event.clientX - rect.left + surface.current.scrollLeft, y: event.clientY - rect.top + surface.current.scrollTop }
  }
  function same(a, b) { return a?.type === b?.type && a?.id === b?.id }
  function choose(endpoint) {
    if (!selected) { setSelected(endpoint); return }
    if (same(selected, endpoint)) { setSelected(null); return }
    onConnect({ fromType: selected.type, from: selected.id, toType: endpoint.type, to: endpoint.id })
    setSelected(null)
  }
  function beginLink(event, endpoint) {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    const start = center(endpoint)
    setLinkDrag({ endpoint, x: start.x, y: start.y, moved: false })
  }
  function finishLink(event) {
    if (!linkDrag) return
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-endpoint-id]')
    const end = target ? { type: target.getAttribute('data-endpoint-type'), id: target.getAttribute('data-endpoint-id') } : null
    if (end && !same(linkDrag.endpoint, end)) {
      onConnect({ fromType: linkDrag.endpoint.type, from: linkDrag.endpoint.id, toType: end.type, to: end.id })
      setSelected(null)
    } else if (!linkDrag.moved) choose(linkDrag.endpoint)
    else setSelected(linkDrag.endpoint)
    setLinkDrag(null)
  }
  function beginMove(event, type, value) {
    if (connecting || selected || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    dragPosition.current = { x: value.x, y: value.y }
    setDrag({ type, id: value.id, dx: point.x - value.x, dy: point.y - value.y, moved: false })
  }
  function move(event) {
    if (linkDrag) {
      const point = pointFromEvent(event)
      setLinkDrag((current) => current ? { ...current, ...point, moved: true } : null)
      return
    }
    if (!drag) return
    const point = pointFromEvent(event)
    const x = Math.max(15, Math.round(point.x - drag.dx))
    const y = Math.max(15, Math.round(point.y - drag.dy))
    if (drag.type === 'character') {
      const overlaps = book.characters.some((character) => character.id !== drag.id && x < character.x + CARD_WIDTH + 10 && x + CARD_WIDTH + 10 > character.x && y < character.y + CARD_HEIGHT + 10 && y + CARD_HEIGHT + 10 > character.y)
      if (!overlaps) { onMoveCharacter(drag.id, x, y); dragPosition.current = { x, y } }
    } else {
      const movingFaction = book.factions.find((faction) => faction.id === drag.id)
      const movingHeight = movingFaction ? frameHeight(movingFaction) : 290
      const overlaps = book.factions.some((faction) => faction.id !== drag.id && x < faction.x + FRAME_WIDTH + 12 && x + FRAME_WIDTH + 12 > faction.x && y < faction.y + frameHeight(faction) + 12 && y + movingHeight + 12 > faction.y)
      if (!overlaps) { onMoveFaction(drag.id, x, y); dragPosition.current = { x, y } }
    }
    suppressClick.current = true
    if (!drag.moved) setDrag({ ...drag, moved: true })
  }
  function finishMove() {
    if (!drag) return
    if (drag.type === 'character' && drag.moved && dragPosition.current) {
      const centerX = dragPosition.current.x + CARD_WIDTH / 2
      const centerY = dragPosition.current.y + CARD_HEIGHT / 2
      const faction = [...book.factions].reverse().find((entry) => centerX >= entry.x && centerX <= entry.x + FRAME_WIDTH && centerY >= entry.y && centerY <= entry.y + frameHeight(entry))
      const character = book.characters.find((entry) => entry.id === drag.id)
      if ((character?.factionId || null) !== (faction?.id || null)) onAssignCharacter(drag.id, faction?.id || null)
    }
    setDrag(null)
  }
  function clickNode(endpoint, value) {
    if (suppressClick.current) { suppressClick.current = false; return }
    if (connecting || selected) choose(endpoint)
    else if (endpoint.type === 'faction') onFaction(value)
    else onCharacter(value)
  }
  const isSelected = (type, id) => same(selected, { type, id })

  return <div className={`graph-viewport ${connecting ? 'connecting' : ''}`} ref={surface} onPointerMove={move} onPointerUp={(event) => { finishLink(event); finishMove() }} onPointerCancel={() => { setLinkDrag(null); setDrag(null) }}>
    <div className="graph-surface" style={{ width, height }}>
      {book.factions.map((faction) => <div key={faction.id} className={`faction-frame ${isSelected('faction', faction.id) ? 'endpoint-selected' : ''}`} style={{ left: faction.x, top: faction.y, height: frameHeight(faction), '--faction-color': faction.color }}>
        <div className="faction-header" data-endpoint-id={faction.id} data-endpoint-type="faction" onPointerDown={(event) => beginMove(event, 'faction', faction)} onClick={() => clickNode({ type: 'faction', id: faction.id }, faction)}>
          <span className="faction-symbol">◆</span><span className="faction-title"><strong>{faction.name}</strong><small>{book.characters.filter((character) => character.factionId === faction.id).length} 位角色</small></span>
          <button className="faction-edit" title={`编辑阵营 ${faction.name}`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onFaction(faction) }}><Pencil size={14}/></button>
          <button className="endpoint-handle faction-handle" title={`从阵营 ${faction.name} 开始连线`} onPointerDown={(event) => beginLink(event, { type: 'faction', id: faction.id })} onClick={(event) => event.stopPropagation()}><Link2 size={13}/></button>
        </div>
        <p>{faction.note || '将角色拖入这里，或在角色档案中选择阵营。'}</p>
      </div>)}
      <svg className="graph-lines" width={width} height={height}>
        {book.relations.map((relation) => {
          const points = relationPoints(relation)
          if (!points) return null
          const { a, b } = points
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
          return <g key={relation.id} className={`graph-edge ${relation.fromType === 'faction' || relation.toType === 'faction' ? 'faction-edge' : ''}`} onClick={() => onRelation(relation)}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y}/><circle cx={mx} cy={my} r={Math.max(18, relation.label.length * 6)}/><text x={mx} y={my + 4} textAnchor="middle">{relation.label.slice(0, 8)}</text></g>
        })}
        {linkDrag && <line className="connection-preview" x1={center(linkDrag.endpoint).x} y1={center(linkDrag.endpoint).y} x2={linkDrag.x} y2={linkDrag.y}/>}
      </svg>
      {book.characters.map((character) => <div key={character.id} className={`graph-node ${isSelected('character', character.id) ? 'endpoint-selected' : ''}`} data-endpoint-id={character.id} data-endpoint-type="character" style={{ left: character.x, top: character.y, '--node-color': character.color }} onPointerDown={(event) => beginMove(event, 'character', character)} onClick={() => clickNode({ type: 'character', id: character.id }, character)}>
        <span className="graph-node-avatar">{characterName(character).slice(0, 1)}</span><span className="graph-node-text"><strong>{characterName(character)}</strong><small>{character.name ? character.placeholder : '待命名'}</small></span><Grip size={14} className="node-grip"/>
        <button className="endpoint-handle character-handle" title={`从角色 ${characterName(character)} 开始连线`} onPointerDown={(event) => beginLink(event, { type: 'character', id: character.id })} onClick={(event) => event.stopPropagation()}><Link2 size={13}/></button>
      </div>)}
    </div>
  </div>
}
