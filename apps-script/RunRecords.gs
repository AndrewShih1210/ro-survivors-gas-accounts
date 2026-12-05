const runHeaders = ['紀錄編號','帳號','場次','上傳類型','關卡','遊戲秒數','等級','擊殺數','首領擊殺數','結果','事件時間','收件時間'];

function initializeUsers() {
  const book = SpreadsheetApp.openById(SHEET_ID);
  const users = book.getSheetByName('Users') || book.insertSheet('Users');
  if (!users.getLastRow()) users.appendRow(['帳號','bcrypt 密碼雜湊','註冊時間','最近登入','失敗次數','鎖定至']);
  runSheet_(book);
}

function runSheet_(book) {
  const sheet = book.getSheetByName('遊戲紀錄') || book.insertSheet('遊戲紀錄');
  if (!sheet.getLastRow()) sheet.appendRow(runHeaders);
  return sheet;
}

function signature_(value, secret) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(value, secret));
}

// Called under the account lock after successful authentication.
function issueTicket_(name) {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('runSigningKey');
  if (!key) {
    key = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('runSigningKey',key);
  }
  const value = name + '.' + (Date.now() + 7 * 86400000);
  return value + '.' + signature_(value,key);
}

function recordRun_(r) {
  const [name,expires,mac] = String(r.ticket || '').split('.');
  const key = PropertiesService.getScriptProperties().getProperty('runSigningKey');
  if (!key || !(Number(expires)>Date.now()) || mac !== signature_(name+'.'+expires,key))
    return {ok:false,message:'請重新登入以同步遊戲紀錄。'};
  const uuid = /^[a-f0-9-]{36}$/;
  if (!uuid.test(r.id) || !uuid.test(r.run) || !['periodic','end'].includes(r.kind) ||
      !['playing','win','loss','abandon'].includes(r.result) || !/^[a-zA-Z0-9_-]{1,80}$/.test(r.stage) ||
      ![r.seconds,r.level,r.kills,r.bosses,r.at].every(v=>Number.isSafeInteger(v) && v>=0) ||
      r.at > Date.now()+86400000) return {ok:false,message:'紀錄格式錯誤'};
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = runSheet_(SpreadsheetApp.openById(SHEET_ID));
    const id = name + '/' + r.id;
    const count = sheet.getLastRow()-1;
    if (!count || !sheet.getRange(2,1,count,1).createTextFinder(id).matchEntireCell(true).findNext()) {
      sheet.appendRow([id,name,r.run,r.kind==='end'?'結算':'每三分鐘',r.stage,r.seconds,r.level,r.kills,r.bosses,
        ({playing:'進行中',win:'勝利',loss:'落敗',abandon:'離場'})[r.result],new Date(r.at),new Date()]);
      SpreadsheetApp.flush();
    }
    return {ok:true};
  } finally {lock.releaseLock();}
}

function guestSession_(request) {
  if (!/^[a-f0-9]{64}$/.test(String(request.device || ''))) return {ok:false};
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,request.device);
  const guest = 'guest:' + digest.slice(0,12).map(b=>(b & 255).toString(16).padStart(2,'0')).join('');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {return {ok:true,ticket:issueTicket_(guest)};} finally {lock.releaseLock();}
}
