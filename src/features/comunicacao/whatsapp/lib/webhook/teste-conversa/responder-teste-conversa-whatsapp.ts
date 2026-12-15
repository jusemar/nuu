import "server-only";

import {
  LIMITE_IDS_MENSAGENS_RESPONDIDAS,
  RESPOSTA_TESTE_CONVERSA_WHATSAPP,
  VARIAVEL_NUMEROS_TESTE_CONVERSA_WHATSAPP,
} from "../../../constants/teste-conversa-whatsapp";
import type { EventoWebhookWhatsapp } from "../../../types/webhook-whatsapp.types";
import { enviarTextoLivreWhatsapp } from "../../enviar-texto-livre-whatsapp";
import { ErroComunicacaoWhatsapp } from "../../erros-whatsapp";
import { mascararIdentificadorRecebido } from "../resumir-evento-webhook-whatsapp";
import {
  criarRegistroMensagensRespondidas,
  ehGatilhoTesteConversa,
  ehNumeroPermitidoTesteConversa,
  extrairMensagensTextoWebhookWhatsapp,
  lerNumerosPermitidosTesteConversa,
  type RegistroMensagensRespondidas,
} from "./regras-teste-conversa-whatsapp";

/** Memória compartilhada por todas as requisições desta instância. */
const registroPadrao = criarRegistroMensagensRespondidas(
  LIMITE_IDS_MENSAGENS_RESPONDIDAS,
);

type DependenciasTesteConversa = {
  ambiente: Record<string, string | undefined>;
  enviarTexto: typeof enviarTextoLivreWhatsapp;
  registro: RegistroMensagensRespondidas;
};

/**
 * Responde ao teste de conversa quando, e somente quando:
 * 1. o remetente está na lista de números permitidos (variável de ambiente);
 * 2. o texto normalizado é "oi" ou "teste";
 * 3. o id da mensagem ainda não foi respondido nesta instância.
 *
 * Nunca lança erro: uma falha aqui não pode impedir o webhook de devolver
 * 200 para a Meta. O texto recebido nunca vai para o log, e o remetente
 * aparece sempre mascarado.
 */
export async function responderTesteConversaWhatsapp(
  evento: EventoWebhookWhatsapp,
  dependencias: Partial<DependenciasTesteConversa> = {},
): Promise<void> {
  const ambiente = dependencias.ambiente ?? process.env;
  const enviarTexto = dependencias.enviarTexto ?? enviarTextoLivreWhatsapp;
  const registro = dependencias.registro ?? registroPadrao;

  const permitidos = lerNumerosPermitidosTesteConversa(
    ambiente[VARIAVEL_NUMEROS_TESTE_CONVERSA_WHATSAPP],
  );

  // Sem lista configurada o teste fica desligado, sem nem ler as mensagens.
  if (permitidos.size === 0) return;

  for (const mensagem of extrairMensagensTextoWebhookWhatsapp(evento)) {
    const contextoLog = {
      idMensagem: mensagem.idMensagem,
      remetenteMascarado: mascararIdentificadorRecebido(mensagem.remetente),
    };

    if (!ehNumeroPermitidoTesteConversa(mensagem.remetente, permitidos)) {
      continue;
    }

    if (!ehGatilhoTesteConversa(mensagem.texto)) {
      console.info(
        "Teste de conversa WhatsApp: texto não é gatilho.",
        contextoLog,
      );
      continue;
    }

    // Marca ANTES de enviar: um reenvio simultâneo do mesmo evento já
    // encontra o id ocupado e não dispara uma segunda resposta.
    if (!registro.marcarSeNovo(mensagem.idMensagem)) {
      console.info(
        "Teste de conversa WhatsApp: mensagem já respondida.",
        contextoLog,
      );
      continue;
    }

    try {
      const resultado = await enviarTexto({
        destinatarioMeta: mensagem.remetente,
        texto: RESPOSTA_TESTE_CONVERSA_WHATSAPP,
      });

      console.info("Teste de conversa WhatsApp: resposta enviada.", {
        ...contextoLog,
        idResposta: resultado.idMensagem,
      });
    } catch (erro) {
      // Só código e status HTTP: o erro do projeto já não carrega token,
      // payload nem resposta bruta da Meta.
      console.error("Teste de conversa WhatsApp: falha ao responder.", {
        ...contextoLog,
        codigo:
          erro instanceof ErroComunicacaoWhatsapp
            ? erro.codigo
            : "DESCONHECIDO",
        statusHttp:
          erro instanceof ErroComunicacaoWhatsapp ? erro.statusHttp : undefined,
      });
    }
  }
}
