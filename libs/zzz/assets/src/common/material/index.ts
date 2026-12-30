// Written by tools/scripts/upgrade-items.mjs. By the game's item ID.
import m10 from './10.png'
import m100 from './100.png'
import m101 from './101.png'
import m111 from './111.png'
import m115 from './115.png'
import m116 from './116.png'
import m117 from './117.png'
import m118 from './118.png'
import m119 from './119.png'
import m142 from './142.png'
import m201 from './201.png'
import m301 from './301.png'
import m501 from './501.png'
import m502 from './502.png'
import m503 from './503.png'
import m100110 from './100110.png'
import m100111 from './100111.png'
import m100112 from './100112.png'
import m100113 from './100113.png'
import m100115 from './100115.png'
import m100116 from './100116.png'
import m100117 from './100117.png'
import m100120 from './100120.png'
import m100121 from './100121.png'
import m100122 from './100122.png'
import m100123 from './100123.png'
import m100125 from './100125.png'
import m100126 from './100126.png'
import m100127 from './100127.png'
import m100130 from './100130.png'
import m100131 from './100131.png'
import m100132 from './100132.png'
import m100133 from './100133.png'
import m100135 from './100135.png'
import m100136 from './100136.png'
import m100137 from './100137.png'
import m100211 from './100211.png'
import m100212 from './100212.png'
import m100213 from './100213.png'
import m100214 from './100214.png'
import m100215 from './100215.png'
import m100216 from './100216.png'
import m100217 from './100217.png'
import m100221 from './100221.png'
import m100222 from './100222.png'
import m100223 from './100223.png'
import m100224 from './100224.png'
import m100225 from './100225.png'
import m100226 from './100226.png'
import m100227 from './100227.png'
import m100231 from './100231.png'
import m100232 from './100232.png'
import m100233 from './100233.png'
import m100234 from './100234.png'
import m100235 from './100235.png'
import m100236 from './100236.png'
import m100237 from './100237.png'
import m100941 from './100941.png'
import m100942 from './100942.png'
import m100943 from './100943.png'
import m100944 from './100944.png'
import m101010 from './101010.png'
import m101011 from './101011.png'
import m101012 from './101012.png'
import m101013 from './101013.png'
import m101014 from './101014.png'
import m101015 from './101015.png'
import m101016 from './101016.png'
import m101020 from './101020.png'
import m101021 from './101021.png'
import m101022 from './101022.png'
import m101023 from './101023.png'
import m101024 from './101024.png'
import m101025 from './101025.png'
import m101026 from './101026.png'
import m101030 from './101030.png'
import m101031 from './101031.png'
import m101032 from './101032.png'
import m101033 from './101033.png'
import m101034 from './101034.png'
import m101035 from './101035.png'
import m101036 from './101036.png'
import m102010 from './102010.png'
import m102020 from './102020.png'
import m102030 from './102030.png'
import m103020 from './103020.png'
import m103030 from './103030.png'
import m103040 from './103040.png'
import m104001 from './104001.png'
import m104002 from './104002.png'
import m104003 from './104003.png'
import m110001 from './110001.png'
import m110002 from './110002.png'
import m110003 from './110003.png'
import m110004 from './110004.png'
import m110005 from './110005.png'
import m110006 from './110006.png'
import m110007 from './110007.png'
import m110008 from './110008.png'
import m110009 from './110009.png'
import m110010 from './110010.png'
import m110011 from './110011.png'
import m110012 from './110012.png'
import m110501 from './110501.png'
import m110502 from './110502.png'
import m110503 from './110503.png'
import m110504 from './110504.png'
import m110505 from './110505.png'
import m110506 from './110506.png'
import m110507 from './110507.png'
import m110508 from './110508.png'
import m110509 from './110509.png'
import m110510 from './110510.png'
import m110511 from './110511.png'
import m110512 from './110512.png'
import m110513 from './110513.png'
import m110514 from './110514.png'
import m110515 from './110515.png'
import m110516 from './110516.png'
import m110517 from './110517.png'
import m300001 from './300001.png'
import m300002 from './300002.png'
import m300003 from './300003.png'
import m301001 from './301001.png'
import m301002 from './301002.png'
import m301003 from './301003.png'
import m302001 from './302001.png'
import m302002 from './302002.png'
import m302003 from './302003.png'
import m303001 from './303001.png'
import m303002 from './303002.png'
import m303003 from './303003.png'

const materials: Record<string, string> = {
  10: m10,
  100: m100,
  101: m101,
  111: m111,
  115: m115,
  116: m116,
  117: m117,
  118: m118,
  119: m119,
  142: m142,
  201: m201,
  301: m301,
  501: m501,
  502: m502,
  503: m503,
  100110: m100110,
  100111: m100111,
  100112: m100112,
  100113: m100113,
  100115: m100115,
  100116: m100116,
  100117: m100117,
  100120: m100120,
  100121: m100121,
  100122: m100122,
  100123: m100123,
  100125: m100125,
  100126: m100126,
  100127: m100127,
  100130: m100130,
  100131: m100131,
  100132: m100132,
  100133: m100133,
  100135: m100135,
  100136: m100136,
  100137: m100137,
  100211: m100211,
  100212: m100212,
  100213: m100213,
  100214: m100214,
  100215: m100215,
  100216: m100216,
  100217: m100217,
  100221: m100221,
  100222: m100222,
  100223: m100223,
  100224: m100224,
  100225: m100225,
  100226: m100226,
  100227: m100227,
  100231: m100231,
  100232: m100232,
  100233: m100233,
  100234: m100234,
  100235: m100235,
  100236: m100236,
  100237: m100237,
  100941: m100941,
  100942: m100942,
  100943: m100943,
  100944: m100944,
  101010: m101010,
  101011: m101011,
  101012: m101012,
  101013: m101013,
  101014: m101014,
  101015: m101015,
  101016: m101016,
  101020: m101020,
  101021: m101021,
  101022: m101022,
  101023: m101023,
  101024: m101024,
  101025: m101025,
  101026: m101026,
  101030: m101030,
  101031: m101031,
  101032: m101032,
  101033: m101033,
  101034: m101034,
  101035: m101035,
  101036: m101036,
  102010: m102010,
  102020: m102020,
  102030: m102030,
  103020: m103020,
  103030: m103030,
  103040: m103040,
  104001: m104001,
  104002: m104002,
  104003: m104003,
  110001: m110001,
  110002: m110002,
  110003: m110003,
  110004: m110004,
  110005: m110005,
  110006: m110006,
  110007: m110007,
  110008: m110008,
  110009: m110009,
  110010: m110010,
  110011: m110011,
  110012: m110012,
  110501: m110501,
  110502: m110502,
  110503: m110503,
  110504: m110504,
  110505: m110505,
  110506: m110506,
  110507: m110507,
  110508: m110508,
  110509: m110509,
  110510: m110510,
  110511: m110511,
  110512: m110512,
  110513: m110513,
  110514: m110514,
  110515: m110515,
  110516: m110516,
  110517: m110517,
  300001: m300001,
  300002: m300002,
  300003: m300003,
  301001: m301001,
  301002: m301002,
  301003: m301003,
  302001: m302001,
  302002: m302002,
  302003: m302003,
  303001: m303001,
  303002: m303002,
  303003: m303003,
}
export default materials
