/** 势力（全部原创）。 */
export interface Personality {
  aggr: number; // 好战程度 0-1
  econ: number; // 重视经营 0-1
  caution: number; // 谨慎：发动进攻所需优势 0-1
  recruit: number; // 招揽人才热情 0-1
  mercy: number; // 仁慈：倾向招降/释放而非处决
}

export interface FactionDef {
  id: number;
  name: string;
  title: string;
  color: string;
  ruler: number;
  personality: Personality;
  desc: string;
  motto: string;
}

export const FACTIONS: FactionDef[] = [
  { id: 0, name: '玄霜盟', title: '北境雪原诸部结成的联盟', color: '#6a8fd8', ruler: 0, personality: { aggr: 0.6, econ: 0.5, caution: 0.6, recruit: 0.6, mercy: 0.4 }, desc: '霜川各部在严寒中结盟，重甲步兵与寒铁兵器闻名。盟主阙霜临沉稳持重，不动则已，动则雷霆。', motto: '霜不语，而万物自伏' },
  { id: 1, name: '赤燧部', title: '南方火山之民', color: '#d8483a', ruler: 1, personality: { aggr: 0.9, econ: 0.3, caution: 0.2, recruit: 0.4, mercy: 0.2 }, desc: '以火砂铸器、以烈焰崇神的部族，轻骑与器械精良。好战成性，常常不待粮足便发兵。', motto: '燧火一点，可燎九川' },
  { id: 2, name: '苍岚国', title: '西岭农桑之邦', color: '#3fa86a', ruler: 2, personality: { aggr: 0.4, econ: 0.75, caution: 0.7, recruit: 0.6, mercy: 0.7 }, desc: '山谷沃土之国，粮仓丰盈，长于守成，善用弓手据险而战。', motto: '仓廪实，而后兵可用' },
  { id: 3, name: '素月宫', title: '尊奉月神的祭司之国', color: '#dcdcf0', ruler: 3, personality: { aggr: 0.3, econ: 0.6, caution: 0.8, recruit: 0.8, mercy: 0.9 }, desc: '以仁德闻名，宫主柏素心广纳贤才，忠诚之士甚众，但不轻易兴兵。', motto: '月光所及，无人被弃' },
  { id: 4, name: '金曜商会', title: '掌握九川商路的富商联合', color: '#e0b43a', ruler: 4, personality: { aggr: 0.35, econ: 0.95, caution: 0.5, recruit: 0.7, mercy: 0.5 }, desc: '以财货雇佣天下勇士，钱粮充盈，擅长以金钱收买人心。', motto: '万物皆有价，人心亦然' },
  { id: 5, name: '碧潮盟', title: '沿海水师城邦', color: '#2ab0b8', ruler: 5, personality: { aggr: 0.55, econ: 0.6, caution: 0.4, recruit: 0.5, mercy: 0.5 }, desc: '港口城邦的联盟，水陆并重，进退灵活，善趁敌之隙。', motto: '潮来则进，潮去则守' },
  { id: 6, name: '墨渊府', title: '暗中经营的谋略世家', color: '#8a4fc0', ruler: 6, personality: { aggr: 0.7, econ: 0.4, caution: 0.5, recruit: 0.6, mercy: 0.2 }, desc: '府主隗渊深居简出，门客遍布各国，最擅选弱点突袭。', motto: '渊不见底，故能容万流' },
  { id: 7, name: '霞照国', title: '东南花海之国', color: '#e87ab0', ruler: 7, personality: { aggr: 0.5, econ: 0.5, caution: 0.4, recruit: 0.5, mercy: 0.6 }, desc: '富庶而崇尚风雅，宓红绡以奇兵知名，兵少而精。', motto: '霞光万里，不负朝夕' },
  { id: 8, name: '岩骨部', title: '荒原山地的蛮勇部族', color: '#a8794a', ruler: 8, personality: { aggr: 0.85, econ: 0.3, caution: 0.3, recruit: 0.3, mercy: 0.3 }, desc: '崇尚武力的山民，勇将辈出，战斗时士气极盛，却疏于内政。', motto: '骨可断，山不退' },
  { id: 9, name: '栖云观', title: '方士与隐者聚居的观宇', color: '#9aab7a', ruler: 9, personality: { aggr: 0.3, econ: 0.5, caution: 0.9, recruit: 0.7, mercy: 0.8 }, desc: '观主谷无咎精通术法与阵图，慎于开战，防守时难以撼动。', motto: '机不可失，亦不可轻动' },
];
