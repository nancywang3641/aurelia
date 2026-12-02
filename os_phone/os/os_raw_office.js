// ----------------------------------------------------------------
// [檔案] os_phone/os/os_raw_office.js
// 職責：「素顏企劃 RAW」的房間（辦公室、練習室、宿舍；進遊戲先看到辦公室）。
//   畫法：一張空房底圖＋每件落地家具去背一張，照 LAYOUTS 的座標拼（畫布 1536×1024）；圖是小人專案積木房間拍的（見 LAYOUTS 上面）。
//   點家具＝開單子，平常不標字，滑過或按下才亮、冒名字。
//   練習生在房間裡走：地板多邊形扣掉家具占地切成 16px 格子找路，走到座位／站位做一陣子事再換地方。
//   畫面那支（os_raw_agency_ui.js）用 create(host, opts) 掛上來；這支不碰規則、不存檔。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    const ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/';
    const CW = 1536, CH = 1024;
    // 房間＝小人專案的積木房間（辦公室三級、練習室、宿舍客廳／寢室／淋浴間），由本機 tmp/raw_blocks/bake.cjs 拍成「空房底圖＋每件家具一張＋前面矮牆一張」
    //   （素材 sound-files raw_agency_v1/blocks_v1/），座標、擋路、站坐位、入口都是腳本算的，別手改；要改房間請改積木再重拍。
    //   入口：notice／contacts／trainees／ledger／laptop／phone／out＝辦公室的單子；schedule＝練習室鏡子；room:bath／room:pick／room:common＝宿舍的門；place:office＝回辦公室。
    //   寢室五間共用 dorm_bed 這一份（人多了才開下一間，os_raw_agency_ui.js 的 dormRooms）。
    const LAYOUTS = {"1":{"dir":"blocks_v1/office1/","base":"base","stand":198,"standY":[[466.9,187.5],[817.5,206.5]],"seat":164,"clear":[20,14],"floor":[[265.2,837.8],[633.2,837.8],[620.2,975.7],[915.8,975.7],[902.8,837.8],[1270.8,837.8],[1130.6,439.4],[405.4,439.4]],"block":["sofa","boxes","boxes-small","water","filing","mirror","safe","desk","chair","laptop","phone"],"layers":[{"id":"sofa","f":"p_sofa","x":269,"y":505,"w":228,"h":284,"p":"f","dY":778.6,"fp":[[358.6,590.6],[293.5,778.6],[437.6,778.6],[482.9,590.6]],"clip":[[0,37.30985915492959],[100,37.30985915492959],[100,100],[0,100]]},{"id":"boxes","f":"p_boxes","x":388,"y":363,"w":118,"h":132,"p":"f","dY":484.2,"fp":[[411.4,443.7],[497.7,443.7],[487.1,484.2],[397.4,484.2]]},{"id":"boxes-small","f":"p_boxes-small","x":490,"y":399,"w":82,"h":94,"p":"f","dY":481.8,"fp":[[506.8,452.4],[563.6,452.4],[557.8,481.8],[499.4,481.8]]},{"id":"water","f":"p_water","x":894,"y":347,"w":60,"h":130,"p":"f","dY":465.8,"fp":[[903.2,443.7],[940.7,443.7],[944.4,465.8],[906,465.8]]},{"id":"filing","f":"p_filing","x":971,"y":348,"w":114,"h":152,"p":"f","dY":488.8,"fp":[[980,452.4],[1051.9,452.4],[1061.8,488.8],[987.4,488.8]],"entry":"trainees","label":"檔案櫃 · 練習生資料","hit":[971,348,114,152]},{"id":"mirror","f":"p_mirror","x":1092,"y":354,"w":81,"h":145,"p":"f","dY":490,"fp":[[1142.6,490],[1130.7,455.7],[1104.1,455.7],[1115.1,490]]},{"id":"safe","f":"p_safe","x":1055,"y":452,"w":98,"h":106,"p":"f","dY":545.9,"fp":[[1063.7,510.5],[1123.7,510.5],[1135.1,545.9],[1073.2,545.9]],"entry":"ledger","label":"保險箱 · 帳本","hit":[1055,452,98,106]},{"id":"desk","f":"p_desk","x":616,"y":532,"w":265,"h":168,"p":"f","dY":686.7,"fp":[[637.4,609.3],[863.8,609.3],[870,686.7],[628.9,686.7]]},{"id":"chair","f":"p_chair","x":706,"y":467,"w":90,"h":143,"p":"f","dY":597.7,"fp":[[718,556.4],[784.7,556.4],[785.3,597.7],[716.3,597.7]]},{"id":"laptop","f":"p_laptop","x":672,"y":551,"w":81,"h":43,"p":"f","fp":[[683.8,630],[750.3,630],[749.7,667.2],[681.3,667.2]],"entry":"laptop","label":"筆電 · 論壇與週報","hit":[672,551,81,43],"child":"desk","dY":686.7},{"id":"phone","f":"p_phone","x":788,"y":561,"w":60,"h":40,"p":"f","fp":[[794.9,645.2],[835.3,645.2],[836.6,670.4],[795.5,670.4]],"entry":"phone","label":"電話","hit":[788,561,60,40],"child":"desk","dY":686.7},{"id":"whiteboard","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[27.41,32.62],[38.67,32.62],[38.67,39.94],[27.41,39.94]],"entry":"notice","label":"白板 · 本週通告","hit":[421,334,173,75]},{"id":"corkboard","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.21,32.81],[53.52,32.81],[53.52,39.45],[44.21,39.45]],"entry":"contacts","label":"軟木板 · 聯絡簿","hit":[679,336,143,68]},{"id":"doormat","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.27,72.66],[55.73,72.66],[55.73,80.37],[44.27,80.37]],"entry":"out","label":"出門","hit":[680,744,176,79]},{"id":"lip","f":"lip","x":196,"y":802,"w":1144,"h":173,"p":"f","dY":871.6}],"spots":[{"id":"sofa-0","pose":"sit","x":414.4,"y":688.6,"view":"front","ap":[483.4,727.5],"at":[414.4,743.6],"cover":"sofa"},{"id":"sofa-1","pose":"sit","x":442.4,"y":587.2,"view":"front","ap":[505.4,625.5],"at":[442.4,642.2],"cover":"sofa"},{"id":"chair-sit","pose":"sit","x":750.3,"y":506.5,"view":"front","ap":[857,577.1],"at":[750.3,561.5]},{"id":"whiteboard-front","pose":"stand","x":531.6,"y":494.8,"view":"back","motion":"writing"},{"id":"corkboard-front","pose":"stand","x":827.1,"y":494.8,"view":"back"},{"id":"filing-front","pose":"stand","x":1038.3,"y":512.9,"view":"back"},{"id":"door","pose":"stand","x":768,"y":769.1,"view":"front"}],"fl":[[-2,0.5,273.9,771],[2,0.5,1262.1,771],[2,2.5,1155.6,477.2],[-2,2.5,380.4,477.2]]},"2":{"dir":"blocks_v1/office2/","base":"base","stand":198,"standY":[[466.9,187.5],[817.5,206.5]],"seat":164,"clear":[20,14],"floor":[[265.2,837.8],[633.2,837.8],[620.2,975.7],[915.8,975.7],[902.8,837.8],[1270.8,837.8],[1130.6,439.4],[405.4,439.4]],"block":["ctable","plant","filing","safe","water","desk","chair","laptop","phone","sofa"],"layers":[{"id":"ctable","f":"p_ctable","x":946,"y":648,"w":139,"h":131,"p":"f","dY":774.8,"fp":[[1074.1,727.5],[1049,696],[1003.8,683.4],[963.2,696],[949.8,727.5],[973,760.6],[1020.7,774.8],[1063.1,760.6]]},{"id":"plant","f":"p_plant","x":379,"y":379,"w":85,"h":107,"p":"f","dY":477.2,"fp":[[456.2,463.5],[452.3,454.1],[437.4,450.2],[420.1,454.1],[410.3,463.5],[413.8,473.2],[428.9,477.2],[446.6,473.2]]},{"id":"filing","f":"p_filing","x":435,"y":341,"w":114,"h":151,"p":"f","dY":480.7,"fp":[[469.2,444.8],[540.6,444.8],[532.8,480.7],[458.9,480.7]],"entry":"trainees","label":"檔案櫃 · 練習生資料","hit":[435,341,114,151]},{"id":"safe","f":"p_safe","x":450,"y":507,"w":99,"h":110,"p":"f","dY":604.9,"fp":[[476.3,565.8],[539.3,565.8],[531.5,604.9],[466.5,604.9]],"entry":"ledger","label":"保險箱 · 帳本","hit":[450,507,99,110]},{"id":"water","f":"p_water","x":1064,"y":347,"w":69,"h":130,"p":"f","dY":465.8,"fp":[[1072.1,443.7],[1109.6,443.7],[1116.9,465.8],[1078.6,465.8]]},{"id":"desk","f":"p_desk","x":616,"y":532,"w":265,"h":168,"p":"f","dY":686.7,"fp":[[637.4,609.3],[863.8,609.3],[870,686.7],[628.9,686.7]]},{"id":"chair","f":"p_chair","x":706,"y":453,"w":90,"h":157,"p":"f","dY":597.7,"fp":[[718,556.4],[784.7,556.4],[785.3,597.7],[716.3,597.7]]},{"id":"laptop","f":"p_laptop","x":672,"y":551,"w":81,"h":43,"p":"f","fp":[[683.8,630],[750.3,630],[749.7,667.2],[681.3,667.2]],"entry":"laptop","label":"筆電 · 論壇與週報","hit":[672,551,81,43],"child":"desk","dY":686.7},{"id":"phone","f":"p_phone","x":788,"y":561,"w":60,"h":40,"p":"f","fp":[[794.9,645.2],[835.3,645.2],[836.6,670.4],[795.5,670.4]],"entry":"phone","label":"電話","hit":[788,561,60,40],"child":"desk","dY":686.7},{"id":"sofa","f":"p_sofa","x":928,"y":492,"w":294,"h":190,"p":"f","dY":668.8,"fp":[[937.9,579.5],[1171.4,579.5],[1202.2,668.8],[950.8,668.8]],"clip":[[0,49.18947368421055],[100,49.18947368421055],[100,100],[0,100]]},{"id":"whiteboard","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[34.9,32.62],[45.9,32.62],[45.9,39.94],[34.9,39.94]],"entry":"notice","label":"白板 · 本週通告","hit":[536,334,169,75]},{"id":"corkboard","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[46.22,32.81],[55.53,32.81],[55.53,39.45],[46.22,39.45]],"entry":"contacts","label":"軟木板 · 聯絡簿","hit":[710,336,143,68]},{"id":"doormat","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.27,72.66],[55.73,72.66],[55.73,80.37],[44.27,80.37]],"entry":"out","label":"出門","hit":[680,744,176,79]},{"id":"lip","f":"lip","x":196,"y":802,"w":1144,"h":173,"p":"f","dY":871.6}],"spots":[{"id":"chair-sit","pose":"sit","x":750.3,"y":506.5,"view":"front","ap":[857,577.1],"at":[750.3,561.5]},{"id":"whiteboard-front","pose":"stand","x":531.6,"y":494.8,"view":"back","motion":"writing"},{"id":"corkboard-front","pose":"stand","x":827.1,"y":494.8,"view":"back"},{"id":"sofa-0","pose":"sit","x":1010.1,"y":561.7,"view":"front","ap":[1016.9,718.8],"at":[1010.1,616.7],"cover":"sofa"},{"id":"sofa-1","pose":"sit","x":1124.5,"y":561.7,"view":"front","ap":[1134.5,718.8],"at":[1124.5,616.7],"cover":"sofa"},{"id":"door","pose":"stand","x":768,"y":769.1,"view":"front"}],"fl":[[-2,0.5,273.9,771],[2,0.5,1262.1,771],[2,2.5,1155.6,477.2],[-2,2.5,380.4,477.2]]},"3":{"dir":"blocks_v1/office3/","base":"base","stand":189,"standY":[[454.6,176.7],[824,199.3]],"seat":157,"clear":[19,13],"floor":[[207.7,843.7],[637.9,843.7],[625.2,977.4],[910.8,977.4],[898.1,843.7],[1328.3,843.7],[1158,429.8],[378,429.8]],"block":["ctable","plant","plant-east","filing","safe","desk","chair","laptop","reception","phone","sofa"],"layers":[{"id":"ctable","f":"p_ctable","x":851,"y":708,"w":136,"h":134,"p":"f","dY":837.7,"fp":[[979.1,788.2],[956,755.3],[911.5,742.1],[870,755.3],[854.4,788.2],[875.4,822.8],[922.4,837.7],[966,822.8]]},{"id":"plant","f":"p_plant","x":352,"y":366,"w":80,"h":100,"p":"f","dY":457.6,"fp":[[424.6,445.5],[421.5,437.1],[407.9,433.6],[391.7,437.1],[382.2,445.5],[385,454],[398.8,457.6],[415.3,454]]},{"id":"plant-east","f":"p_plant-east","x":1160,"y":519,"w":88,"h":112,"p":"f","dY":623,"fp":[[1218.3,606.4],[1206.5,595],[1187.4,590.3],[1171.8,595],[1168.7,606.4],[1180.2,618.1],[1199.8,623],[1215.6,618.1]]},{"id":"filing","f":"p_filing","x":403,"y":337,"w":110,"h":142,"p":"f","dY":468,"fp":[[438.7,435.6],[505.2,435.6],[496.3,468],[427.5,468]],"entry":"trainees","label":"檔案櫃 · 練習生資料","hit":[403,337,110,142]},{"id":"safe","f":"p_safe","x":325,"y":566,"w":106,"h":110,"p":"f","dY":663.6,"fp":[[359.3,623],[422.2,623],[409.9,663.6],[344.7,663.6]],"entry":"ledger","label":"保險箱 · 帳本","hit":[325,566,106,110]},{"id":"desk","f":"p_desk","x":529,"y":508,"w":308,"h":163,"p":"f","dY":659.1,"fp":[[560,581.1],[822.5,581.1],[826.4,659.1],[545.3,659.1]]},{"id":"chair","f":"p_chair","x":650,"y":436,"w":85,"h":147,"p":"f","dY":570.8,"fp":[[663.7,533.8],[725.5,533.8],[724,570.8],[660,570.8]]},{"id":"laptop","f":"p_laptop","x":596,"y":525,"w":79,"h":39,"p":"f","fp":[[614,599.6],[675.6,599.6],[672.9,632.9],[609.4,632.9]],"entry":"laptop","label":"筆電 · 論壇與週報","hit":[596,525,79,39],"child":"desk","dY":659.1},{"id":"reception","f":"p_reception","x":960,"y":443,"w":262,"h":143,"p":"f","dY":574.7,"fp":[[968.8,523.2],[1179.2,523.2],[1199.5,574.7],[978.8,574.7]]},{"id":"phone","f":"p_phone","x":1124,"y":450,"w":53,"h":36,"p":"f","fp":[[1112.3,535],[1147.1,535],[1154.1,554.5],[1118.7,554.5]],"entry":"phone","label":"電話","hit":[1124,450,53,36],"child":"reception","dY":574.7},{"id":"sofa","f":"p_sofa","x":928,"y":560,"w":338,"h":184,"p":"f","dY":730.3,"fp":[[937.3,634.3],[1212.5,634.3],[1249.5,730.3],[951.4,730.3]],"clip":[[0,46.02173913043476],[100,46.02173913043476],[100,100],[0,100]]},{"id":"whiteboard","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[33.01,32.23],[43.29,32.23],[43.29,39.16],[33.01,39.16]],"entry":"notice","label":"白板 · 本週通告","hit":[507,330,158,71]},{"id":"corkboard","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[46.74,32.42],[55.4,32.42],[55.4,38.67],[46.74,38.67]],"entry":"contacts","label":"軟木板 · 聯絡簿","hit":[718,332,133,64]},{"id":"doormat","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.4,74.61],[55.6,74.61],[55.6,82.13],[44.4,82.13]],"entry":"out","label":"出門","hit":[682,764,172,77]},{"id":"lip","f":"lip","x":137,"y":809,"w":1262,"h":168,"p":"f","dY":876.4}],"spots":[{"id":"chair-sit","pose":"sit","x":690.2,"y":485.3,"view":"front","ap":[791.6,552.3],"at":[690.2,540.3]},{"id":"whiteboard-front","pose":"stand","x":528.5,"y":485,"view":"back","motion":"writing"},{"id":"corkboard-front","pose":"stand","x":823.3,"y":485,"view":"back"},{"id":"sofa-0","pose":"sit","x":1002.9,"y":622,"view":"front","ap":[1010.5,782.7],"at":[1002.9,677],"cover":"sofa"},{"id":"sofa-1","pose":"sit","x":1102.5,"y":622,"view":"front","ap":[1113.3,782.7],"at":[1102.5,677],"cover":"sofa"},{"id":"sofa-2","pose":"sit","x":1202,"y":622,"view":"front","ap":[1216,782.7],"at":[1202,677],"cover":"sofa"},{"id":"door","pose":"stand","x":768,"y":777.2,"view":"front"}],"fl":[[-2,0.5,291.5,779],[2,0.5,1244.5,779],[2,2.5,1140.5,496],[-2,2.5,395.5,496]]},"dorm_common":{"dir":"blocks_v1/dorm_common/","base":"base","stand":189,"standY":[[454.6,176.7],[824,199.3]],"seat":157,"clear":[19,13],"floor":[[232.7,843.7],[637.9,843.7],[625.2,977.4],[910.8,977.4],[898.1,843.7],[1303.3,843.7],[1140.6,429.8],[395.4,429.8]],"block":["3","4","5","6","7","8","9","10"],"layers":[{"id":"3","f":"p_3","x":807,"y":253,"w":132,"h":248,"p":"f","dY":485,"fp":[[820.4,433.6],[911.3,433.6],[919.1,485],[823.3,485]]},{"id":"4","f":"p_4","x":913,"y":343,"w":257,"h":153,"p":"f","dY":480.7,"fp":[[925.3,433.6],[1131.6,433.6],[1149.6,480.7],[933.1,480.7]]},{"id":"5","f":"p_5","x":298,"y":414,"w":198,"h":236,"p":"f","dY":640,"fp":[[375.4,494.8],[319.1,640],[442.5,640],[483.3,494.8]],"clip":[[0,40.28813559322033],[100,40.28813559322033],[100,100],[0,100]]},{"id":"6","f":"p_6","x":436,"y":606,"w":129,"h":119,"p":"f","dY":720.3,"fp":[[561.3,678.8],[549.8,651.1],[512.7,640],[470.8,651.1],[447,678.8],[456.4,707.8],[495,720.3],[539.2,707.8]]},{"id":"7","f":"p_7","x":1104,"y":425,"w":145,"h":254,"p":"f","dY":669.6,"fp":[[1228.3,669.6],[1178.5,541],[1116.2,541],[1158.5,669.6]]},{"id":"8","f":"p_8","x":855,"y":595,"w":147,"h":161,"p":"f","dY":750.7,"fp":[[989.9,702.4],[965.6,670.4],[919.2,657.6],[876,670.4],[859.9,702.4],[882,736.2],[931.1,750.7],[976.5,736.2]]},{"id":"9","f":"p_9","x":788,"y":591,"w":89,"h":146,"p":"f","dY":726.9,"fp":[[868.6,726.9],[864.7,678.8],[798.8,678.8],[800,726.9]],"clip":[[0,65.12328767123283],[100,65.12328767123283],[100,100],[0,100]]},{"id":"10","f":"p_10","x":971,"y":591,"w":103,"h":146,"p":"f","dY":726.9,"fp":[[979.1,678.8],[987.5,726.9],[1056.1,726.9],[1045,678.8]],"clip":[[0,65.12328767123283],[100,65.12328767123283],[100,100],[0,100]]},{"id":"1","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[34.7,20.51],[43.88,20.51],[43.88,42.87],[34.7,42.87]],"entry":"room:bath","label":"淋浴間","hit":[533,210,141,229]},{"id":"2","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.4,20.51],[52.73,20.51],[52.73,42.87],[44.4,42.87]],"entry":"room:pick","label":"寢室","hit":[682,210,128,229]},{"id":"11","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.4,74.8],[55.6,74.8],[55.6,82.32],[44.4,82.32]],"entry":"place:office","label":"回辦公室","hit":[682,766,172,77]},{"id":"lip","f":"lip","x":163,"y":809,"w":1210,"h":168,"p":"f","dY":876.4}],"spots":[{"id":"3-use","pose":"stand","x":802,"y":509.4,"view":"back","motion":"idle"},{"id":"4-chop","pose":"stand","x":1135.5,"y":502.6,"view":"back","motion":"writing"},{"id":"4-wash","pose":"stand","x":1047.4,"y":502.6,"view":"back","motion":"writing"},{"id":"5-0","pose":"sit","x":423,"y":564.4,"view":"front","ap":[482.3,601],"at":[423,619.4],"cover":"5"},{"id":"5-1","pose":"sit","x":447.9,"y":486.4,"view":"front","ap":[502.4,522.1],"at":[447.9,541.4],"cover":"5"},{"id":"9-0","pose":"sit","x":845.1,"y":663.4,"view":"front","ap":[839.8,742.1],"at":[845.1,718.4],"cover":"9"},{"id":"10-0","pose":"sit","x":1013.1,"y":663.4,"view":"front","ap":[1020.3,742.1],"at":[1013.1,718.4],"cover":"10"},{"id":"door","pose":"stand","x":768,"y":777.2,"view":"front"}],"fl":[[-2,0.5,291.5,779],[2,0.5,1244.5,779],[2,2.5,1140.5,496],[-2,2.5,395.5,496]]},"reh":{"dir":"blocks_v1/rehearsal/","base":"base","stand":189,"standY":[[454.6,176.7],[824,199.3]],"seat":157,"clear":[19,13],"floor":[[207.7,843.7],[637.9,843.7],[625.2,977.4],[910.8,977.4],[898.1,843.7],[1328.3,843.7],[1158,429.8],[378,429.8]],"block":["speakerL","speakerR","mic","case","water","bench"],"layers":[{"id":"speakerL","f":"p_speakerL","x":431,"y":368,"w":82,"h":105,"p":"f","dY":461.7,"fp":[[452.7,435.6],[505.2,435.6],[498,461.7],[444,461.7]]},{"id":"speakerR","f":"p_speakerR","x":1016,"y":368,"w":82,"h":105,"p":"f","dY":461.7,"fp":[[1023.8,435.6],[1076.3,435.6],[1084.8,461.7],[1030.8,461.7]]},{"id":"mic","f":"p_mic","x":358,"y":464,"w":91,"h":136,"p":"f","dY":587.7,"fp":[[381.7,549.5],[440.5,549.5],[428.8,587.7],[367.9,587.7]]},{"id":"case","f":"p_case","x":1040,"y":437,"w":139,"h":112,"p":"f","dY":537.4,"fp":[[1048,498.2],[1145.1,498.2],[1159.6,537.4],[1058.8,537.4]]},{"id":"water","f":"p_water","x":1148,"y":454,"w":78,"h":132,"p":"f","dY":574.7,"fp":[[1156.3,549.5],[1195.5,549.5],[1205.6,574.7],[1165.4,574.7]]},{"id":"bench","f":"p_bench","x":1039,"y":590,"w":209,"h":95,"p":"f","dY":672.7,"fp":[[1048.1,637.1],[1217.9,637.1],[1231.7,672.7],[1056.7,672.7]],"clip":[[0,56.189473684210526],[100,56.189473684210526],[100,100],[0,100]]},{"id":"mirror","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[32.62,33.69],[67.12,33.69],[67.12,42.29],[32.62,42.29]],"entry":"schedule","label":"鏡子 · 練舞","hit":[501,345,530,88]},{"id":"doormat","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.4,74.61],[55.6,74.61],[55.6,82.13],[44.4,82.13]],"entry":"place:office","label":"出門","hit":[682,764,172,77]},{"id":"lip","f":"lip","x":137,"y":809,"w":1262,"h":168,"p":"f","dY":876.4}],"spots":[{"id":"bench-0","pose":"sit","x":1123.1,"y":620.7,"view":"front","ap":[1113.7,704],"at":[1123.1,675.7],"cover":"bench"},{"id":"bench-1","pose":"sit","x":1206.1,"y":620.7,"view":"front","ap":[1194.5,704],"at":[1206.1,675.7],"cover":"bench"},{"id":"mirror-1","pose":"stand","x":592.7,"y":542.2,"view":"back","motion":"clap"},{"id":"mirror-2","pose":"stand","x":768,"y":542.2,"view":"back","motion":"clap"},{"id":"mirror-3","pose":"stand","x":943.3,"y":542.2,"view":"back","motion":"clap"},{"id":"floor-1","pose":"stand","x":659.5,"y":663.6,"view":"front","motion":"clap"},{"id":"floor-2","pose":"stand","x":899.1,"y":671.1,"view":"front","motion":"bump"},{"id":"mic","pose":"stand","x":473.8,"y":586.3,"view":"front","motion":"mic"},{"id":"water","pose":"stand","x":1086.9,"y":567,"view":"front","motion":"sip"},{"id":"door","pose":"stand","x":768,"y":777.2,"view":"front"}],"fl":[[-2,0.5,291.5,779],[2,0.5,1244.5,779],[2,2.5,1140.5,496],[-2,2.5,395.5,496]]},"dorm_bed":{"dir":"blocks_v1/dorm_bed/","base":"base","stand":192,"standY":[[458.5,180],[822,201.7]],"seat":159,"clear":[19,13],"floor":[[277.2,841.8],[636.4,841.8],[623.6,976.8],[912.4,976.8],[899.6,841.8],[1258.8,841.8],[1113.7,432.8],[422.3,432.8]],"block":["1","2","3","4","5","6","7"],"layers":[{"id":"1","f":"p_1","x":506,"y":346,"w":237,"h":295,"p":"f","dY":622.9,"fp":[[562.2,436.9],[726.8,436.9],[719,622.9],[523.1,622.9]],"clip":[[0,74.14915254237289],[100,74.14915254237289],[100,100],[0,100]]},{"id":"2","f":"p_2","x":718,"y":352,"w":82,"h":126,"p":"f","dY":463.8,"fp":[[732.2,436.9],[785.9,436.9],[786.4,463.8],[731.2,463.8]]},{"id":"3","f":"p_3","x":793,"y":346,"w":237,"h":295,"p":"f","dY":622.9,"fp":[[809.2,436.9],[973.8,436.9],[1012.9,622.9],[817,622.9]],"clip":[[0,74.14915254237289],[100,74.14915254237289],[100,100],[0,100]]},{"id":"4","f":"p_4","x":295,"y":553,"w":181,"h":210,"p":"f","dY":749.6,"fp":[[363.4,622.9],[319.4,749.6],[425.6,749.6],[459.2,622.9]]},{"id":"5","f":"p_5","x":436,"y":554,"w":100,"h":142,"p":"f","dY":686.2,"fp":[[459.7,637.4],[446.9,686.2],[514.3,686.2],[524.4,637.4]],"clip":[[0,62.9859154929577],[100,62.9859154929577],[100,100],[0,100]]},{"id":"6","f":"p_6","x":1062,"y":386,"w":223,"h":361,"p":"f","dY":732.3,"fp":[[1210.6,732.3],[1167.7,608.8],[1083.6,608.8],[1117.4,732.3]]},{"id":"7","f":"p_7","x":1097,"y":706,"w":148,"h":115,"p":"f","dY":812.2,"fp":[[1124.5,812.2],[1233.5,812.2],[1211.9,749.6],[1108,749.6]]},{"id":"8","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.34,74.51],[55.66,74.51],[55.66,82.13],[44.34,82.13]],"entry":"room:common","label":"回客廳","hit":[681,763,174,78]},{"id":"lip","f":"lip","x":210,"y":806,"w":1116,"h":171,"p":"f","dY":874.9}],"spots":[{"id":"1-bed","pose":"sit","x":618.5,"y":541.7,"view":"front","ap":[617,655.2],"at":[618.5,596.7],"cover":"1"},{"id":"3-bed","pose":"sit","x":917.5,"y":541.7,"view":"front","ap":[919,655.2],"at":[917.5,596.7],"cover":"3"},{"id":"5-0","pose":"sit","x":474.3,"y":620.4,"view":"front","ap":[474.5,712.1],"at":[474.3,675.4],"cover":"5"},{"id":"6-use","pose":"stand","x":1024.5,"y":667.4,"view":"side","motion":"idle","mirror":true},{"id":"door","pose":"stand","x":768,"y":774.7,"view":"front"}],"fl":[[-2,0.5,285.9,776.5],[2,0.5,1250.1,776.5],[2,2.5,1145.3,490],[-2,2.5,390.7,490]]},"dorm_bath":{"dir":"blocks_v1/dorm_bath/","base":"base","stand":205,"standY":[[476.1,195.5],[812.5,211.9]],"seat":170,"clear":[21,14],"floor":[[358.4,833.4],[629.7,833.4],[616.5,974.4],[919.5,974.4],[906.3,833.4],[1177.6,833.4],[1070.6,446.5],[465.4,446.5]],"block":["1","2","3","4"],"layers":[{"id":"1","f":"p_1","x":871,"y":177,"w":288,"h":398,"p":"f","dY":562.5,"fp":[[880.2,448.8],[1067.3,448.8],[1098.4,562.5],[891.9,562.5]]},{"id":"2","f":"p_2","x":428,"y":372,"w":174,"h":159,"p":"f","dY":521.7,"fp":[[463.9,473.7],[450.9,521.7],[581.1,521.7],[588.8,473.7]],"clip":[[0,67.98742138364781],[100,67.98742138364781],[100,100],[0,100]]},{"id":"3","f":"p_3","x":372,"y":375,"w":162,"h":286,"p":"f","dY":650.2,"fp":[[440.8,566.8],[418.4,650.2],[502.3,650.2],[519.4,566.8]]},{"id":"4","f":"p_4","x":1095,"y":546,"w":63,"h":136,"p":"f","dY":693.8,"fp":[[1139,693.8],[1116.5,612.4],[1093.9,612.4],[1114.9,693.8]]},{"id":"5","f":"@base","x":0,"y":0,"w":1536,"h":1024,"p":"w","occ":[[44.08,73.34],[55.92,73.34],[55.92,81.35],[44.08,81.35]],"entry":"room:common","label":"回客廳","hit":[677,751,182,82]},{"id":"lip","f":"lip","x":292,"y":796,"w":952,"h":178,"p":"f","dY":867.9}],"spots":[{"id":"1-bath","pose":"stand","x":940.4,"y":598.8,"view":"front","motion":"idle"},{"id":"2-0","pose":"sit","x":513.1,"y":455.5,"view":"front","ap":[609.7,497.2],"at":[513.1,510.5],"cover":"2"},{"id":"3-wash","pose":"stand","x":550.4,"y":641.3,"view":"side","motion":"idle"},{"id":"4-dry","pose":"stand","x":1057.4,"y":651.8,"view":"side","motion":"idle","mirror":true},{"id":"door","pose":"stand","x":768,"y":763,"view":"front"}],"fl":[[-2,0.5,260.6,764.9],[2,0.5,1275.4,764.9],[2,2.5,1166.9,462.9],[-2,2.5,369.1,462.9]]}};

    // 站在哪個位置做什麼：照衣櫥有的動作挑（背面寫字＝在白板上寫）；沒列的站位＝正面站著
    const POSE = {
        'whiteboard-front': { view: 'back', motion: 'writing' },
        'corkboard-front': { view: 'back', motion: 'idle' },
        'reception-front': { view: 'back', motion: 'idle' },
        'behind-desk': { view: 'front', motion: 'phone' },
        'desk-lean': { view: 'back', motion: 'idle' },
    };
    const SPEED = 120;        // 走路：畫布 px／秒
    const CELL = 16;          // 找路的格子
    const STAY = [7, 16];     // 每個地方待幾秒
    // 練習室跳舞：進房幾秒後第一次集合、跳完散開多久再集合、跳舞一秒烤幾張、人不滿 5 個時先站哪幾格（示範走位的順序：1 號是最前面中間）
    const SHOW_FIRST = 6, SHOW_GAP = [18, 32], DANCE_FPS = 8, SHOW_ORDER = [1, 0, 2, 3, 4];
    // 小人用衣櫥的 inner 自己框：衣櫥單位的框寬高、站著的人大約幾單位高（量過正面站著那格約 340）、
    //   坐著時屁股在框高的哪裡。桌椅是衣櫥「坐桌前」自帶的，坐沙發辦公椅要拿掉；影子坐著也拿掉
    const BOX_W = 360, BOX_H = 420, BODY_U = 340, HIP_AT = 0.8;
    const SIT_LIFT = 55;   // 交接包座位的 at 是坐姿圖的腳底；屁股在它上面這麼多（畫布 px），坐墊前緣才蓋得到腿
    const STRIP = '[data-mochi="chair"],[data-mochi="table"],[data-mochi="table-near"],[data-mochi="table-shadow"]';
    const STRIP_SIT = STRIP + ',[data-mochi="shadow"]';
    // 量一個人：正面／側面／背面站著的身體中心、腳底，正面坐著的屁股（照 lobby_ember.js 的 _measure，多量正面坐）
    function measure(c) {
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        sv.setAttribute('viewBox', '-400 -400 1200 1300');
        sv.setAttribute('width', '1200'); sv.setAttribute('height', '1300');
        sv.style.cssText = 'position:fixed;left:-13000px;top:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(sv);
        const one = (o) => {
            sv.innerHTML = c.inner(Object.assign({ t: 0, blink: 0 }, o));
            sv.querySelectorAll(STRIP_SIT).forEach(e => e.remove());
            const all = sv.getBBox(), sr = sv.getBoundingClientRect(), b = sv.querySelector('[data-mochi="body"]');
            const br = b ? b.getBoundingClientRect() : null;
            return { bottom: all.y + all.height, cx: br ? br.left - sr.left - 400 + br.width / 2 : all.x + all.width / 2, y1: br ? br.bottom - sr.top - 400 : all.y + all.height };
        };
        try {
            const f = one({ motion: 'idle', view: 'front' }), s = one({ motion: 'idle', view: 'side' }), k = one({ motion: 'idle', view: 'back' });
            const seat = one({ motion: 'sitTable', view: 'front' });
            return { ground: Math.max(f.bottom, s.bottom, k.bottom) + 2, cx: { front: f.cx, side: s.cx, back: k.cx }, sitCx: seat.cx, sitHip: seat.y1 };
        } catch (e) { return null; }
        finally { sv.remove(); }
    }
    const geos = new WeakMap();
    function geoOf(c) { if (!geos.has(c)) geos.set(c, measure(c)); return geos.get(c); }

    // ── 烤格子：每個人每種（動作、面向、坐站、表情）烤一圈 FRAMES 張 SVG 圖存成 blob 網址，畫面只換圖。
    //   12-01 量過：六個人每 0.12 秒現算重組要約 35ms（電腦一顆核心三成，手機會滿載卡死）；烤好之後換圖幾乎不花時間。
    //   一輪最多烤 BAKE_PER_TICK 張，剛進房間那幾秒慢慢烤完，不一次卡住。同一個衣櫥角色在每間房共用
    const FRAMES = 10, BAKE_PER_TICK = 2;
    const films = new WeakMap();   // 衣櫥角色 → Map(key → film)
    const bakeQueue = new Set();
    let bakeSv = null;
    //   q.fps：照拍子播的動作（跳舞）一圈 10 張太跳，改成一秒幾張（一圈長的就多烤幾張）
    function filmOf(c, G, q, expr) {
        let m = films.get(c);
        if (!m) { m = new Map(); films.set(c, m); }
        const key = q.motion + '|' + q.view + '|' + (q.seat ? 1 : 0) + '|' + expr;
        let f = m.get(key);
        if (!f) {
            let len = 2.4;
            try { const n = c.length && c.length({ motion: q.motion, view: q.view }); if (n > 0.2) len = n; } catch (e) {}
            if (q.len) len = q.len;
            const cx = q.seat ? G.sitCx : (G.cx[q.view] != null ? G.cx[q.view] : G.cx.front);
            const top = q.seat ? G.sitHip - BOX_H * HIP_AT : G.ground - BOX_H;
            const N = q.fps ? Math.max(FRAMES, Math.round(len * q.fps)) : FRAMES;
            f = { c, len, n: N, frames: new Array(N).fill(null), next: 0, motion: q.motion, view: q.view, seat: q.seat, expr,
                vb: [cx - BOX_W / 2, top, BOX_W, BOX_H].map(v => v.toFixed(1)).join(' ') };
            m.set(key, f);
        }
        return f;
    }
    function bakeOne(f, i) {
        if (!bakeSv) {
            bakeSv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            bakeSv.style.cssText = 'position:fixed;left:-13000px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none';
            document.body.appendChild(bakeSv);
        }
        const t = i / f.n * f.len;
        try { bakeSv.innerHTML = f.c.inner({ motion: f.motion, view: f.view, t, expr: f.expr, clock: t }); } catch (e) { f.frames[i] = ''; return; }
        bakeSv.querySelectorAll(f.seat || f.motion === 'walk' ? STRIP_SIT : STRIP).forEach(e => e.remove());
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' + f.vb + '" preserveAspectRatio="xMidYMax meet">' + bakeSv.innerHTML + '</svg>';
        f.frames[i] = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    }
    function bakeSome() {
        let n = BAKE_PER_TICK;
        for (const f of bakeQueue) {
            while (n > 0 && f.next < f.n) { if (f.frames[f.next] == null) { bakeOne(f, f.next); n--; } f.next++; }
            if (f.next >= f.n) bakeQueue.delete(f);
            if (n <= 0) break;
        }
    }

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const rnd = (a, b) => a + Math.random() * (b - a);

    // ── 幾何
    // 地板的公尺 (x, z) ↔ 畫面 (u, v)：LAYOUTS 的 fl 四點對照算成 homography（地板是平面，四點就定死）
    function homOf(fl) {
        if (!fl || fl.length < 4) return null;
        const A = [], b = [];
        fl.forEach(([x, z, u, v]) => {
            A.push([x, z, 1, 0, 0, 0, -u * x, -u * z]); b.push(u);
            A.push([0, 0, 0, x, z, 1, -v * x, -v * z]); b.push(v);
        });
        for (let i = 0; i < 8; i++) {   // 高斯消去
            let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
            [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
            for (let r = 0; r < 8; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c < 8; c++) A[r][c] -= k * A[i][c]; b[r] -= k * b[i]; }
        }
        const h = b.map((v, i) => v / A[i][i]).concat(1);
        const ap = (m, x, z) => { const w = m[6] * x + m[7] * z + m[8]; return [(m[0] * x + m[1] * z + m[2]) / w, (m[3] * x + m[4] * z + m[5]) / w]; };
        const [a, bb, c, d, e, f, g, hh, k] = h;   // 反過來那張＝3×3 反矩陣（伴隨矩陣，比例不用管）
        const inv = [e * k - f * hh, c * hh - bb * k, bb * f - c * e, f * g - d * k, a * k - c * g, c * d - a * f, d * hh - e * g, bb * g - a * hh, a * e - bb * d];
        return { toPx: (x, z) => ap(h, x, z), toM: (u, v) => ap(inv, u, v) };
    }
    function inPoly(x, y, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [xi, yi] = poly[i], [xj, yj] = poly[j];
            if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }
    // 腳底能不能站：地板裡面、離家具占地留一點邊（交接包的 clear）
    function makeGrid(L) {
        const cols = Math.ceil(CW / CELL), rows = Math.ceil(CH / CELL);
        const fps = L.layers.filter(l => l.fp && L.block.includes(l.id)).map(l => l.fp);
        const [cx, cy] = L.clear;
        const ok = (x, y) => {
            const pts = [[x, y], [x - cx, y], [x + cx, y], [x, y - cy], [x, y + cy]];
            if (!pts.every(p => inPoly(p[0], p[1], L.floor))) return false;
            return !fps.some(fp => pts.some(p => inPoly(p[0], p[1], fp)));
        };
        const free = new Uint8Array(cols * rows);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) free[r * cols + c] = ok(c * CELL + CELL / 2, r * CELL + CELL / 2) ? 1 : 0;
        return { cols, rows, free, ok };
    }
    const cellOf = (g, x, y) => [Math.max(0, Math.min(g.cols - 1, Math.floor(x / CELL))), Math.max(0, Math.min(g.rows - 1, Math.floor(y / CELL)))];
    const centerOf = (c, r) => [c * CELL + CELL / 2, r * CELL + CELL / 2];
    // 離 (x, y) 最近的能站格
    function nearestFree(g, x, y) {
        const [c0, r0] = cellOf(g, x, y);
        if (g.free[r0 * g.cols + c0]) return [c0, r0];
        for (let d = 1; d < 40; d++) {
            let best = null, bd = 1e9;
            for (let r = r0 - d; r <= r0 + d; r++) for (let c = c0 - d; c <= c0 + d; c++) {
                if (r < 0 || c < 0 || r >= g.rows || c >= g.cols) continue;
                if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== d || !g.free[r * g.cols + c]) continue;
                const [px, py] = centerOf(c, r), dd = (px - x) ** 2 + (py - y) ** 2;
                if (dd < bd) { bd = dd; best = [c, r]; }
            }
            if (best) return best;
        }
        return [c0, r0];
    }
    function lineFree(g, a, b) {
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
        for (let i = 1; i < n; i++) {
            const [c, r] = cellOf(g, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
            if (!g.free[r * g.cols + c]) return false;
        }
        return true;
    }
    // A*（八方向）＋拉直：回傳一串畫布座標，最後一點是終點本身
    function findPath(g, from, to) {
        const s = nearestFree(g, from[0], from[1]), t = nearestFree(g, to[0], to[1]);
        const id = (c, r) => r * g.cols + c, goal = id(t[0], t[1]);
        const gs = new Float32Array(g.cols * g.rows).fill(Infinity), came = new Int32Array(g.cols * g.rows).fill(-1);
        const open = [[0, id(s[0], s[1])]];
        gs[id(s[0], s[1])] = 0;
        const h = (k) => Math.hypot(k % g.cols - t[0], Math.floor(k / g.cols) - t[1]);
        while (open.length) {
            let bi = 0;
            for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
            const [, k] = open.splice(bi, 1)[0];
            if (k === goal) break;
            const c = k % g.cols, r = Math.floor(k / g.cols);
            for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
                if (!dr && !dc) continue;
                const nc = c + dc, nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
                const nk = id(nc, nr);
                if (!g.free[nk] || (dr && dc && (!g.free[id(c, nr)] || !g.free[id(nc, r)]))) continue;
                const ng = gs[k] + (dr && dc ? 1.414 : 1);
                if (ng < gs[nk]) { gs[nk] = ng; came[nk] = k; open.push([ng + h(nk), nk]); }
            }
        }
        if (came[goal] < 0 && goal !== id(s[0], s[1])) return [to.slice()];
        const cells = [];
        for (let k = goal; k >= 0; k = came[k]) { cells.unshift(centerOf(k % g.cols, Math.floor(k / g.cols))); if (k === id(s[0], s[1])) break; }
        cells.push(to.slice());
        const out = [];
        let a = from.slice();
        for (let i = 0; i < cells.length; i++) {
            if (i === cells.length - 1 || !lineFree(g, a, cells[i + 1])) { out.push(cells[i]); a = cells[i]; }
        }
        return out;
    }

    // ── 掛一間辦公室
    //   opts: { level, charOf(member) → Promise<衣櫥角色>, exprOf(member), onEntry(entry) }
    function create(host, opts) {
        let L = null, level = 0, grid = null, alive = true;
        const box = document.createElement('div');
        box.className = 'rawo';
        box.innerHTML = '<div class="rawo-pan" tabindex="0" role="region" aria-label="辦公室，可以左右拖著看"><div class="rawo-scene"></div></div><div class="rawo-track" hidden><span></span></div>';
        host.appendChild(box);
        const pan = box.querySelector('.rawo-pan'), scene = box.querySelector('.rawo-scene'), track = box.querySelector('.rawo-track');
        const tip = document.createElement('span');
        tip.className = 'rawo-tip'; tip.hidden = true; tip.setAttribute('aria-hidden', 'true');
        const pieces = new Map();      // 家具 id → <img>
        const people = new Map();      // 練習生 id → 狀態
        let panMode = false, firstFit = true, curSrc = (f) => f;
        let hom = null, show = null, nextShow = 0;

        const pct = (v, of) => (v / of * 100) + '%';
        function place(el, x, y, w, h, z) {
            el.style.left = pct(x, CW); el.style.top = pct(y, CH); el.style.width = pct(w, CW); el.style.height = pct(h, CH);
            if (z != null) el.style.zIndex = String(z);
        }
        // p：w＝牆上（在所有人後面）、f＝落地（照 dY 跟人排前後）、top＝打光（積木房間那張，蓋在人上面、按鈕下面）
        const zOf = (l) => l.p === 'top' ? 6500 : l.p === 'w' ? 3 : l.p === 'f' && !l.dY ? 2 : 10 + Math.round((l.dY || 0) * 3) + (l.child ? 1 : 0);

        function light(l) {
            unlight();
            const im = pieces.get(l.id);
            if (im) im.classList.add('is-lit');
            tip.textContent = l.label;
            tip.style.left = pct(l.x + l.w / 2, CW);
            tip.style.top = pct(Math.max(l.y - 4, 60), CH);
            tip.hidden = false;
        }
        function unlight() { pieces.forEach(im => im.classList.remove('is-lit')); tip.hidden = true; }

        function build(n) {
            level = n; L = LAYOUTS[n];
            hom = homOf(L.fl); show = null; nextShow = performance.now() / 1000 + SHOW_FIRST;
            const dir = (L.art || ART) + (L.dir || ('office_l' + n + '/'));   // L.art＝測試時換成本機那份
            const srcOf = (f) => dir + (f === '@base' ? (L.base || 'base') : f) + '.webp';
            grid = makeGrid(L);
            scene.innerHTML = '';
            pieces.clear();
            const base = new Image();
            base.className = 'rawo-base'; base.alt = ''; base.draggable = false; base.decoding = 'async';
            base.src = srcOf('@base');
            curSrc = srcOf;
            scene.appendChild(base);
            L.layers.forEach(l => {
                const im = new Image();
                im.className = 'rawo-piece'; im.alt = ''; im.draggable = false; im.decoding = 'async';
                im.src = srcOf(l.f);
                place(im, l.x, l.y, l.w, l.h, zOf(l));
                if (l.rot) im.style.transform = `rotate(${l.rot}deg)`;
                // 整張底圖裁一塊（宿舍的家具、門）：只露出那一塊，前後照它的 dY 排
                if (l.occ) { im.classList.add('is-occ'); im.style.clipPath = 'polygon(' + l.occ.map(([x, y]) => x + '% ' + y + '%').join(',') + ')'; }
                scene.appendChild(im);
                pieces.set(l.id, im);
                if (!l.entry) return;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'rawo-hot';
                b.dataset.officeEntry = l.entry;
                b.setAttribute('aria-label', l.label);
                place(b, l.hit[0], l.hit[1], l.hit[2], l.hit[3], 7000);
                b.addEventListener('pointerenter', () => light(l));
                b.addEventListener('pointerdown', () => light(l));
                b.addEventListener('pointerleave', unlight);
                b.addEventListener('pointercancel', unlight);
                b.addEventListener('focus', () => light(l));
                b.addEventListener('blur', unlight);
                b.addEventListener('click', () => { unlight(); if (opts.onEntry) opts.onEntry(l.entry); });
                scene.appendChild(b);
            });
            scene.appendChild(tip);
            // 換了一間：人全部重新進場
            people.forEach(p => { p.el.remove(); if (p.front) p.front.remove(); });
            const keep = Array.from(people.values()).map(p => p.m);
            people.clear();
            keep.forEach(m => addPerson(m, true));
            firstFit = true;
            fit();
        }

        // 大小：橫的放得下就整間放進來；直的（手機）照高度放大、左右拖著看
        function fit() {
            const w0 = box.clientWidth, h0 = box.clientHeight;
            if (!w0 || !h0) return;
            let w, h;
            panMode = w0 / h0 < 1.05;
            if (w0 / h0 >= 1.5) { h = h0; w = h * 1.5; }
            else if (!panMode) { w = w0; h = w / 1.5; }
            else { h = h0; w = h * 1.5; if (w > w0 * 2.4) { w = w0 * 2.4; h = w / 1.5; } }
            scene.style.width = Math.round(w) + 'px';
            scene.style.height = Math.round(h) + 'px';
            box.classList.toggle('is-pan', panMode);
            track.hidden = !panMode;
            if (panMode && firstFit) pan.scrollLeft = Math.max(0, (w - w0) * 0.4);
            firstFit = false;
            syncTrack();
        }
        function syncTrack() {
            if (!panMode) return;
            const total = pan.scrollWidth || 1, s = track.firstChild;
            s.style.width = Math.min(100, pan.clientWidth / total * 100) + '%';
            s.style.left = (pan.scrollLeft / total * 100) + '%';
        }
        pan.addEventListener('scroll', syncTrack, { passive: true });
        pan.addEventListener('keydown', (e) => {
            if (e.target !== pan || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
            e.preventDefault();
            pan.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * 90, behavior: 'smooth' });
        });
        const ro = new ResizeObserver(() => fit());
        ro.observe(box);

        // ── 人
        function spotFree(id) { for (const p of people.values()) if (p.spot && p.spot.id === id) return false; return true; }
        function pickNext(p) {
            const tired = p.m.sta < 40;
            const open = L.spots.filter(s => s.id !== 'door' && spotFree(s.id) && (!p.spot || s.id !== p.spot.id));
            const seats = open.filter(s => s.pose === 'sit');
            if (tired && seats.length && Math.random() < 0.75) return seats[Math.floor(Math.random() * seats.length)];
            if (open.length && Math.random() < 0.72) return open[Math.floor(Math.random() * open.length)];
            // 在地板上隨便晃一個點
            for (let i = 0; i < 30; i++) {
                const c = Math.floor(Math.random() * grid.cols), r = Math.floor(Math.random() * grid.rows);
                if (grid.free[r * grid.cols + c]) { const [x, y] = centerOf(c, r); return { id: 'roam', pose: 'stand', x, y, view: 'front', roam: true }; }
            }
            return null;
        }
        function goTo(p, spot, now) {
            p.spot = spot;
            const target = spot.ap || [spot.x, spot.y];
            p.path = findPath(grid, [p.x, p.y], target);
            if (spot.ap && spot.pose !== 'sit') p.path.push([spot.x, spot.y]);
            p.mode = 'walk'; p.t0 = now;
            if (p.front) { p.front.remove(); p.front = null; }
        }
        function settle(p, now) {
            const s = p.spot;
            p.mode = 'stay'; p.t0 = now; p.until = now + rnd(STAY[0], STAY[1]) * (s && s.pose === 'sit' ? 1.6 : 1);
            if (s && s.pose === 'sit') { const a = s.at || [s.x, s.y]; p.x = a[0]; p.y = a[1]; addFront(p, s); }
            else if (s && !s.roam) { p.x = s.x; p.y = s.y; }
        }
        // 坐下：椅子／沙發前緣裁一塊蓋在人前面（交接包的 frontClip）
        function addFront(p, s) {
            const l = s.cover && L.layers.find(x => x.id === s.cover);
            if (!l || !l.clip) return;
            const im = new Image();
            im.className = 'rawo-piece rawo-front'; im.alt = ''; im.draggable = false;
            im.src = curSrc(l.f);
            place(im, l.x, l.y, l.w, l.h, zOf(l) + 2);
            im.style.clipPath = 'polygon(' + l.clip.map(([x, y]) => x + '% ' + y + '%').join(',') + ')';
            scene.appendChild(im);
            p.front = im;
        }
        function addPerson(m, scatter) {
            const el = document.createElement('div');
            el.className = 'rawo-doll';
            el.innerHTML = `<div class="rawo-doll-fb">${esc(String(m.name || '').slice(-1))}</div><span class="rawo-name">${esc(m.name)}</span>`;
            scene.appendChild(el);
            const door = L.spots.find(s => s.id === 'door') || { x: CW / 2, y: 800 };
            const p = { m, el, c: null, look: null, x: door.x, y: door.y, path: [], mode: 'stay', t0: 0, until: 0, spot: null, view: 'front', mirror: false, front: null, ph: Math.random() * 3 };
            people.set(m.id, p);
            const now = performance.now() / 1000;
            const s = pickNext(p);
            if (s && scatter) { p.spot = s; const a = s.ap || [s.x, s.y]; p.x = a[0]; p.y = a[1]; settle(p, now); p.until = now + rnd(2, STAY[1]); }
            else if (s) goTo(p, s, now);
            return p;
        }
        // 畫面那支每次存檔變動叫一次：人數、長相照最新的
        let synced = false;
        function sync(members, selId) {
            if (!alive || !L) return;
            const scatter = !synced;   // 第一次打開：大家已經在房間裡各做各的；之後新簽的人從門口走進來
            synced = true;
            const keep = new Set(members.map(m => m.id));
            people.forEach((p, id) => { if (!keep.has(id)) { p.el.remove(); if (p.front) p.front.remove(); people.delete(id); } });
            members.forEach(m => {
                let p = people.get(m.id);
                if (!p) p = addPerson(m, scatter);
                p.m = m;
                p.el.classList.toggle('is-sel', m.id === selId);
                if (p.look !== m.look) {
                    p.look = m.look; p.c = null;
                    if (opts.charOf) opts.charOf(m).then(c => { if (c && people.get(m.id) === p && p.look === m.look) { p.geo = geoOf(c); p.c = c; } });
                }
            });
        }
        // ── 練習室：大家一起照走位檔跳（小人專案的 DANCE_SHOW＋示範走位：V 字→一橫排→倒 V…）
        //   精神夠的前 5 位上場；人不滿 5 個就照 SHOW_ORDER 先排前面中間那幾格。跳完一整串散開自由活動，過一陣子再集合。
        function startShow(now) {
            const MV = win.OS_RAW_MOVES;
            if (!MV || !MV.DANCE_SHOW || !hom) return;
            const crew = Array.from(people.values()).filter(p => p.c && p.m.sta >= 40).slice(0, 5);
            if (!crew.length) return;
            const n = crew.length, pick = SHOW_ORDER.slice(0, n);
            const D = MV.DEMO_SHOW;
            const plan0 = { bpm: D.bpm, loop: D.loop, steps: D.steps.map(s => {
                const o = Object.assign({}, s, { to: pick.map(j => s.to[j]) });
                if (s.center != null) { const k = pick.indexOf(s.center); if (k >= 0) o.center = k; else delete o.center; }
                return o;
            }) };
            crew.forEach(p => {
                if (p.mode === 'stay' && p.spot && p.spot.pose === 'sit' && p.spot.ap) { p.x = p.spot.ap[0]; p.y = p.spot.ap[1]; }
                if (p.front) { p.front.remove(); p.front = null; }
                p.mode = 'dance'; p.path = []; p.spot = null;
            });
            const from = crew.map(p => hom.toM(p.x, p.y));
            show = { plan: MV.DANCE_SHOW.build(plan0, from), t0: now, crew };
            show.end = MV.DANCE_SHOW.length(show.plan);
        }
        function endShow(now) {
            if (!show) return;
            show.crew.forEach(p => {
                if (!people.has(p.m.id) || p.mode !== 'dance') return;
                p.dq = null; p.mode = 'stay'; p.spot = { id: 'roam', pose: 'stand', x: p.x, y: p.y, view: 'front', roam: true };
                p.until = now + rnd(1, 4);
            });
            show = null; nextShow = now + rnd(SHOW_GAP[0], SHOW_GAP[1]);
        }
        function showTick(now) {
            if (level !== 'reh') return;
            if (!show) { if (now >= nextShow) { startShow(now); if (!show) nextShow = now + 5; } return; }
            const MV = win.OS_RAW_MOVES, beat = (now - show.t0) * show.plan.bpm / 60;
            if (beat >= show.end) { endShow(now); return; }
            show.crew.forEach((p, i) => {
                if (!people.has(p.m.id) || !p.c) return;
                const q = MV.DANCE_SHOW.pose(show.plan, beat, i);
                const [u, v] = hom.toPx(q.x, q.z);
                p.x = u; p.y = v;
                if (q.mode === 'dance' || q.mode === 'step') {
                    const key = q.mode === 'dance' ? MV.installAction(p.c, q.motion, {}) : MV.DANCE_SHOW.stepMotion(p.c, q.motion);
                    const A = MV.ACTIONS[q.motion];
                    p.dq = { view: 'front', motion: key, mirror: false, seat: false, t: q.at, len: A.len, fps: DANCE_FPS };
                } else if (q.mode === 'walk') {
                    const [u2, v2] = hom.toPx(q.x + q.dir[0] * 0.1, q.z + q.dir[1] * 0.1), dx = u2 - u, dy = v2 - v;
                    const view = Math.abs(dx) * 0.8 >= Math.abs(dy) ? 'side' : dy < 0 ? 'back' : 'front';
                    p.dq = { view, motion: 'walk', mirror: view === 'side' && dx > 0, seat: false, t: q.walkT };
                } else p.dq = { view: 'front', motion: 'idle', mirror: false, seat: false };
            });
        }
        function step(p, now, dt) {
            if (p.mode === 'dance') return;
            if (p.mode === 'stay') {
                if (now >= p.until) { const s = pickNext(p); if (s) goTo(p, s, now); else p.until = now + 3; }
                return;
            }
            let left = SPEED * dt;
            while (left > 0 && p.path.length) {
                const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
                if (d > 0.5) {
                    p.view = Math.abs(dx) * 0.8 >= Math.abs(dy) ? 'side' : dy < 0 ? 'back' : 'front';
                    p.mirror = p.view === 'side' && dx > 0;   // 衣櫥的側面臉朝左；往右走要翻過來
                }
                if (d <= left) { p.x = tx; p.y = ty; p.path.shift(); left -= d; }
                else { p.x += dx / d * left; p.y += dy / d * left; left = 0; }
            }
            if (!p.path.length) settle(p, now);
        }
        function poseOf(p) {
            if (p.mode === 'dance') return p.dq || { view: 'front', motion: 'idle', mirror: false, seat: false };
            if (p.mode === 'walk') return { view: p.view, motion: 'walk', mirror: p.mirror, seat: false };
            const s = p.spot || {};
            if (s.pose === 'sit') return { view: s.view === 'back' ? 'back' : 'front', motion: 'sitTable', mirror: false, seat: true };
            if (s.motion) return { view: s.view || 'front', motion: s.motion, mirror: !!s.mirror, seat: false };
            const q = POSE[s.id];
            if (q) return { view: q.view, motion: q.motion, mirror: false, seat: false };
            return { view: 'front', motion: p.m.sta < 40 ? 'idle' : (p.ph > 1.5 ? 'phone' : 'idle'), mirror: false, seat: false };
        }
        // 人多高：L.standY＝[[後面的腳底 y, 身高], [前面的腳底 y, 身高]]，照腳底 y 內插；沒有就整間一樣 L.stand
        function standAt(y) {
            const S2 = L.standY;
            if (!S2) return L.stand;
            const u = Math.max(0, Math.min(1, (y - S2[0][0]) / ((S2[1][0] - S2[0][0]) || 1)));
            return S2[0][1] + (S2[1][1] - S2[0][1]) * u;
        }
        let last = 0;
        function tick(nowMs) {
            if (!alive || !L) return;
            const now = nowMs / 1000, dt = last ? Math.min(0.25, now - last) : 0;
            last = now;
            showTick(now);
            people.forEach(p => {
                step(p, now, dt);
                const q = poseOf(p);
                const el = p.el;
                const k = standAt(p.y) / BODY_U;   // 衣櫥一單位＝畫布幾 px（越往房間裡面越小）
                const cover = q.seat && p.spot && p.spot.cover && L.layers.find(l => l.id === p.spot.cover);
                el.style.zIndex = String(cover ? zOf(cover) + 1 : 10 + Math.round(p.y * 3) + 2);
                el.classList.toggle('is-mirror', !!q.mirror);
                // 框：站著腳底對 (x, y)；坐著屁股對座位的 at
                const w = BOX_W * k, h = BOX_H * k;
                const hipAt = q.seat ? HIP_AT : 1;
                el.style.width = pct(w, CW); el.style.height = pct(h, CH);
                el.style.left = pct(p.x - w / 2, CW);
                el.style.top = pct(p.y - (q.seat ? SIT_LIFT : 0) - h * hipAt, CH);
                if (!p.c || !p.geo) return;
                // 畫格：同一個動作先烤成一圈 FRAMES 張圖，之後只換圖（大廳 11-23 的教訓：大場景的動作一律烤成格子）
                const film = filmOf(p.c, p.geo, q, opts.exprOf ? opts.exprOf(p.m) : 'calm');
                const ft = q.t != null ? q.t : now + p.ph;   // 跳舞、走位照拍子給的那一刻
                const fi = Math.floor(((ft % film.len) + film.len) % film.len / film.len * film.n) % film.n;
                if (!film.frames[fi]) bakeQueue.add(film);
                const url = film.frames[fi] || film.frames.find(Boolean);
                if (!url) return;
                let im = el.querySelector(':scope > img');
                if (!im) {
                    const fb = el.querySelector('.rawo-doll-fb');
                    if (fb) fb.remove();
                    im = new Image(); im.alt = ''; im.draggable = false; im.className = 'rawo-doll-img';
                    el.insertBefore(im, el.firstChild);
                }
                if (im.getAttribute('src') !== url) im.src = url;
            });
            bakeSome();
        }
        function setLevel(n, force) { if (alive && LAYOUTS[n] && (force || n !== level)) { people.forEach(p => { p.el.remove(); if (p.front) p.front.remove(); }); people.clear(); synced = false; build(n); } }   // n＝辦公室等級 1～3，或 reh／dorm_common／dorm_bed／dorm_bath
        function destroy() {
            alive = false;
            ro.disconnect();
            scene.querySelectorAll('img').forEach(im => { im.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; });
            box.remove();
            people.clear(); pieces.clear();
        }
        build(LAYOUTS[opts.level] ? opts.level : '1');
        return { setLevel, sync, tick, destroy, refit: fit, get level() { return level; } };
    }

    win.OS_RAW_OFFICE = { create, LAYOUTS };
    window.OS_RAW_OFFICE = win.OS_RAW_OFFICE;
})();
