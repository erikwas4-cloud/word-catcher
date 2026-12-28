// Interface text: [English, Korean, Japanese]. Inside a language the app shows
// that language first with the English after it.
const T = {
  title: ['Words', '한국어', '日本語'],
  back: ['Back', '뒤로', '戻る'],
  save: ['Save', '저장', '保存'],
  word: ['Word', '단어', '単語'],
  meaning: ['Meaning', '뜻', '意味'],
  reading: ['Say it', '발음', '読み方'],
  group: ['Group', '그룹', 'グループ'],
  search: ['Search', '검색', '検索'],
  all: ['All', '전체', 'すべて'],
  unsorted: ['Unsorted', '미분류', '未分類'],
  suggest: ['Suggest groups', '그룹 추천', 'グループを提案'],
  thinking: ['Thinking…', '생각 중…', '考え中…'],
  needsNet: ['Needs internet', '인터넷 필요', 'ネット接続が必要'],
  later: ['Later', '나중에', 'あとで'],
  noMatch: ['No words match', '맞는 단어가 없어요', '一致する単語がありません'],
  empty: ['Words you save show up here', '저장한 단어가 여기에 나와요', '保存した単語がここに表示されます'],
  have: ['You already have this word', '이미 있는 단어예요', 'もう保存してある単語です'],
  open: ['Open', '열기', '開く'],
  saved: ['Saved', '저장됨', '保存しました'],
  full: ['Could not save: this device is out of storage', '저장 공간이 부족해요', '保存容量が足りません'],
  looksOther: ['Saved, but it looks like the other language', '일본어 같아요', '韓国語のようです'],
  move: ['Move it', '옮기기', '移動'],
  edit: ['Edit word', '단어 수정', '単語を編集'],
  cancel: ['Cancel', '취소', 'キャンセル'],
  delete: ['Delete', '삭제', '削除'],
  deleted: ['Deleted', '삭제됨', '削除しました'],
  undo: ['Undo', '실행 취소', '元に戻す'],
  review: ['Suggested groups', '추천 그룹', 'おすすめのグループ'],
  reviewHelp: ['Change any group, or untick a word to leave it unsorted. AI can get things wrong.',
    '그룹을 바꾸거나, 체크를 풀면 미분류로 남아요. AI는 틀릴 수 있어요.',
    'グループは変更できます。チェックを外すと未分類のままです。AIは間違えることがあります。'],
  apply: ['Apply', '적용', '適用'],
  sorted: ['Sorted', '정리됨', '整理しました'],
  noSuggest: ['Could not get suggestions', '추천을 가져오지 못했어요', '提案を取得できませんでした'],
  signInAgain: ['Please sign in again in Settings', '설정에서 다시 로그인하세요', '設定でもう一度ログインしてください'],
  settings: ['Settings', '설정', '設定'],
  signInHelp: ['Sign in with your My Workspace account to sync your devices and get group suggestions. Everything else works without it.',
    '로그인하면 기기 동기화와 그룹 추천을 쓸 수 있어요.', 'ログインすると、端末の同期とグループの提案が使えます。'],
  email: ['Email', '이메일', 'メール'],
  password: ['Password', '비밀번호', 'パスワード'],
  signIn: ['Sign in', '로그인', 'ログイン'],
  signOut: ['Sign out', '로그아웃', 'ログアウト'],
  syncNow: ['Sync now', '지금 동기화', '今すぐ同期'],
  backup: ['Backup', '백업', 'バックアップ'],
  export: ['Save backup file', '백업 파일 저장', 'バックアップを保存'],
  import: ['Load backup file', '백업 파일 불러오기', 'バックアップを読み込む'],
  close: ['Close', '닫기', '閉じる'],
}


export function t(key, lang) {
  const [en, ko, ja] = T[key]
  if (!lang) return en
  if (key === 'title') return lang === 'ko' ? `${ko} (Korean)` : `${ja} (Japanese)`
  return `${lang === 'ko' ? ko : ja} (${en})`
}
export function unsortedText(n, lang) {
  const own = lang === 'ko' ? `미분류 단어 ${n}개. AI가 그룹을 추천할 수 있어요.` : `未分類の単語が${n}個あります。AIがグループを提案できます。`
  return `${own} (${n} unsorted. AI can suggest groups, up to 30 at a time.)`
}
