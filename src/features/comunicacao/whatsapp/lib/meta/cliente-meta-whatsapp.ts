import "server-only";

import { z } from "zod";

import { TIMEOUT_META_WHATSAPP_MS } from "../../constants/template-autenticacao-whatsapp";
import type {
  ConfiguracaoWhatsappMeta,
  PayloadTemplateAutenticacaoMeta,
  PayloadTextoLivreMeta,
  ResultadoEnvioOtpWhatsapp,
} from "../../types/comunicacao-whatsapp.types";
import { ErroComunicacaoWhatsapp } from "../erros-whatsapp";

const respostaEnvioMetaSchema = z.object({
  messages: z.array(z.object({ id: z.string().min(1) })).min(1),
});

type DependenciasClienteMeta = {
  fetch: typeof fetch;
  timeoutMs: number;
};

/** Envio do template de autenticação (OTP). Comportamento inalterado. */
export async function enviarTemplatePelaMeta(
  configuracao: ConfiguracaoWhatsappMeta,
  payload: PayloadTemplateAutenticacaoMeta,
  dependencias: Partial<DependenciasClienteMeta> = {},
): Promise<ResultadoEnvioOtpWhatsapp> {
  return enviarPayloadPelaMeta(
    configuracao,
    payload,
    "A Meta recusou o envio da mensagem de autenticação.",
    dependencias,
  );
}

/**
 * Envio de texto livre (`type: "text"`).
 *
 * A Meta só entrega texto livre dentro da janela de 24 horas aberta pela
 * última mensagem do cliente; fora dela, apenas templates aprovados.
 */
export async function enviarTextoPelaMeta(
  configuracao: ConfiguracaoWhatsappMeta,
  payload: PayloadTextoLivreMeta,
  dependencias: Partial<DependenciasClienteMeta> = {},
): Promise<ResultadoEnvioOtpWhatsapp> {
  return enviarPayloadPelaMeta(
    configuracao,
    payload,
    "A Meta recusou o envio da mensagem de texto.",
    dependencias,
  );
}

/**
 * Transporte único para a Graph API: mesmo endpoint, mesmo token, mesmo
 * timeout e o mesmo tratamento de erro para qualquer tipo de mensagem.
 * Fica privado ao módulo para que os chamadores só enviem payloads tipados.
 */
async function enviarPayloadPelaMeta(
  configuracao: ConfiguracaoWhatsappMeta,
  payload: PayloadTemplateAutenticacaoMeta | PayloadTextoLivreMeta,
  mensagemRecusa: string,
  dependencias: Partial<DependenciasClienteMeta>,
): Promise<ResultadoEnvioOtpWhatsapp> {
  const executarFetch = dependencias.fetch ?? fetch;
  const timeoutMs = dependencias.timeoutMs ?? TIMEOUT_META_WHATSAPP_MS;
  const controle = new AbortController();
  const temporizador = setTimeout(() => controle.abort(), timeoutMs);

  try {
    const resposta = await executarFetch(
      `https://graph.facebook.com/${configuracao.versaoGraphApi}/${configuracao.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${configuracao.tokenAcesso}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controle.signal,
      },
    );

    if (!resposta.ok) {
      throw new ErroComunicacaoWhatsapp("META_HTTP", mensagemRecusa, {
        statusHttp: resposta.status,
      });
    }

    let corpo: unknown;
    try {
      corpo = await resposta.json();
    } catch {
      throw new ErroComunicacaoWhatsapp(
        "RESPOSTA_INVALIDA",
        "A Meta retornou uma resposta inválida para o envio.",
      );
    }

    const resultado = respostaEnvioMetaSchema.safeParse(corpo);
    if (!resultado.success) {
      throw new ErroComunicacaoWhatsapp(
        "RESPOSTA_INVALIDA",
        "A Meta retornou uma resposta inválida para o envio.",
      );
    }

    return { idMensagem: resultado.data.messages[0].id };
  } catch (erro) {
    if (erro instanceof ErroComunicacaoWhatsapp) throw erro;

    if (controle.signal.aborted) {
      throw new ErroComunicacaoWhatsapp(
        "TIMEOUT",
        "O envio pelo WhatsApp excedeu o tempo limite.",
      );
    }

    throw new ErroComunicacaoWhatsapp(
      "TRANSPORTE",
      "Não foi possível comunicar com o serviço de WhatsApp.",
    );
  } finally {
    clearTimeout(temporizador);
  }
}
