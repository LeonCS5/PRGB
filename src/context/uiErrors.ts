import { toRankingError, type RankingErrorCode } from '../services/backend/rankingApi';
import { RoomError, type RoomErrorCode } from '../services/backend/roomChannel';
import { NICKNAME_ERROR_MESSAGES } from '../services/nickname';

const RANKING_ERROR_MESSAGES: Record<RankingErrorCode, string> = {
  not_configured: 'O ranking não está disponível neste site.',
  network: 'Sem conexão com o ranking. Verifique sua internet e tente novamente.',
  unknown: 'Não foi possível falar com o ranking agora. Tente novamente em instantes.',
  captcha_failed: 'A verificação contra robôs não foi aceita ou expirou. Faça a verificação de novo e tente outra vez.',
  not_authenticated: 'Sua sessão do ranking não vale mais. Entre no ranking de novo para continuar.',
  invalid_input: 'O ranking recusou os dados enviados. Recarregue a página e tente novamente.',
  rate_limited: 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.',
  consent_required: 'Para entrar no ranking, confirme sua idade e aceite os termos.',
  nickname_invalid: NICKNAME_ERROR_MESSAGES.chars,
  nickname_blocked: NICKNAME_ERROR_MESSAGES.offensive,
  nickname_taken: 'Esse apelido já está em uso.',
  profile_exists: 'Este navegador já tem uma conta no ranking.',
  profile_required: 'Entre no ranking para continuar.',
  part_unregistered: 'Esta música ainda não vale para o ranking. Você pode tocar e ver seu recorde pessoal.',
  revision_mismatch: 'A tablatura desta música mudou. Recarregue a página e tente de novo.',
  session_invalid: 'O ranking não encontrou esta partida. Toque de novo para valer.',
  session_too_short: 'A partida durou menos que a música, por isso não entrou no ranking.',
  session_expired: 'A partida ficou aberta por mais de 2 horas e expirou. Toque de novo para valer.',
  already_submitted: 'Esta jogada já foi enviada ao ranking.',
  score_implausible: 'O servidor recusou esta pontuação porque ela não combina com a música. Se foi engano, peça a revisão pelo e-mail de contato, que está na Política de Privacidade.',
  empty_run: 'Nenhuma nota foi acertada nesta jogada, por isso ela não entrou no ranking.',
  song_not_found: 'Esta música não foi encontrada no ranking.',
  part_not_found: 'Esta faixa não foi encontrada no ranking.',
  songsterr_unavailable: 'Esta música não pode valer para o ranking agora. O ranking vale para os exercícios e músicas do PRGB.',
  tab_invalid: 'Esta música ainda não vale para o ranking. Você pode tocar e ver seu recorde pessoal.',
  tab_empty: 'Esta faixa não tem notas para pontuar, por isso não pode entrar no ranking.'
};

export const getRankingErrorMessage = (error: unknown): string => RANKING_ERROR_MESSAGES[toRankingError(error).code];

const ROOM_ERROR_MESSAGES: Record<RoomErrorCode, string> = {
  not_configured: 'A funcionalidade online não está disponível neste site.',
  not_authenticated: 'Sua sessão expirou. Entre no ranking de novo para continuar.',
  profile_required: 'Para jogar online, você precisa de uma conta no ranking.',
  rate_limited: 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.',
  network: 'Sem conexão com o servidor. Verifique sua internet e tente novamente.',
  room_full: 'Esta sala já está ocupada por dois jogadores.',
  room_not_found: 'Sala não encontrada. Confirme o código com seu parceiro.',
  invalid_code: 'Código inválido. Use os 6 caracteres exatos do código da sala.',
  invalid_message: 'Mensagem inválida. Recarregue a página e tente novamente.',
  room_closed: 'A sala foi encerrada. Crie ou entre em uma nova sala.',
  realtime_busy: 'As salas online estão lotadas agora. Tente de novo em alguns minutos.',
};

export const getRoomErrorMessage = (error: unknown): string => {
  if (error instanceof RoomError) return ROOM_ERROR_MESSAGES[error.code];
  return ROOM_ERROR_MESSAGES.network;
};

export const getRoomErrorByCode = (code: RoomErrorCode): string => ROOM_ERROR_MESSAGES[code];

export const getAudioErrorMessage = (error: unknown): string => {
  const name = error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
      return 'Acesso ao microfone negado. Clique no cadeado ao lado do endereço do site, escolha Microfone e marque Permitir; depois recarregue a página.';
    case 'NotFoundError':
      return 'Nenhuma entrada de áudio encontrada. Conecte sua interface ou microfone e tente novamente.';
    case 'NotReadableError':
      return 'A entrada de áudio está presa por outro programa. Feche os programas que usam ASIO (o modo de áudio dedicado de interfaces, usado por amplificadores e jogos de guitarra para PC) e tente de novo: enquanto estão abertos, eles seguram a interface e, às vezes, a saída do computador.';
    case 'OverconstrainedError':
      return 'A entrada selecionada não atende à configuração de áudio. Escolha outro dispositivo nas configurações de áudio.';
    case 'AudioBlockedError':
      return 'O navegador não liberou o áudio. Clique em Conectar guitarra de novo; se persistir, toque na página e tente outra vez.';
    default:
      return 'Não foi possível iniciar o áudio. Confira a conexão da interface e as configurações de áudio do navegador.';
  }
};
