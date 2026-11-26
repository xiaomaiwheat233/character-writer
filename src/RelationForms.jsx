import React, { useState } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import { characterName } from './data'

const COLORS = ['#a78b72', '#728b86', '#8d86a8', '#c18c84', '#bd9f6a', '#6d91ad']

function Head({ title, onClose }) { return <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={20}/></button></div> }

export function FactionModal({ initial, factions, characters, onClose, onSave, onDelete }) {
  const [name, setName] = useState(initial?.name || '')
  const [note, setNote] = useState(initial?.note || '')
  const [color, setColor] = useState(initial?.color || COLORS[(factions.length + 1) % COLORS.length])
  const [members, setMembers] = useState(() => new Set(characters.filter((character) => initial && character.factionId === initial.id).map((character) => character.id)))
  const duplicate = factions.some((faction) => faction.id !== initial?.id && faction.name.trim() === name.trim())
  function toggle(id) {
    setMembers((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }
  return <div className="modal faction-modal"><Head title={initial ? '编辑阵营' : '创建阵营'} onClose={onClose}/><form onSubmit={(event) => { event.preventDefault(); if (name.trim() && !duplicate) onSave({ ...initial, name: name.trim(), note: note.trim(), color }, [...members]) }}>
    <div className="form-grid"><label className="field"><span>阵营名称</span><input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：巡灯局" maxLength={30}/>{duplicate && <small className="field-error">阵营名称已存在</small>}</label><div className="color-field faction-color-field"><span>识别颜色</span><div>{COLORS.map((option) => <button type="button" key={option} className={color === option ? 'selected' : ''} style={{ background: option }} onClick={() => setColor(option)} aria-label={`选择颜色 ${option}`}>{color === option && <Check size={14}/>}</button>)}</div></div></div>
    <label className="field"><span>阵营简介</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="立场、目标、秘密……" rows={3}/></label>
    <div className="faction-members"><strong>阵营成员</strong><p>勾选角色即可加入；已属于其他阵营的角色会转入这里。</p>{characters.length ? <div>{characters.map((character) => <label key={character.id}><input type="checkbox" checked={members.has(character.id)} onChange={() => toggle(character.id)}/><span>{characterName(character)}</span><small>{factions.find((faction) => faction.id === character.factionId)?.name || '未分配'}</small></label>)}</div> : <p>还没有角色。创建阵营后，可拖入角色或在角色档案里选择阵营。</p>}</div>
    <div className="modal-actions between">{initial ? <button type="button" className="text-danger" onClick={() => onDelete(initial.id)}><Trash2 size={15}/> 删除阵营</button> : <span/>}<div><button type="button" className="outline" onClick={onClose}>取消</button><button className="primary" type="submit" disabled={!name.trim() || duplicate}>保存阵营</button></div></div>
  </form></div>
}

export function RelationModal({ initial, characters, factions, onClose, onSave, onDelete }) {
  const options = (type) => type === 'faction' ? factions.map((faction) => ({ id: faction.id, name: faction.name })) : characters.map((character) => ({ id: character.id, name: characterName(character) }))
  const [fromType, setFromType] = useState(initial?.fromType || 'character')
  const [toType, setToType] = useState(initial?.toType || 'character')
  const [from, setFrom] = useState(initial?.from || characters[0]?.id || factions[0]?.id || '')
  const [to, setTo] = useState(initial?.to || characters[1]?.id || characters[0]?.id || factions[0]?.id || '')
  const [label, setLabel] = useState(initial?.label || '')
  const [note, setNote] = useState(initial?.note || '')
  const validFrom = options(fromType).some((option) => option.id === from)
  const validTo = options(toType).some((option) => option.id === to)
  const valid = validFrom && validTo && !(fromType === toType && from === to) && Boolean(label.trim())
  function changeType(which, type) {
    if (which === 'from') { setFromType(type); setFrom(options(type)[0]?.id || '') }
    else { setToType(type); setTo(options(type)[0]?.id || '') }
  }
  return <div className="modal small-modal"><Head title={initial?.id ? '编辑关系' : '建立关系'} onClose={onClose}/><form onSubmit={(event) => { event.preventDefault(); if (valid) onSave({ ...initial, fromType, from, toType, to, label: label.trim(), note: note.trim() }) }}>
    <div className="relation-endpoints"><div><label>起点类型<select aria-label="起点类型" value={fromType} onChange={(event) => changeType('from', event.target.value)}><option value="character">角色</option><option value="faction">阵营</option></select></label><label>起点<select aria-label="关系起点" value={validFrom ? from : ''} onChange={(event) => setFrom(event.target.value)}>{options(fromType).map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label></div><div><label>终点类型<select aria-label="终点类型" value={toType} onChange={(event) => changeType('to', event.target.value)}><option value="character">角色</option><option value="faction">阵营</option></select></label><label>终点<select aria-label="关系终点" value={validTo ? to : ''} onChange={(event) => setTo(event.target.value)}>{options(toType).map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label></div></div>
    <label className="field"><span>关系标签</span><input autoFocus value={label} onChange={(event) => setLabel(event.target.value)} placeholder="例如：师徒、旧友、宿敌" maxLength={30}/></label><label className="field"><span>关系备注</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="这段关系的重要细节……" rows={3}/></label>{fromType === toType && from === to && <p className="field-error">请选择两个不同的角色或阵营。</p>}
    <div className="modal-actions between">{initial?.id ? <button type="button" className="text-danger" onClick={() => onDelete(initial.id)}><Trash2 size={15}/> 删除关系</button> : <span/>}<div><button type="button" className="outline" onClick={onClose}>取消</button><button className="primary" disabled={!valid}>保存关系</button></div></div>
  </form></div>
}
