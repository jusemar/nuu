/**
 * Constantes do primeiro teste de conversa pelo WhatsApp.
 *
 * Tudo aqui é fixo de propósito: o teste só prova que a Nooo recebe uma
 * mensagem e consegue responder com texto livre dentro da janela de 24 horas.
 */

/** Resposta enviada quando um número permitido manda uma palavra-gatilho. */
export const RESPOSTA_TESTE_CONVERSA_WHATSAPP =
  "Olá, Jusemar! Recebi sua mensagem. Este é o primeiro teste de conversa da Nooo pelo WhatsApp.";

/** Textos (já normalizados: minúsculos, sem acento e sem pontuação) que disparam a resposta. */
export const GATILHOS_TESTE_CONVERSA_WHATSAPP = ["oi", "teste"] as const;

/**
 * Variável de ambiente com os números autorizados a receber a resposta,
 * separados por vírgula, em algarismos internacionais (ex.: `5531999991234`).
 * Vazia ou ausente = teste desligado.
 */
export const VARIAVEL_NUMEROS_TESTE_CONVERSA_WHATSAPP =
  "WHATSAPP_TESTE_CONVERSA_NUMEROS_PERMITIDOS";

/**
 * Quantos ids de mensagem a memória anti-duplicidade guarda por instância.
 * Suficiente para um teste manual; o limite impede crescimento sem fim.
 */
export const LIMITE_IDS_MENSAGENS_RESPONDIDAS = 500;
