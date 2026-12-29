/**
 * Lightweight, zero-dependency sensitive content filter for in-room chat,
 * room names, and player nicknames.
 * Replaces matched sensitive words (including common spacer evasions) with "**".
 */

// Grouped by category for easy maintenance and extension.
const SENSITIVE_TERMS: readonly string[] = [
  // 1. 涉政敏感及违禁组织/事件
  '法轮功',
  '法轮大法',
  '李洪志',
  '六四事件',
  '天安门事件',
  '台独',
  '藏独',
  '疆独',
  '港独',
  '反共',
  '反华',
  '反政府',
  '推翻政府',
  '颠覆国家',
  '颠覆政权',
  '分裂国家',
  '民运',
  '达赖喇嘛',
  '东突',
  '全能神',
  '邪教',
  '中共邪党',
  '共产党下台',
  '习近平',
  '毛泽东',
  '邓小平',
  '江泽民',
  '胡锦涛',
  '温家宝',
  '李克强',
  '李强',
  '政治庇护',
  '颜色革命',
  '白纸革命',
  '四通桥',
  '彭载舟',
  '零八宪章',
  '刘晓波',
  '郭文贵',
  '文革复辟',
  '纳粹',
  '希特勒',
  '法西斯',
  '靖国神社',
  '军国主义',

  // 2. 暴恐、违禁品、违法犯罪与网络诈骗/非法推广
  '恐怖袭击',
  '恐怖分子',
  '制造炸弹',
  '自制炸药',
  '雷管',
  '海洛因',
  '冰毒',
  '摇头丸',
  '大麻',
  '可卡因',
  '鸦片',
  '吸毒',
  '贩毒',
  '买枪',
  '卖枪',
  '仿真枪',
  '枪支弹药',
  '办假证',
  '代开发票',
  '洗钱',
  '跑分',
  '网赌',
  '博彩',
  '线上赌场',
  '真钱赌博',
  '澳门新葡京',
  '威尼斯人线上',
  '六合彩',
  '私彩',
  '外围下注',
  '杀猪盘',
  '裸聊敲诈',
  '黑客攻击',
  '肉鸡',
  'DDOS攻击',
  '木马病毒',
  '公民个人信息',
  '开盒',
  '人肉搜索',
  '自杀指南',
  '教唆自杀',

  // 3. 色情低俗
  '色情网站',
  '黄色网站',
  '约炮',
  '卖淫',
  '嫖娼',
  '招嫖',
  '援交',
  '裸聊',
  '成人片',
  '三级片',
  '强奸',
  '迷奸',
  '乱伦',
  '炼铜',
  '幼女色情',
  'av女优',
  'porn',
  'hentai',

  // 4. 常见恶意辱骂与脏话
  '操你妈',
  '草你妈',
  '肏你妈',
  '日你妈',
  '干你娘',
  '你妈逼',
  '妈逼',
  '傻逼',
  '煞笔',
  '沙比',
  '傻B',
  '装逼',
  '牛逼哄哄',
  '滚蛋',
  '去死吧',
  '死全家',
  '户口本',
  '狗娘养',
  '王八蛋',
  '贱人',
  '婊子',
  '畜生',
  '废物东西',
  '脑残',
  '智障',
  '弱智',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'motherfucker',
  'nmsl',
  'cnm',
  'sb',
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Separators people commonly insert between characters to evade filters
const CJK_SPACER = '[\\s\\u200b-\\u200f\\ufeff._\\-*·~`|/\\\\]*';

function buildTermPattern(term: string): string {
  const lower = term.toLowerCase();
  // Pure ASCII short abbreviations (like "sb", "cnm", "fuck") use word boundaries
  // so they never false-positive inside normal English words (e.g. "usb", "class").
  if (/^[a-z0-9]+$/i.test(lower)) {
    return `(?<![a-z0-9])${escapeRegex(lower)}(?![a-z0-9])`;
  }
  // Multi-character CJK / mixed phrases allow optional invisible/symbol spacers between characters
  const chars = Array.from(lower).map(escapeRegex);
  return chars.join(CJK_SPACER);
}

// Sort longest first so longer phrases match before shorter sub-phrases
const COMBINED_REGEX = new RegExp(
  [...SENSITIVE_TERMS]
    .sort((a, b) => b.length - a.length)
    .map(buildTermPattern)
    .join('|'),
  'giu'
);

/**
 * Masks any sensitive or unsafe terms in user-submitted text with "**".
 */
export function filterSensitiveText(input: string): string {
  if (!input) return input;
  // Strip invisible zero-width characters first
  const cleaned = input.replace(/[\u200b-\u200f\ufeff]/g, '');
  return cleaned.replace(COMBINED_REGEX, '**');
}
