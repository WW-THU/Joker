import { useState } from 'react';
import type { Card, Rank, Suit } from '@shared/types';
import { BookOpen, Flame, Layers, ListOrdered, Sparkles, X } from 'lucide-react';

interface RulesModalProps {
  onClose: () => void;
}

type RulesTab = 'basics' | 'order' | 'hands' | 'allin';

const RANK_TEXT: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

function MiniCard({ card }: { card: Card }) {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  return (
    <span
      className={`inline-flex flex-col items-center justify-center w-8 h-11 rounded-lg bg-white border border-slate-200 shadow-2xs text-[11px] font-black leading-none select-none ${
        isRed ? 'text-rose-500' : 'text-slate-800'
      }`}
    >
      <span>{RANK_TEXT[card.rank]}</span>
      <span className="text-[11px] mt-0.5">{SUIT_SYMBOL[card.suit]}</span>
    </span>
  );
}

const HAND_RANKINGS: Array<{
  rank: number;
  name: string;
  en: string;
  desc: string;
  example: Card[];
}> = [
  {
    rank: 1,
    name: '皇家同花顺',
    en: 'Royal Flush',
    desc: '同花色的 10-J-Q-K-A，全场最大牌型',
    example: [
      c(14, 'spades'),
      c(13, 'spades'),
      c(12, 'spades'),
      c(11, 'spades'),
      c(10, 'spades'),
    ],
  },
  {
    rank: 2,
    name: '同花顺',
    en: 'Straight Flush',
    desc: '同花色且点数连续的 5 张牌（A-2-3-4-5 最小）',
    example: [
      c(9, 'hearts'),
      c(8, 'hearts'),
      c(7, 'hearts'),
      c(6, 'hearts'),
      c(5, 'hearts'),
    ],
  },
  {
    rank: 3,
    name: '四条（金刚）',
    en: 'Four of a Kind',
    desc: '4 张相同点数 + 1 张任意单牌（踢脚）',
    example: [
      c(13, 'spades'),
      c(13, 'hearts'),
      c(13, 'diamonds'),
      c(13, 'clubs'),
      c(14, 'spades'),
    ],
  },
  {
    rank: 4,
    name: '葫芦（满堂红）',
    en: 'Full House',
    desc: '3 张相同点数 + 1 对相同点数（先比三条点数）',
    example: [
      c(12, 'spades'),
      c(12, 'hearts'),
      c(12, 'clubs'),
      c(8, 'diamonds'),
      c(8, 'spades'),
    ],
  },
  {
    rank: 5,
    name: '同花',
    en: 'Flush',
    desc: '5 张花色相同但不连续（从最大牌逐张比较）',
    example: [
      c(14, 'diamonds'),
      c(11, 'diamonds'),
      c(8, 'diamonds'),
      c(5, 'diamonds'),
      c(3, 'diamonds'),
    ],
  },
  {
    rank: 6,
    name: '顺子',
    en: 'Straight',
    desc: '5 张点数连续但花色不同（A 可连 K 或 2，如 A-2-3-4-5）',
    example: [
      c(10, 'spades'),
      c(9, 'hearts'),
      c(8, 'clubs'),
      c(7, 'diamonds'),
      c(6, 'spades'),
    ],
  },
  {
    rank: 7,
    name: '三条',
    en: 'Three of a Kind',
    desc: '3 张相同点数 + 2 张不同单牌',
    example: [
      c(9, 'spades'),
      c(9, 'hearts'),
      c(9, 'diamonds'),
      c(14, 'clubs'),
      c(7, 'spades'),
    ],
  },
  {
    rank: 8,
    name: '两对',
    en: 'Two Pair',
    desc: '2 组对子 + 1 张单牌（先比大对，再比小对与单牌）',
    example: [
      c(11, 'spades'),
      c(11, 'hearts'),
      c(6, 'diamonds'),
      c(6, 'clubs'),
      c(14, 'hearts'),
    ],
  },
  {
    rank: 9,
    name: '一对',
    en: 'One Pair',
    desc: '1 组对子 + 3 张单牌',
    example: [
      c(10, 'hearts'),
      c(10, 'clubs'),
      c(14, 'spades'),
      c(9, 'diamonds'),
      c(4, 'clubs'),
    ],
  },
  {
    rank: 10,
    name: '高牌（散牌）',
    en: 'High Card',
    desc: '未组成以上任意牌型，从最大点数依次比较',
    example: [
      c(14, 'spades'),
      c(12, 'diamonds'),
      c(9, 'clubs'),
      c(5, 'hearts'),
      c(2, 'spades'),
    ],
  },
];

