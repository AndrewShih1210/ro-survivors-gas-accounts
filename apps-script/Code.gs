// Configure RO_SHEET_ID in the project's Script Properties before deploying.
const SHEET_ID = PropertiesService.getScriptProperties().getProperty('RO_SHEET_ID');

function doPost(e) {
  let result;
  try {
    const request = JSON.parse(e.postData.contents);
    if (["loadCloud","saveCloud"].includes(request.action)) result = cloudRequest_(request);
    else if (request.action === "guest") result = guestSession_(request);
    else if (request.action === "record") result = recordRun_(request);
    else result = account_(request);
  } catch (error) {
    result = {ok:false, message:'服務忙碌，請稍後重試。'};
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function account_(request) {
  const name = String(request.username || '').trim().toLowerCase();
  const pass = request.password;
  const fail = message => ({ok:false, message});
  if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(name) || typeof pass !== 'string' ||
      pass.length < 10 || bcrypt.truncates(pass) || !['register','login'].includes(request.action))
    return fail('帳號需為 3–32 個英數字、底線或連字號，首字須為英數字。密碼至少 10 字元、最多 72 位元組。');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const book = SpreadsheetApp.openById(SHEET_ID);
    let sheet = book.getSheetByName('Users');
    if (!sheet) {
      sheet = book.insertSheet('Users');
      sheet.appendRow(['帳號','bcrypt 密碼雜湊','註冊時間','最近登入','失敗次數','鎖定至']);
    }
    const count = sheet.getLastRow()-1;
    const hit = count && sheet.getRange(2,1,count,1).createTextFinder(name).matchEntireCell(true).findNext();
    const now = new Date();
    if (request.action === 'register') {
      if (hit) return fail('此帳號已被使用。');
      const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
      const salt = '$2b$12$' + bcrypt.encodeBase64(bytes.map(x => x & 255),16);
      const row = sheet.getLastRow()+1;
      sheet.getRange(row,1).setNumberFormat('@');
      sheet.getRange(row,1,1,6).setValues([[name,bcrypt.hashSync(pass,salt),now,now,0,'']]);
    } else {
      if (!hit) return fail('帳號或密碼錯誤。');
      const row = hit.getRow();
      const [,hash,,,errors,until] = sheet.getRange(row,1,1,6).getValues()[0];
      if (until && new Date(until)>now) return fail('請於 15 分鐘後重試。');
      if (!bcrypt.compareSync(pass,hash)) {
        const attempts = Number(errors)+1;
        sheet.getRange(row,5,1,2).setValues([[attempts>=5?0:attempts,attempts>=5?new Date(now.getTime()+900000):'']]);
        return fail('帳號或密碼錯誤。');
      }
      sheet.getRange(row,4,1,3).setValues([[now,0,'']]);
    }
    return {ok:true,ticket:issueTicket_(name)};
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function authorizeSheet() {
  const book = SpreadsheetApp.openById(SHEET_ID);
  console.log(book.getName());
}
