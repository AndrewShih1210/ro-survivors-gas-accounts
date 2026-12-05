# RO 訪客存檔資料庫設計

依遊戲的 localStorage 結構與結算程式整理。遊戲目前以瀏覽器 JSON 保存角色，以 RO 試算表「遊戲紀錄」保存上傳事件。附檔提供可執行的 SQLite 邏輯設計。

| 本機鍵名（省略角色或玩家範圍識別） | 資料層級 | 還原方式 |
|---|---|---|
| ro-survivors.characters.v1 | 玩家名下的角色陣列 | 依 id 還原角色，以 slot 排列。record 是角色累計，不含逐場明細。 |
| ro-survivors.account.v1 | 玩家共用物品與資源 | inventory 依 uid 還原物品實例。itemId 是物品種類，owner 對應角色 id。cards、materials、unlocks、kafra 保留在玩家層。 |
| ro-survivors.achievements.v1 | 玩家成就 | 保存 kills、totalKills、runs、wins、stages、promotions、jobs、maxLevel、maxJobLevel、perks、perksOff、seen、dyes 的原始資料。 |
| ro-survivors.pets.v1 | 玩家寵物 | 保留 pets 原始 JSON，以支援空集合及既有存檔。 |
| ro-survivors.run.v1. 加識別碼 | 進行中存檔 | 有進行中的存檔時，依完整鍵名還原。 |

物品的 owner 對應角色 id；裝備欄位的值對應 inventory 中的 uid。角色外觀含 gender、hair、hairColor、cloth；能力值含 str、agi、vit、int、dex、luk。空的 cards 集合與陣列應照原始型別保存。

角色累計只保留彙總結果，無法據此推算每一場的關卡、時間與結束原因。首次匯入時應作為歷史基準保存，不應生成事後推算的事件或將累計加總兩次。

還原順序為玩家、原始 JSON 文件、角色、角色累計、帳號資源、物品實例、裝備欄位。原始存檔鍵與完整 JSON 保存在 save_document，可容納舊版與未辨識欄位。只收遊戲進度文件；登入憑證不屬於存檔。新增量的場次事件以玩家及事件編號去重，再依場次串接三分鐘紀錄與結算。帳號工作表、遊戲紀錄工作表與本機存檔各有不同用途。訪客與註冊帳號可分別擁有角色，不以角色名稱猜測或合併帳號。
