import { describe, expect, it } from 'vitest';
import { filterSensitiveText } from '../../../shared/contentFilter.js';
import { PokerTableEngine } from '../gameEngine.js';

describe('Chat Sensitive Content Filter', () => {
  it('keeps normal casual game messages untouched', () => {
    expect(filterSensitiveText('哈哈 饼干归我 🍪')).toBe('哈哈 饼干归我 🍪');
    expect(filterSensitiveText('这手顺子太漂亮了！')).toBe('这手顺子太漂亮了！');
    expect(filterSensitiveText('All-In 冲啊，稳住别慌')).toBe('All-In 冲啊，稳住别慌');
    expect(filterSensitiveText('usb interface class')).toBe('usb interface class');
  });

  it('replaces sensitive political, illegal, and abusive words with **', () => {
    expect(filterSensitiveText('不要谈论台独和法轮功')).toBe('不要谈论**和**');
    expect(filterSensitiveText('严禁贩毒和制造炸弹')).toBe('严禁**和**');
    expect(filterSensitiveText('别在这里发傻逼或fuck')).toBe('别在这里发**或**');
    // Handles inserted spacer evasion
    expect(filterSensitiveText('反 政 府 言论')).toBe('** 言论');
  });

  it('applies filter automatically inside PokerTableEngine.addChatMessage', () => {
    const engine = new PokerTableEngine('CHAT01', {});
    engine.addPlayer({ id: 'p1', token: 't1', nickname: '小明', avatar: '🦊', isHost: true });

    const res = engine.addChatMessage('p1', '你真是个傻逼，快点出牌');
    expect(res.ok).toBe(true);
    expect(engine.chatMessages).toHaveLength(1);
    expect(engine.chatMessages[0].text).toBe('你真是个**，快点出牌');
  });
});