export function RulesModal({ onClose }: RulesModalProps) {
  const [tab, setTab] = useState<RulesTab>('basics');

  const tabs: Array<{ id: RulesTab; label: string; icon: typeof BookOpen }> = [
    { id: 'basics', label: '基本规则', icon: Sparkles },
    { id: 'order', label: '发牌顺序', icon: ListOrdered },
    { id: 'hands', label: '牌型大小', icon: Layers },
    { id: 'allin', label: 'All-In与比牌', icon: Flame },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-emerald-100 overflow-hidden animate-card-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-800">迈阿密扑克规则速查</h3>
              <p className="text-[11px] text-slate-500">随时查看，不影响当前牌局</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 pb-2 bg-emerald-50/40 border-b border-emerald-100/70">
          <div className="grid grid-cols-4 gap-1.5">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1 rounded-2xl py-2 px-1.5 text-[11px] sm:text-xs font-extrabold transition ${
                    active
                      ? 'bg-emerald-500 text-white shadow-sm'
                      : 'bg-white text-slate-600 hover:bg-emerald-50 border border-emerald-100/80'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 text-xs sm:text-[13px] leading-relaxed text-slate-600">
          {tab === 'basics' && (
            <>
              <div className="rounded-2xl bg-emerald-50/80 border border-emerald-100 p-3.5">
                <h4 className="font-black text-emerald-900 mb-1">1. 核心玩法（7 选 5）</h4>
                <p>
                  使用一副去掉大小王的 <strong>52 张扑克牌</strong>。每位玩家发{' '}
                  <strong>2 张私有底牌</strong>（仅自己可见），牌桌中央依次发出最多{' '}
                  <strong>5 张公共牌</strong>（所有人共用）。每人从自己的 2 张底牌 + 5 张公共牌共
                  7 张牌中，自动选出<strong>最大的 5 张组合</strong>参与比牌。
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5">
                <h4 className="font-black text-slate-800">2. 获胜的两种方式</h4>
                <p>
                  • <strong>摊牌获胜</strong>：坚持到河牌结束后亮牌比大小，牌型最大者赢走饼干池。
                </p>
                <p>
                  • <strong>逼退对手</strong>：在任意下注轮通过加饼干让其他所有玩家弃牌，无需亮牌即可直接赢走全部饼干池（赢家也可点击“亮出底牌”秀牌）。
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5">
                <h4 className="font-black text-slate-800">3. 庄家与盲注标识</h4>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    <b className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px]">
                      D
                    </b>
                    庄家（每手顺时针轮转）
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                    SB 小盲（强制下小盲注）
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800">
                    BB 大盲（强制下大盲注）
                  </span>
                </div>
                <p className="text-xs text-slate-500 pt-1">
                  盲注是每手开局前由两位玩家强制放入的初始饼干，用来推动对局进行。若建房开启了「每 N 轮升盲」，系统会自动翻倍提升大小盲饼干数。
                </p>
              </div>

              <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-3.5 space-y-1">
                <h4 className="font-black text-amber-950">4. 饼干吃光观战与房主补充饼干</h4>
                <p>
                  • 一手结束后饼干归零的玩家会<strong>自动退出到观战席</strong>（可继续观看公牌与对局）。
                </p>
                <p>
                  • 若房间开启了「允许房主补充饼干」，房主可在顶部<strong>「房主管理」</strong>给好友补充饼干，下一手自动重新上桌；终局战绩榜会按总领饼干数精准计算净增减。
                </p>
              </div>
            </>
          )}

          {tab === 'order' && (
            <>
              <div className="rounded-2xl bg-emerald-50/80 border border-emerald-100 p-3.5 space-y-2">
                <h4 className="font-black text-emerald-900">1. 每手牌的 4 个下注阶段</h4>
                <ol className="space-y-1.5 list-decimal list-inside">
                  <li>
                    <strong>翻前（Pre-Flop）</strong>：小盲、大盲下盲注，每人发 2 张底牌，开始第一轮下注。
                  </li>
                  <li>
                    <strong>翻牌（Flop）</strong>：发出前 <strong>3 张公共牌</strong>，开始第二轮下注。
                  </li>
                  <li>
                    <strong>转牌（Turn）</strong>：发出第 <strong>4 张公共牌</strong>，开始第三轮下注。
                  </li>
                  <li>
                    <strong>河牌（River）</strong>：发出第 <strong>5 张公共牌</strong>，最后一轮下注后未弃牌玩家进入<strong>摊牌比牌</strong>。
                  </li>
                </ol>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-2">
                <h4 className="font-black text-slate-800">2. 谁先行动？（顺时针轮转）</h4>
                <div className="rounded-xl bg-white p-2.5 border border-slate-200/80">
                  <div className="font-extrabold text-emerald-700 mb-0.5">3 ~ 9 人局（标准规则）</div>
                  <p>
                    • 位置顺序：庄家（D）→ 左侧小盲（SB）→ 左侧大盲（BB）→ 枪口位（UTG）。
                  </p>
                  <p>
                    • <strong>翻前</strong>：从<strong>大盲左侧第一位（UTG）</strong>开始顺时针行动，大盲最后表态。
                  </p>
                  <p>
                    • <strong>翻牌/转牌/河牌</strong>：从<strong>庄家左侧第一位存活玩家</strong>（通常是小盲）开始顺时针行动，庄家最后行动。
                  </p>
                </div>

                <div className="rounded-xl bg-white p-2.5 border border-slate-200/80">
                  <div className="font-extrabold text-amber-700 mb-0.5">2 人单挑局（Heads-Up 特殊规则）</div>
                  <p>
                    • <strong>庄家即小盲（D + SB）</strong>，另一位是大盲（BB）。
                  </p>
                  <p>
                    • <strong>翻前</strong>：由<strong>庄家/小盲先行动</strong>。
                  </p>
                  <p>
                    • <strong>翻牌/转牌/河牌</strong>：由<strong>大盲先行动</strong>，庄家后行动。
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1">
                <h4 className="font-black text-slate-800">3. 轮到你时的可选操作</h4>
                <p>• <strong>弃牌（Fold）</strong>：放弃本手牌，不再放饼干，已放入饼干不退。</p>
                <p>• <strong>过牌（Check）</strong>：前面无人加注时，不放饼干直接把行动权交给下家。</p>
                <p>• <strong>跟注（Call）</strong>：补齐与当前最高投入相同的饼干数继续留局。</p>
                <p>• <strong>下注/加注（Bet/Raise）</strong>：提高当前放入饼干数（加注增量需 ≥ 上次加注增量且 ≥ 1 个大盲）。</p>
                <p>• <strong>全下（All-In）</strong>：将自己剩余的全部饼干一次推入饼干池。</p>
              </div>

              <div className="rounded-2xl bg-amber-50/75 border border-amber-200/80 p-3.5 space-y-1.5">
                <h4 className="font-black text-amber-950">4. 下注与加注规则（无限注）</h4>
                <p>
                  • <strong>最小下注</strong>：本轮尚无人下注时，首次主动下注须不少于 <strong>1 个当前大盲（BB）</strong>；若剩余饼干不足 1 个大盲，可直接全下（All-In）。
                </p>
                <p>
                  • <strong>最小加注增量</strong>：同一轮内，每次加注的增量须 <strong>≥ 上一次下注或加注的增量</strong>，且 <strong>≥ 1 个当前大盲</strong>（例如大盲为 10，A 下注 10、B 加注至 20，增量为 10，C 再加注须至少至 30）。
                </p>
                <p>
                  • <strong>各轮独立重置</strong>：翻前、翻牌、转牌、河牌 4 个阶段的下注限制相互独立；进入下一阶段后自动清零重置，不受上一轮投入额影响。
                </p>
                <p>
                  • <strong>不限加注次数</strong>：无限注规则下同一轮内无加注次数上限，可连续反加，直至其他玩家跟注、弃牌或全下（All-In）。
                </p>
              </div>
            </>
          )}

          {tab === 'hands' && (
            <div className="space-y-2">
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-900">
                牌型从大到小排列（1 最大，10 最小）。注意：迈阿密扑克中<strong>黑桃/红桃/梅花/方块花色完全平等，不比花色大小</strong>！
              </div>

              {HAND_RANKINGS.map((h) => (
                <div
                  key={h.rank}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl bg-slate-50/90 border border-slate-100 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black ${
                          h.rank <= 3
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {h.rank}
                      </span>
                      <span className="font-black text-slate-800">{h.name}</span>
                      <span className="text-[10px] font-semibold text-slate-400">{h.en}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{h.desc}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {h.example.map((card, i) => (
                      <MiniCard key={i} card={card} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'allin' && (
            <>
              <div className="rounded-2xl bg-rose-50/75 border border-rose-200/80 p-3.5 space-y-1.5">
                <h4 className="font-black text-rose-800">1. 什么是 All-In（全下）？</h4>
                <p>
                  无论桌上别人加多少，如果你剩余饼干不够跟注，随时可以选择 <strong>All-In</strong>，把所有剩余饼干推进饼干池，<strong>你永远不会因为饼干少而被迫弃牌</strong>。
                </p>
                <p>
                  当场上所有未弃牌玩家都已 All-In（或仅剩 1 人还有剩余饼干且已跟齐）时，系统会停止后续下注，<strong>自动依次翻开剩余所有公共牌直至摊牌</strong>。
                </p>
              </div>

              <div className="rounded-2xl bg-emerald-50/80 border border-emerald-100 p-3.5 space-y-2">
                <h4 className="font-black text-emerald-900">2. 主池与边池（Side Pot）怎么算？</h4>
                <p>
                  你最多只能从每位对手身上赢走<strong>与你投入等量的饼干</strong>。当不同饼干数的玩家全下时，系统会自动把饼干池拆分成「主池」和「边池」分别结算：
                </p>
                <div className="rounded-xl bg-white p-3 border border-emerald-200/80 text-xs space-y-1">
                  <div className="font-extrabold text-slate-800">🌰 举例说明：</div>
                  <p>A 仅剩 100 块饼干全下，B 和 C 各放入 300 块饼干：</p>
                  <p>
                    • <strong>主池 = 100 × 3 = 300 🍪</strong>（A、B、C 三人共同争夺）
                  </p>
                  <p>
                    • <strong>边池 = 200 × 2 = 400 🍪</strong>（仅 B、C 两人争夺，A 不参与）
                  </p>
                  <p className="text-emerald-700 font-semibold pt-0.5">
                    若最终牌力 A &gt; B &gt; C：A 赢走主池 300 🍪，B 赢走边池 400 🍪！
                  </p>
                </div>
                <p className="text-[11px] text-slate-500">
                  注：如果某位玩家多放的饼干无人跟注，超额部分会自动退还给该玩家。
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5">
                <h4 className="font-black text-slate-800">3. 少饼干 All-In 规则</h4>
                <p>
                  如果一名剩余饼干较少的玩家全下，但全下数比当前最高注多出的部分<strong>小于最小加注增量</strong>，则不视为一次完整加注：本轮已经行动过的其他玩家只能选择<strong>跟注补齐或弃牌</strong>，不能借此重新反加。
                </p>
              </div>

              <div className="rounded-2xl bg-amber-50/75 border border-amber-200/80 p-3.5 space-y-1.5">
                <h4 className="font-black text-amber-950">4. 摊牌比牌与平分饼干池</h4>
                <p>
                  • <strong>比牌顺序</strong>：先比牌型等级 → 同牌型比核心牌点数（如对子大小、三条大小）→ 再比剩余单牌（踢脚 Kicker）大小。
                </p>
                <p>
                  • <strong>只看最佳 5 张</strong>：每人只取 7 张里的最大 5 张牌，第 6、7 张牌不影响胜负；如果公共牌本身就是最大 5 张，大家平分饼干池。
                </p>
                <p>
                  • <strong>不比花色 & 平分余饼干</strong>：牌力完全相同时平分对应饼干池；若出现无法整除的 1 块余饼干，按规则归属<strong>庄家顺时针方向最近</strong>的赢家。
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 px-6 py-2 text-sm font-black text-white shadow-xs active:border-b-0 active:translate-y-0.5 transition"
          >
            知道了，回到牌桌
          </button>
        </div>
      </div>
    </div>
  );
}
