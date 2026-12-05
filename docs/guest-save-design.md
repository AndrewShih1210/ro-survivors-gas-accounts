# RO 訪客存檔資料庫設計

依 2026-12-05 右側訪客遊戲的 localStorage 實際資料與遊戲結算程式重建。遊戲目前以瀏覽器 JSON 保存角色，以 RO 試算表「遊戲紀錄」保存上傳事件。附檔提供可執行的 SQLite 邏輯設計。

| 本機鍵名（省略角色或玩家範圍識別） | 資料層級 | 還原方式 |
|---|---|---|
| ro-survivors.characters.v1 | 玩家名下的角色陣列 | 依 id 還原角色，以 slot 排列。record 是角色累計，不含逐場明細。 |
| ro-survivors.account.v1 | 玩家共用物品與資源 | inventory 依 uid 還原物品實例。itemId 是物品種類，owner 對應角色 id。cards、materials、unlocks、kafra 保留在玩家層。 |
| ro-survivors.achievements.v1 | 玩家成就 | 保存 kills、totalKills、runs、wins、stages、promotions、jobs、maxLevel、maxJobLevel、perks、perksOff、seen、dyes 的原始資料。 |
| ro-survivors.pets.v1 | 玩家寵物 | 本次 pets 是空物件，保留原始 JSON，待取得非空樣本再拆欄位。 |
| ro-survivors.run.v1. 加識別碼 | 進行中存檔 | 程式中存在這個前綴。本次訪客抽查未見對應物件，不推定其內部欄位。 |

樣本有一名角色、兩件裝備。兩件物品的 owner 皆等於該角色 id，weapon、armor 兩個欄位的值皆對應 inventory 中的 uid。角色外觀含 gender、hair、hairColor、cloth；能力值含 str、agi、vit、int、dex、luk。空的 cards 集合與陣列應照原始型別保存。

角色累計為 1 場、0 勝、248 擊殺、65 秒，單場最高等級 22。只憑這些數字無法確認舊場次的關卡、發生時間、首領擊殺或結束原因。首次匯入時應作為歷史基準保存，不應生成事後推算的事件或將累計加總兩次。

還原順序為玩家、原始 JSON 文件、角色、角色累計、帳號資源、物品實例、裝備欄位。原始存檔鍵與完整 JSON 保存在 save_document，可容納舊版與未辨識欄位。只收遊戲進度文件；登入憑證不屬於存檔。新增量的場次事件以玩家及事件編號去重，再依場次串接三分鐘紀錄與結算。帳號工作表、遊戲紀錄工作表與本機存檔各有不同用途。訪客與註冊帳號可分別擁有角色，不以角色名稱猜測或合併帳號。
