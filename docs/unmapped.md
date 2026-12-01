# 未収録・名称補完・重複除外の一覧

自動生成: scripts/build-catalog.mjs（2026-12-01）

- 収録部品: 706（骨 202 / 軟骨 50 / 筋 408 / 腱・靱帯 30 / 眼球 16）
- 筋のグループ（部・頭をまとめて1つの筋として選択）: 29

## 触察で扱う主な構造のうち、公式OBJに見当たらないもの

- 尾骨（coccyx）

## Z-Anatomy（CC BY-SA 4.0）から追加した構造

出典: Z-Anatomy MuscularSystem100.fbx (https://github.com/LluisV/Z-Anatomy, CC BY-SA 4.0)

位置合わせ: 共通の筋 164 組を目印にアフィン変換＋局所補正。共通の筋の表面距離 中央値 1.4mm / 90% 4.3mm（アフィンのみでは 2.7mm / 8.3mm）

- 広背筋（Right latissimus dorsi）← Latissimus_dorsi_muscler
- 腹直筋（Right rectus abdominis）← Rectus_abdominis_muscler
- 内腹斜筋（Right internal oblique）← Internal_abdominal_oblique_muscler
- 腹横筋（Right transversus abdominis）← Transversus_abdominis_muscler
- 錐体筋（Right pyramidalis）← Pyramidalis_muscler
- 僧帽筋の下行部（Descending part of right trapezius）← Ascending_part_of_trapezius_muscler（名称は高さで判定）
- 僧帽筋の横行部（Transverse part of right trapezius）← Transverse_part_of_trapezius_muscler（名称は高さで判定）
- 僧帽筋の上行部（Ascending part of right trapezius）← Descending_part_of_trapezius_muscler（名称は高さで判定）
- 広背筋（Left latissimus dorsi）← Latissimus_dorsi_musclel
- 腹直筋（Left rectus abdominis）← Rectus_abdominis_musclel
- 内腹斜筋（Left internal oblique）← Internal_abdominal_oblique_musclel
- 腹横筋（Left transversus abdominis）← Transversus_abdominis_musclel
- 錐体筋（Left pyramidalis）← Pyramidalis_musclel
- 僧帽筋の下行部（Descending part of left trapezius）← Ascending_part_of_trapezius_musclel（名称は高さで判定）
- 僧帽筋の横行部（Transverse part of left trapezius）← Transverse_part_of_trapezius_musclel（名称は高さで判定）
- 僧帽筋の上行部（Ascending part of left trapezius）← Descending_part_of_trapezius_musclel（名称は高さで判定）
- 白線（Linea alba）← Linea_alba

僧帽筋の3部は、Z-Anatomy のオブジェクト名（Ascending/Descending）と公式対応表の和名がいずれも解剖学用語(TA)の定義（下行部＝上部線維、上行部＝下部線維）と食い違うため、各部の高さで上・中・下部を判定して TA の名称で表示しています。

Z-Anatomy 版で置き換えた BodyParts3D の部品:

- FMA33584 Transverse part of right trapezius（僧帽筋の横行部）
- FMA33585 Transverse part of left trapezius（僧帽筋の横行部）

## 日本語名を補完したもの（公式対応表に日本語名なし）

表示ラベルのみ解剖学用語の定訳で補完。モデルID・ファイル対応は公式のまま。アプリでは「名称補完」と表示。

| モデルID | 英語名（公式） | 補完名 | 規則 |
|---|---|---|---|
| FMA37464 | Abductor digiti minimi of left foot | 小趾外転筋 | 定訳辞書 |
| FMA37397 | Abductor digiti minimi of left hand | 小指外転筋 | 定訳辞書 |
| FMA37463 | Abductor digiti minimi of right foot | 小趾外転筋 | 定訳辞書 |
| FMA37396 | Abductor digiti minimi of right hand | 小指外転筋 | 定訳辞書 |
| FMA49148 | Check ligament of left medial rectus | 内側直筋制動靱帯 | 定訳辞書 |
| FMA49147 | Check ligament of right medial rectus | 内側直筋制動靱帯 | 定訳辞書 |
| FMA32651 | Distal phalanx of left big toe | 母趾の末節骨 | 指趾名＋指節骨 |
| FMA32657 | Distal phalanx of left fourth toe | 第4趾の末節骨 | 指趾名＋指節骨 |
| FMA23953 | Distal phalanx of left index finger | 示指の末節骨 | 指趾名＋指節骨 |
| FMA23959 | Distal phalanx of left little finger | 小指の末節骨 | 指趾名＋指節骨 |
| FMA32659 | Distal phalanx of left little toe | 小趾の末節骨 | 指趾名＋指節骨 |
| FMA23955 | Distal phalanx of left middle finger | 中指の末節骨 | 指趾名＋指節骨 |
| FMA23957 | Distal phalanx of left ring finger | 環指の末節骨 | 指趾名＋指節骨 |
| FMA32653 | Distal phalanx of left second toe | 第2趾の末節骨 | 指趾名＋指節骨 |
| FMA32655 | Distal phalanx of left third toe | 第3趾の末節骨 | 指趾名＋指節骨 |
| FMA23951 | Distal phalanx of left thumb | 母指の末節骨 | 指趾名＋指節骨 |
| FMA32650 | Distal phalanx of right big toe | 母趾の末節骨 | 指趾名＋指節骨 |
| FMA32656 | Distal phalanx of right fourth toe | 第4趾の末節骨 | 指趾名＋指節骨 |
| FMA24460 | Distal phalanx of right index finger | 示指の末節骨 | 指趾名＋指節骨 |
| FMA24463 | Distal phalanx of right little finger | 小指の末節骨 | 指趾名＋指節骨 |
| FMA32658 | Distal phalanx of right little toe | 小趾の末節骨 | 指趾名＋指節骨 |
| FMA24461 | Distal phalanx of right middle finger | 中指の末節骨 | 指趾名＋指節骨 |
| FMA24462 | Distal phalanx of right ring finger | 環指の末節骨 | 指趾名＋指節骨 |
| FMA32652 | Distal phalanx of right second toe | 第2趾の末節骨 | 指趾名＋指節骨 |
| FMA32654 | Distal phalanx of right third toe | 第3趾の末節骨 | 指趾名＋指節骨 |
| FMA24459 | Distal phalanx of right thumb | 母指の末節骨 | 指趾名＋指節骨 |
| FMA9991 | Eighth thoracic vertebra | 第8胸椎 | 序数＋椎骨 |
| FMA10059 | Eleventh thoracic vertebra | 第11胸椎 | 序数＋椎骨 |
| FMA12523 | Fifth cervical vertebra | 第5頸椎 | 序数＋椎骨 |
| FMA13076 | Fifth lumbar vertebra | 第5腰椎 | 序数＋椎骨 |
| FMA9922 | Fifth thoracic vertebra | 第5胸椎 | 序数＋椎骨 |
| FMA13072 | First lumbar vertebra | 第1腰椎 | 序数＋椎骨 |
| FMA37718 | First lumbrical of left foot | 足の第1虫様筋 | 序数＋虫様筋 |
| FMA37717 | First lumbrical of right foot | 足の第1虫様筋 | 序数＋虫様筋 |
| FMA37746 | First plantar interosseous of left foot | 第1底側骨間筋 | 序数＋底側骨間筋 |
| FMA37745 | First plantar interosseous of right foot | 第1底側骨間筋 | 序数＋底側骨間筋 |
| FMA9165 | First thoracic vertebra | 第1胸椎 | 序数＋椎骨 |
| FMA37472 | Flexor digiti minimi brevis of left foot | 短小趾屈筋 | 定訳辞書 |
| FMA37399 | Flexor digiti minimi brevis of left hand | 短小指屈筋 | 定訳辞書 |
| FMA37471 | Flexor digiti minimi brevis of right foot | 短小趾屈筋 | 定訳辞書 |
| FMA37398 | Flexor digiti minimi brevis of right hand | 短小指屈筋 | 定訳辞書 |
| FMA12522 | Fourth cervical vertebra | 第4頸椎 | 序数＋椎骨 |
| FMA13075 | Fourth lumbar vertebra | 第4腰椎 | 序数＋椎骨 |
| FMA37484 | Fourth lumbrical of left foot | 足の第4虫様筋 | 序数＋虫様筋 |
| FMA37483 | Fourth lumbrical of right foot | 足の第4虫様筋 | 序数＋虫様筋 |
| FMA9248 | Fourth thoracic vertebra | 第4胸椎 | 序数＋椎骨 |
| FMA46288 | Inferior oblique part of left longus colli | 頸長筋の下斜部 | 定訳辞書 |
| FMA25058 | Intervertebral disk of axis | 軸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13505 | Intervertebral disk of eighth thoracic vertebra | 第8胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13508 | Intervertebral disk of eleventh thoracic vertebra | 第11胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13898 | Intervertebral disk of fifth cervical vertebra | 第5頸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA16037 | Intervertebral disk of fifth lumbar vertebra | 第5腰椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13502 | Intervertebral disk of fifth thoracic vertebra | 第5胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA16033 | Intervertebral disk of first lumbar vertebra | 第1腰椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA10458 | Intervertebral disk of first thoracic vertebra | 第1胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13897 | Intervertebral disk of fourth cervical vertebra | 第4頸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA16036 | Intervertebral disk of fourth lumbar vertebra | 第4腰椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13501 | Intervertebral disk of fourth thoracic vertebra | 第4胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13506 | Intervertebral disk of ninth thoracic vertebra | 第9胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA16034 | Intervertebral disk of second lumbar vertebra | 第2腰椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13495 | Intervertebral disk of second thoracic vertebra | 第2胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13900 | Intervertebral disk of seventh cervical vertebra | 第7頸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13504 | Intervertebral disk of seventh thoracic vertebra | 第7胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13899 | Intervertebral disk of sixth cervical vertebra | 第6頸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13503 | Intervertebral disk of sixth thoracic vertebra | 第6胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13507 | Intervertebral disk of tenth thoracic vertebra | 第10胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13896 | Intervertebral disk of third cervical vertebra | 第3頸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA16035 | Intervertebral disk of third lumbar vertebra | 第3腰椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA13500 | Intervertebral disk of third thoracic vertebra | 第3胸椎の椎間円板 | 椎骨名＋椎間円板（公式語） |
| FMA22850 | Lateral lumbar intertransversarius | 腰外側横突間筋 | 定訳辞書 |
| FMA8310 | Left eighth rib | 第8肋骨 | 序数＋肋骨 |
| FMA8532 | Left eleventh rib | 第11肋骨 | 序数＋肋骨 |
| FMA8112 | Left fifth costal cartilage | 第5肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24473 | Left fifth metacarpal bone | 第5中手骨 | 序数＋中手骨/中足骨 |
| FMA24516 | Left fifth metatarsal bone | 第5中足骨 | 序数＋中手骨/中足骨 |
| FMA8093 | Left fifth rib | 第5肋骨 | 序数＋肋骨 |
| FMA8005 | Left first costal cartilage | 第1肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24465 | Left first metacarpal bone | 第1中手骨 | 序数＋中手骨/中足骨 |
| FMA24508 | Left first metatarsal bone | 第1中足骨 | 序数＋中手骨/中足骨 |
| FMA8167 | Left fourth costal cartilage | 第4肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24471 | Left fourth metacarpal bone | 第4中手骨 | 序数＋中手骨/中足骨 |
| FMA24514 | Left fourth metatarsal bone | 第4中足骨 | 序数＋中手骨/中足骨 |
| FMA8148 | Left fourth rib | 第4肋骨 | 序数＋肋骨 |
| FMA22743 | Left iliocostalis thoracis | 胸腸肋筋 | 定訳辞書 |
| FMA22891 | Left interspinalis thoracis | 胸棘間筋 | 定訳辞書 |
| FMA59513 | Left lateral nasal cartilage | 外側鼻軟骨 | 定訳辞書 |
| FMA59506 | Left major alar cartilage | 大鼻翼軟骨 | 定訳辞書 |
| FMA8391 | Left ninth rib | 第9肋骨 | 序数＋肋骨 |
| FMA8031 | Left second costal cartilage | 第2肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24467 | Left second metacarpal bone | 第2中手骨 | 序数＋中手骨/中足骨 |
| FMA24510 | Left second metatarsal bone | 第2中足骨 | 序数＋中手骨/中足骨 |
| FMA8275 | Left seventh costal cartilage | 第7肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA8256 | Left seventh rib | 第7肋骨 | 序数＋肋骨 |
| FMA8221 | Left sixth costal cartilage | 第6肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA8202 | Left sixth rib | 第6肋骨 | 序数＋肋骨 |
| FMA8472 | Left tenth rib | 第10肋骨 | 序数＋肋骨 |
| FMA8058 | Left third costal cartilage | 第3肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24469 | Left third metacarpal bone | 第3中手骨 | 序数＋中手骨/中足骨 |
| FMA24512 | Left third metatarsal bone | 第3中足骨 | 序数＋中手骨/中足骨 |
| FMA8039 | Left third rib | 第3肋骨 | 序数＋肋骨 |
| FMA8534 | Left twelfth rib | 第12肋骨 | 序数＋肋骨 |
| FMA22851 | Medial lumbar intertransversarius | 腰内側横突間筋 | 定訳辞書 |
| FMA32647 | Middle phalanx of left fourth toe | 第4趾の中節骨 | 指趾名＋指節骨 |
| FMA23938 | Middle phalanx of left index finger | 示指の中節骨 | 指趾名＋指節骨 |
| FMA23944 | Middle phalanx of left little finger | 小指の中節骨 | 指趾名＋指節骨 |
| FMA230988 | Middle phalanx of left little toe | 小趾の中節骨 | 指趾名＋指節骨 |
| FMA23940 | Middle phalanx of left middle finger | 中指の中節骨 | 指趾名＋指節骨 |
| FMA23942 | Middle phalanx of left ring finger | 環指の中節骨 | 指趾名＋指節骨 |
| FMA32643 | Middle phalanx of left second toe | 第2趾の中節骨 | 指趾名＋指節骨 |
| FMA32645 | Middle phalanx of left third toe | 第3趾の中節骨 | 指趾名＋指節骨 |
| FMA32646 | Middle phalanx of right fourth toe | 第4趾の中節骨 | 指趾名＋指節骨 |
| FMA24455 | Middle phalanx of right index finger | 示指の中節骨 | 指趾名＋指節骨 |
| FMA24458 | Middle phalanx of right little finger | 小指の中節骨 | 指趾名＋指節骨 |
| FMA230986 | Middle phalanx of right little toe | 小趾の中節骨 | 指趾名＋指節骨 |
| FMA24456 | Middle phalanx of right middle finger | 中指の中節骨 | 指趾名＋指節骨 |
| FMA24457 | Middle phalanx of right ring finger | 環指の中節骨 | 指趾名＋指節骨 |
| FMA32642 | Middle phalanx of right second toe | 第2趾の中節骨 | 指趾名＋指節骨 |
| FMA32644 | Middle phalanx of right third toe | 第3趾の中節骨 | 指趾名＋指節骨 |
| FMA10014 | Ninth thoracic vertebra | 第9胸椎 | 序数＋椎骨 |
| FMA43254 | Proximal phalanx of left big toe | 母趾の基節骨 | 指趾名＋指節骨 |
| FMA32639 | Proximal phalanx of left fourth toe | 第4趾の基節骨 | 指趾名＋指節骨 |
| FMA71915 | Proximal phalanx of left index finger | 示指の基節骨 | 指趾名＋指節骨 |
| FMA66791 | Proximal phalanx of left little finger | 小指の基節骨 | 指趾名＋指節骨 |
| FMA32641 | Proximal phalanx of left little toe | 小趾の基節骨 | 指趾名＋指節骨 |
| FMA71908 | Proximal phalanx of left middle finger | 中指の基節骨 | 指趾名＋指節骨 |
| FMA71916 | Proximal phalanx of left ring finger | 環指の基節骨 | 指趾名＋指節骨 |
| FMA32635 | Proximal phalanx of left second toe | 第2趾の基節骨 | 指趾名＋指節骨 |
| FMA32637 | Proximal phalanx of left third toe | 第3趾の基節骨 | 指趾名＋指節骨 |
| FMA65470 | Proximal phalanx of left thumb | 母指の基節骨 | 指趾名＋指節骨 |
| FMA43253 | Proximal phalanx of right big toe | 母趾の基節骨 | 指趾名＋指節骨 |
| FMA32638 | Proximal phalanx of right fourth toe | 第4趾の基節骨 | 指趾名＋指節骨 |
| FMA24451 | Proximal phalanx of right index finger | 示指の基節骨 | 指趾名＋指節骨 |
| FMA24454 | Proximal phalanx of right little finger | 小指の基節骨 | 指趾名＋指節骨 |
| FMA32640 | Proximal phalanx of right little toe | 小趾の基節骨 | 指趾名＋指節骨 |
| FMA24452 | Proximal phalanx of right middle finger | 中指の基節骨 | 指趾名＋指節骨 |
| FMA24453 | Proximal phalanx of right ring finger | 環指の基節骨 | 指趾名＋指節骨 |
| FMA32634 | Proximal phalanx of right second toe | 第2趾の基節骨 | 指趾名＋指節骨 |
| FMA32636 | Proximal phalanx of right third toe | 第3趾の基節骨 | 指趾名＋指節骨 |
| FMA24450 | Proximal phalanx of right thumb | 母指の基節骨 | 指趾名＋指節骨 |
| FMA8283 | Right eighth rib | 第8肋骨 | 序数＋肋骨 |
| FMA8531 | Right eleventh rib | 第11肋骨 | 序数＋肋骨 |
| FMA8070 | Right fifth costal cartilage | 第5肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24472 | Right fifth metacarpal bone | 第5中手骨 | 序数＋中手骨/中足骨 |
| FMA24515 | Right fifth metatarsal bone | 第5中足骨 | 序数＋中手骨/中足骨 |
| FMA8066 | Right fifth rib | 第5肋骨 | 序数＋肋骨 |
| FMA7875 | Right first costal cartilage | 第1肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24464 | Right first metacarpal bone | 第1中手骨 | 序数＋中手骨/中足骨 |
| FMA24507 | Right first metatarsal bone | 第1中足骨 | 序数＋中手骨/中足骨 |
| FMA7976 | Right fourth costal cartilage | 第4肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24470 | Right fourth metacarpal bone | 第4中手骨 | 序数＋中手骨/中足骨 |
| FMA24513 | Right fourth metatarsal bone | 第4中足骨 | 序数＋中手骨/中足骨 |
| FMA7957 | Right fourth rib | 第4肋骨 | 序数＋肋骨 |
| FMA22742 | Right iliocostalis thoracis | 胸腸肋筋 | 定訳辞書 |
| FMA22890 | Right interspinalis thoracis | 胸棘間筋 | 定訳辞書 |
| FMA59512 | Right lateral nasal cartilage | 外側鼻軟骨 | 定訳辞書 |
| FMA59505 | Right major alar cartilage | 大鼻翼軟骨 | 定訳辞書 |
| FMA8364 | Right ninth rib | 第9肋骨 | 序数＋肋骨 |
| FMA7886 | Right second costal cartilage | 第2肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24466 | Right second metacarpal bone | 第2中手骨 | 序数＋中手骨/中足骨 |
| FMA24509 | Right second metatarsal bone | 第2中足骨 | 序数＋中手骨/中足骨 |
| FMA8248 | Right seventh costal cartilage | 第7肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA8229 | Right seventh rib | 第7肋骨 | 序数＋肋骨 |
| FMA8194 | Right sixth costal cartilage | 第6肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA8175 | Right sixth rib | 第6肋骨 | 序数＋肋骨 |
| FMA8445 | Right tenth rib | 第10肋骨 | 序数＋肋骨 |
| FMA7913 | Right third costal cartilage | 第3肋軟骨 | 序数＋肋軟骨（公式語） |
| FMA24468 | Right third metacarpal bone | 第3中手骨 | 序数＋中手骨/中足骨 |
| FMA24511 | Right third metatarsal bone | 第3中足骨 | 序数＋中手骨/中足骨 |
| FMA7909 | Right third rib | 第3肋骨 | 序数＋肋骨 |
| FMA8533 | Right twelfth rib | 第12肋骨 | 序数＋肋骨 |
| FMA13073 | Second lumbar vertebra | 第2腰椎 | 序数＋椎骨 |
| FMA37720 | Second lumbrical of left foot | 足の第2虫様筋 | 序数＋虫様筋 |
| FMA37719 | Second lumbrical of right foot | 足の第2虫様筋 | 序数＋虫様筋 |
| FMA37744 | Second plantar interosseous of left foot | 第2底側骨間筋 | 序数＋底側骨間筋 |
| FMA37743 | Second plantar interosseous of right foot | 第2底側骨間筋 | 序数＋底側骨間筋 |
| FMA9187 | Second thoracic vertebra | 第2胸椎 | 序数＋椎骨 |
| FMA45098 | Sesamoid bone of left foot | 足の種子骨 | 定訳辞書 |
| FMA45097 | Sesamoid bone of right foot | 足の種子骨 | 定訳辞書 |
| FMA9968 | Seventh thoracic vertebra | 第7胸椎 | 序数＋椎骨 |
| FMA12524 | Sixth cervical vertebra | 第6頸椎 | 序数＋椎骨 |
| FMA9945 | Sixth thoracic vertebra | 第6胸椎 | 序数＋椎骨 |
| FMA46284 | Superior oblique part of left longus colli | 頸長筋の上斜部 | 定訳辞書 |
| FMA54159 | Tendon of right levator palpebrae superioris | 上眼瞼挙筋の腱 | 定訳辞書 |
| FMA10037 | Tenth thoracic vertebra | 第10胸椎 | 序数＋椎骨 |
| FMA12521 | Third cervical vertebra | 第3頸椎 | 序数＋椎骨 |
| FMA13074 | Third lumbar vertebra | 第3腰椎 | 序数＋椎骨 |
| FMA37486 | Third lumbrical of left foot | 足の第3虫様筋 | 序数＋虫様筋 |
| FMA37485 | Third lumbrical of right foot | 足の第3虫様筋 | 序数＋虫様筋 |
| FMA37742 | Third plantar interosseous of left foot | 第3底側骨間筋 | 序数＋底側骨間筋 |
| FMA37741 | Third plantar interosseous of right foot | 第3底側骨間筋 | 序数＋底側骨間筋 |
| FMA9209 | Third thoracic vertebra | 第3胸椎 | 序数＋椎骨 |
| FMA10081 | Twelfth thoracic vertebra | 第12胸椎 | 序数＋椎骨 |
| FMA46286 | Vertical intermediate part of left longus colli | 頸長筋の垂直部 | 定訳辞書 |

## 日本語名が確認できず英語名のまま表示するもの

- なし

## 重複のため除外したOBJ（同じ概念IDで外形がほぼ同一）

- FMA46444 Left coccygeus: FJ1449M を除外（FJ2542 を使用）
- FMA21930 External anal sphincter: FJ2548 を除外（FJ1450 を使用）
- FMA21930 External anal sphincter: FJ1450M を除外（FJ2543 を使用）
- FMA45859 Left iliococcygeus: FJ1453M を除外（FJ2544 を使用）
- FMA45855 Left pubococcygeus: FJ1457M を除外（FJ2545 を使用）
- FMA45857 Left puborectalis: FJ1458M を除外（FJ2546 を使用）
- FMA9615 Cricoid cartilage: FJ2769 を除外（FJ2440 を使用）
- FMA52749 Hyoid bone: FJ3201 を除外（FJ2772 を使用）

## 収録した腱・靱帯（公式OBJにあるもののみ）

- FMA49145 Check ligament of left lateral rectus（外側直筋制動靱帯）
- FMA49148 Check ligament of left medial rectus（内側直筋制動靱帯）
- FMA49144 Check ligament of right lateral rectus（外側直筋制動靱帯）
- FMA49147 Check ligament of right medial rectus（内側直筋制動靱帯）
- FMA40121 Flexor retinaculum of left wrist（屈筋支帯［手の］）
- FMA40120 Flexor retinaculum of right wrist（屈筋支帯［手の］）
- FMA55227 Hyo-epiglottic ligament（舌骨喉頭蓋靱帯）
- FMA264844 Left calcaneal tendon（踵骨腱）
- FMA58777 Left iliotibial tract（腸脛靱帯）
- FMA55141 Left lateral thyrohyoid ligament（外側甲状舌骨靱帯）
- FMA44250 Left long plantar ligament（長足底靱帯）
- FMA55620 Left pterygomandibular raphe（翼突下顎縫線）
- FMA72311 Left stylohyoid ligament（茎突舌骨靱帯）
- FMA55246 Left vocal ligament（声帯靱帯）
- FMA55237 Median cricothyroid ligament（正中輪状甲状靱帯）
- FMA55138 Median thyrohyoid ligament（正中甲状舌骨靱帯）
- FMA55077 Pharyngeal raphe（咽頭縫線）
- FMA258847 Right calcaneal tendon（踵骨腱）
- FMA58776 Right iliotibial tract（腸脛靱帯）
- FMA258850 Right intermediate tendon（中間腱）
- FMA55140 Right lateral thyrohyoid ligament（外側甲状舌骨靱帯）
- FMA44249 Right long plantar ligament（長足底靱帯）
- FMA55619 Right pterygomandibular raphe（翼突下顎縫線）
- FMA72309 Right stylohyoid ligament（茎突舌骨靱帯）
- FMA55245 Right vocal ligament（声帯靱帯）
- FMA54159 Tendon of right levator palpebrae superioris（上眼瞼挙筋の腱）
- FMA55230 Thyro-epiglottic ligament（甲状喉頭蓋靱帯）
- FMA49068 Trochlea of left superior oblique（上斜筋の滑車）
- FMA49067 Trochlea of right superior oblique（上斜筋の滑車）
- ZA-Linea_alba Linea alba（白線）

※ 筋の腱部分の多くは筋のOBJに含まれており、独立した腱・靱帯のOBJは上記のみ。

## OBJヘッダの Concept ID が空だったファイル（複合部品定義で対応づけ）

- FJ1450 → FMA21930 External anal sphincter（構成: FJ1450, FJ1450M, FJ2543, FJ2548）
- FJ1451 → FMA9756 External intercostal muscle（構成: FJ1451, FJ1451M）
- FJ1454 → FMA9758 Innermost intercostal muscle（構成: FJ1454, FJ1454M）
- FJ1455 → FMA9757 Internal intercostal muscle（構成: FJ1455, FJ1455M）
- FJ1465 → FMA46442 Tendinous arch of levator ani（構成: FJ1465, FJ1465M, FJ2552, FJ2553）
- FJ1525 → FMA23083 Thoracic rotator（構成: FJ1525, FJ1525M）
- FJ1543 → FMA77179 Spinalis（構成: FJ1543, FJ1543M, FJ1544, FJ1544M）
- FJ1547 → FMA22850 Lateral lumbar intertransversarius（構成: FJ1547, FJ1547M）
- FJ1548 → FMA22851 Medial lumbar intertransversarius（構成: FJ1548, FJ1548M）
- FJ1549 → FMA71442 Set of anterior cervical intertransversarii（構成: FJ1549, FJ1549M）
- FJ1550 → FMA71307 Set of interspinales lumborum（構成: FJ1550, FJ1550M）
- FJ1552 → FMA71309 Set of interspinales cervicis（構成: FJ1552, FJ1552M）
- FJ1553 → FMA71443 Set of posterior cervical intertransversarii（構成: FJ1553, FJ1553M）
- FJ1656 → FMA50544 Anterior inferior cerebellar artery（構成: FJ1656, FJ1656M）
- FJ1664 → FMA77439 Artery of central sulcus（構成: FJ1664, FJ1664M, FJ1665, FJ1665M）
- FJ1665 → FMA77439 Artery of central sulcus（構成: FJ1664, FJ1664M, FJ1665, FJ1665M）
- FJ1719 → FMA71502 Set of posterior temporal branches of lateral occipital artery（構成: FJ1719, FJ1719M）

## 公式名に左右が無く、メッシュが片側にしか無いもの

- なし

## 対応表に左右つきの骨・筋名があるが、IS-A版OBJに要素ファイルが無いもの

0 件（多くは上位概念・複合部品の名称）


## 反対側の断片を除いた部品（build-models）

左右の決まった部品で、正中から1.5cm以上反対側にだけある小さな離れた断片（全体の5%未満）を除いています。

- FMA37389 Left flexor pollicis brevis: 33 頂点
- FMA58299 Right choroid: 9 頂点
- FMA58239 Right cornea: 10 頂点
- FMA37388 Right flexor pollicis brevis: 33 頂点
- FMA45858 Right iliococcygeus: 25 頂点
- FMA45854 Right pubococcygeus: 40 頂点
- FMA45856 Right puborectalis: 83 頂点
- FMA46313 Right rectus capitis anterior: 6 頂点
- FMA58271 Right sclera: 6 頂点
- FMA8248 Right seventh costal cartilage: 3 頂点
- FMA13408 Right sternocleidomastoid: 18 頂点
- FMA13352 Right thyrohyoid: 15 頂点
- FMA58839 Suspensory ligament of right lens: 6 頂点
