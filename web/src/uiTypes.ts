export type Selection = { kind: 'all' } | { kind: 'folder'; folderId: string };

export type DialogState =
  | { kind: 'none' }
  | { kind: 'settings' }
  | { kind: 'apiKey'; returnTo: 'settings' | null }
  | { kind: 'clear'; returnTo: 'settings' | null };

/** 弹窗内联错误：主提示 + 补充说明（如「Key 未被接受」）。 */
export interface KeySubmitError {
  message: string;
  detail?: string;
}
