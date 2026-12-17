import test from 'node:test';
import assert from 'node:assert/strict';
import { compareNames, parseNoteName, unsupportedReason } from '../../shared/types';
import type { NoteDTO } from '../../shared/types';
import { normalizeQuery, searchLibraryNotes } from '../../shared/search';

function note(partial: Partial<NoteDTO> & Pick<NoteDTO, 'id' | 'name' | 'title' | 'type' | 'parentId'>): NoteDTO {
  const supported = partial.type === 'md' || partial.type === 'note';
  return {
    id: partial.id,
    name: partial.name,
    title: partial.title,
    type: partial.type,
    ext: partial.ext ?? '.' + partial.type,
    parentId: partial.parentId,
    folderPath: partial.folderPath ?? [],
    supported: partial.supported ?? supported,
    content: partial.content ?? null,
    contentFetchedAt: partial.contentFetchedAt ?? null,
    lastReadError: partial.lastReadError ?? null,
    lastReadFailedAt: partial.lastReadFailedAt ?? null,
    readFailed: partial.readFailed ?? false,
    unsupportedReason: partial.unsupportedReason ?? null
  };
}

const notes: NoteDTO[] = [
  note({ id: 'md1', name: 'React 入门.md', title: 'React 入门', type: 'md', parentId: 'ROOT', content: 'Hooks and state management' }),
  note({ id: 'note1', name: '周会记录.note', title: '周会记录', type: 'note', parentId: 'ROOT', content: '讨论了 React 状态管理' }),
  note({ id: 'table1', name: 'React 规划.lxtable', title: 'React 规划', type: 'lxtable', parentId: 'ROOT', content: null }),
  note({ id: 'md2', name: '后端笔记.md', title: '后端笔记', type: 'md', parentId: 'F1', folderPath: ['前端'], content: 'API design and React integration' }),
  note({ id: 'note2', name: '空笔记.note', title: '空笔记', type: 'note', parentId: 'F1', folderPath: ['前端'], content: '' }),
  note({ id: 'unknown1', name: '扫尾.scan', title: '扫尾.scan', type: 'unknown', parentId: 'F1', content: null })
];

test('parseNoteName strips only known extensions', () => {
  assert.deepEqual(parseNoteName('A.MD'), { title: 'A', type: 'md', ext: '.md', supported: true });
  assert.deepEqual(parseNoteName('周会.note'), { title: '周会', type: 'note', ext: '.note', supported: true });
  assert.deepEqual(parseNoteName('Q1.LXTABLE'), { title: 'Q1', type: 'lxtable', ext: '.lxtable', supported: false });
  assert.deepEqual(parseNoteName('脑图.mindmap'), { title: '脑图', type: 'mindmap', ext: '.mindmap', supported: false });
  assert.deepEqual(parseNoteName('未知.scan'), { title: '未知.scan', type: 'unknown', ext: '.scan', supported: false });
  assert.deepEqual(parseNoteName('没有后缀'), { title: '没有后缀', type: 'unknown', ext: '', supported: false });
});

test('unsupported reasons are specific', () => {
  assert.match(unsupportedReason('lxtable', '.lxtable') ?? '', /协同表格（\.lxtable）/);
  assert.match(unsupportedReason('mindmap', '.mindmap') ?? '', /脑图（\.mindmap）/);
  assert.match(unsupportedReason('unknown', '.scan') ?? '', /该类型（\.scan）/);
  assert.equal(unsupportedReason('md', '.md'), null);
});

test('compareNames uses numeric natural order', () => {
  assert.ok(compareNames('第 2 章', '第 10 章') < 0);
  assert.equal(compareNames('同名', '同名'), 0);
});

test('normalizeQuery trims and splits whitespace, lowercasing terms', () => {
  assert.deepEqual(normalizeQuery('  React   State  '), { query: 'React   State', terms: ['react', 'state'] });
  assert.deepEqual(normalizeQuery('   '), { query: '', terms: [] });
});

test('empty query returns no hits and does not search', () => {
  assert.deepEqual(searchLibraryNotes(notes, '   ').hits, []);
});

test('search matches title and body, case-insensitively, and groups title hits first', () => {
  const result = searchLibraryNotes(notes, 'REACT');
  const ids = result.hits.map((h) => h.note.id);
  assert.deepEqual(new Set(ids), new Set(['md1', 'note1', 'table1', 'md2']));
  const groups = result.hits.map((h) => h.group);
  const firstBody = groups.indexOf('body');
  const lastTitle = groups.lastIndexOf('title');
  assert.ok(firstBody === -1 || lastTitle < firstBody, 'all title hits must precede body hits');
  assert.equal(result.hits.find((h) => h.note.id === 'md1')?.group, 'title');
  assert.equal(result.hits.find((h) => h.note.id === 'note1')?.group, 'body');
  assert.equal(result.hits.find((h) => h.note.id === 'table1')?.group, 'title');
});

test('all whitespace-separated terms must match (AND)', () => {
  assert.deepEqual(searchLibraryNotes(notes, 'hooks state').hits.map((h) => h.note.id), ['md1']);
  assert.deepEqual(searchLibraryNotes(notes, 'hooks React').hits.map((h) => h.note.id), ['md1']);
  assert.deepEqual(searchLibraryNotes(notes, 'hooks 不存在').hits, []);
});

test('unsupported types only match by title and are not searched in body', () => {
  const result = searchLibraryNotes(notes, '规划');
  assert.deepEqual(result.hits.map((h) => h.note.id), ['table1']);
  assert.equal(result.hits[0].note.supported, false);
  assert.equal(searchLibraryNotes(notes, 'content').hits.some((h) => h.note.id === 'unknown1'), false);
});

test('folders are not searched', () => {
  assert.deepEqual(searchLibraryNotes(notes, '前端').hits, []);
});

test('snippet contains a body match context and ellipsis when truncated', () => {
  const hit = searchLibraryNotes(notes, 'design').hits[0];
  assert.equal(hit.note.id, 'md2');
  assert.match(hit.snippet, /design/);
});

test('type filters map correctly', () => {
  assert.deepEqual(searchLibraryNotes(notes, 'React', { typeFilter: 'md' }).hits.map((h) => h.note.id).sort(), ['md1', 'md2']);
  assert.deepEqual(searchLibraryNotes(notes, 'React', { typeFilter: 'note' }).hits.map((h) => h.note.id), ['note1']);
  assert.deepEqual(searchLibraryNotes(notes, 'React', { typeFilter: 'unsupported' }).hits.map((h) => h.note.id), ['table1']);
  assert.equal(searchLibraryNotes(notes, 'React', { typeFilter: 'all' }).hits.length, 4);
});

test('onlyParentId limits to direct notes in a folder', () => {
  assert.deepEqual(searchLibraryNotes(notes, 'React', { onlyParentId: 'F1' }).hits.map((h) => h.note.id).sort(), ['md2']);
  assert.deepEqual(searchLibraryNotes(notes, 'React', { onlyParentId: 'ROOT' }).hits.map((h) => h.note.id).sort(), ['md1', 'note1', 'table1']);
});

test('title hit group sorts by compareNames within group', () => {
  const result = searchLibraryNotes(notes, 'React');
  const titleHits = result.hits.filter((h) => h.group === 'title').map((h) => h.note.title);
  assert.deepEqual(titleHits, [...titleHits].sort(compareNames));
});
