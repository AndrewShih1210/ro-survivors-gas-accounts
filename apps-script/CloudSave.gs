const cloudParts_ = ['角色','裝備','背包','進度'];
const cloudKey_ = /^ro-survivors\.(?:(?:characters|account|achievements|pets|profile|cosmetics|difficulty)\.v1|(?:run|stages-seen)\.v1\.[\w-]{1,80})$/;

function cloudPlayer_(ticket) {
  const [name, expiry, sig] = String(ticket || '').split('.');
  const key = PropertiesService.getScriptProperties().getProperty('runSigningKey');
  return key && Number(expiry)>Date.now() && sig === signature_(name+'.'+expiry,key) ? name : '';
}

function saveTable_(book, name, headers) {
  const sheet = book.getSheetByName(name) || book.insertSheet(name);
  if (!sheet.getLastRow()) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function initializeCloud() {
  const book = SpreadsheetApp.openById(SHEET_ID);
  saveTable_(book,'存檔索引',['玩家','版本','儲存區','寫入編號','更新時間','原因']);
  for (const name of cloudParts_) saveTable_(book,'存檔_'+name,['玩家','儲存區','段號','JSON 分段']);
}

function splitSave_(docs) {
  const parts = [{},{},{},{}];
  for (const [k, text] of Object.entries(docs)) {
    if (!cloudKey_.test(k) || typeof text !== 'string') throw Error('Invalid save');
    const v = JSON.parse(text);
    if (k==='ro-survivors.characters.v1') {
      if (!Array.isArray(v)) throw Error('Invalid characters');
      parts[0][k] = v.map(({equipped,record,...character})=>character);
      parts[1].equipped = v.map(c=>c.equipped ?? null);
      parts[3].records = v.map(c=>c.record ?? null);
    } else if (k==='ro-survivors.account.v1') parts[2][k]=v;
    else parts[3][k]=v;
  }
  return parts;
}

function joinSave_(parts) {
  const chars=parts[0]['ro-survivors.characters.v1'];
  const {records,...progress}=parts[3];
  if (chars) chars.forEach((c,i)=>{
    if (parts[1].equipped[i]!==null) c.equipped=parts[1].equipped[i];
    if (records[i]!==null) c.record=records[i];
  });
  const docs={...parts[0],...parts[2],...progress};
  for (const key of Object.keys(docs)) docs[key]=JSON.stringify(docs[key]);
  return docs;
}

function playerRows_(sheet, player) {
  const n=sheet.getLastRow()-1;
  return n ? sheet.getRange(2,1,n,1).createTextFinder(player).matchEntireCell(true).findAll().map(r=>r.getRow()) : [];
}

function cloudRequest_(r) {
  const player=cloudPlayer_(r.ticket);
  if (!player) return {ok:false,code:'auth'};
  const writing=r.action==='saveCloud';
  if (writing && (!Number.isSafeInteger(r.version) || !/^[a-f0-9-]{36}$/.test(r.id) ||
      !r.docs || typeof r.docs!=='object' || JSON.stringify(r.docs).length>2000000)) return {ok:false,code:'invalid'};
  const parts=writing ? splitSave_(r.docs) : [];
  const lock=LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const book=SpreadsheetApp.openById(SHEET_ID);
    if (!book.getSheetByName('存檔索引')) initializeCloud();
    const index=book.getSheetByName('存檔索引');
    const row=playerRows_(index,player)[0];
    const head=row ? index.getRange(row,1,1,4).getValues()[0] : [player,0,1,''];
    const [,version,slot,lastId]=head;
    if (writing && lastId===r.id) return {ok:true,version};
    if (writing && version!==r.version) return {ok:false,code:'conflict',version};
    if (!writing && !version) return {ok:true,version:0,docs:null};
    const target=writing ? 1-slot : slot;
    for (let i=0;i<cloudParts_.length;i++) {
      const sheet=book.getSheetByName('存檔_'+cloudParts_[i]);
      const found=playerRows_(sheet,player).filter(n=>sheet.getRange(n,2).getValue()===target);
      if (writing) {
        const payload=JSON.stringify(parts[i]);
        const values=[];
        for(let j=0;j<payload.length;) {
          let end=Math.min(j+30000,payload.length);
          if (end<payload.length && /[\uD800-\uDBFF]/.test(payload[end-1])) end--;
          values.push([player,target,values.length,'json:'+payload.slice(j,end)]);
          j=end;
        }
        for(const n of found.sort((a,b)=>b-a)) sheet.deleteRow(n);
        const start=sheet.getLastRow()+1;
        sheet.getRange(start,1,values.length,1).setNumberFormat("@");
        sheet.getRange(start,1,values.length,4).setValues(values);
      } else {
        const pieces=found.map(n=>sheet.getRange(n,3,1,2).getValues()[0]).sort((a,b)=>a[0]-b[0]);
        parts.push(JSON.parse(pieces.map(p=>p[1].slice(5)).join('')));
      }
    }
    if (!writing) return {ok:true,version,docs:joinSave_(parts)};
    SpreadsheetApp.flush();
    const idx=row || index.getLastRow()+1;
    index.getRange(idx,1).setNumberFormat("@");
    index.getRange(idx,1,1,6).setValues([[player,version+1,target,r.id,new Date(),r.reason==='end'?'結算':'定期']]);
    SpreadsheetApp.flush();
    return {ok:true,version:version+1};
  } finally {lock.releaseLock();}
}
