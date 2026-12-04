import { describe, expect, it } from 'vitest';
import { RankingError } from '../services/backend/rankingApi';
import { NICKNAME_ERROR_MESSAGES } from '../services/nickname';
import { RoomError } from '../services/backend/roomChannel';
import { getAudioErrorMessage, getRoomErrorMessage } from './uiErrors';
import { getRankingErrorMessage } from './uiErrors';

describe('getRankingErrorMessage', () => {
  it('maps the codes to pt-BR messages', () => {
    expect(getRankingErrorMessage(new RankingError('nickname_taken'))).toBe('Esse apelido já está em uso.');
    expect(getRankingErrorMessage(new RankingError('nickname_blocked'))).toBe(NICKNAME_ERROR_MESSAGES.offensive);
  });

  it('reads the code of an error that has not been mapped yet', () => {
    expect(getRankingErrorMessage({ message: 'rate_limited', code: 'P0001' })).toBe('Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.');
  });

  it('never shows the text of an unexpected error', () => {
    expect(getRankingErrorMessage(new Error('duplicate key value violates unique constraint')))
      .toBe('Não foi possível falar com o ranking agora. Tente novamente em instantes.');
  });

  it('says how to ask for a review of a refused score (LGPD art. 20)', () => {
    const refused = getRankingErrorMessage(new RankingError('score_implausible'));
    expect(refused).toContain('e-mail de contato, que está na Política de Privacidade');
    expect(refused).not.toContain('@');
  });
});

describe('ranking and room messages', () => {
  it('explains that a song outside the PRGB cannot be ranked', () => {
    expect(getRankingErrorMessage(new RankingError('songsterr_unavailable')))
      .toBe('Esta música não pode valer para o ranking agora. O ranking vale para os exercícios e músicas do PRGB.');
  });

  it('explains a full Realtime service', () => {
    expect(getRoomErrorMessage(new RoomError('realtime_busy'))).toContain('lotadas');
  });
});

describe('messages that say what to do', () => {
  it('tells a part outside the ranking that retrying will not help', () => {
    for (const code of ['part_unregistered', 'tab_invalid'] as const) {
      const text = getRankingErrorMessage(new RankingError(code));
      expect(text).toContain('não vale para o ranking');
      expect(text).not.toContain('Tente novamente');
    }
  });

  it('says where to click to allow the microphone, and what ASIO is', () => {
    const denied = new Error('x');
    denied.name = 'NotAllowedError';
    expect(getAudioErrorMessage(denied)).toContain('cadeado');
    const busy = new Error('x');
    busy.name = 'NotReadableError';
    expect(getAudioErrorMessage(busy)).toContain('ASIO (o modo de áudio dedicado');
  });
});
