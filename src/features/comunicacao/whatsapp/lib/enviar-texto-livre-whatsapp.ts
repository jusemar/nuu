import "server-only";

import type {
  PayloadTextoLivreMeta,
  ResultadoEnvioOtpWhatsapp,
} from "../types/comunicacao-whatsapp.types";
import { obterConfiguracaoWhatsappMeta } from "./configuracao-whatsapp";
import { enviarTextoPelaMeta } from "./meta/cliente-meta-whatsapp";

/**
 * Envia uma mensagem de texto livre usando a MESMA configuração da Meta do
 * OTP (token, phone number id e versão da Graph API vêm das mesmas variáveis
 * de ambiente). Nenhum segredo é duplicado nem devolvido ao chamador.
 *
 * `destinatarioMeta` deve ser o `from` recebido no webhook (só algarismos,
 * sem `+`): responder exatamente para ele evita divergências de formato,
 * como o nono dígito de celulares brasileiros.
 */
export async function enviarTextoLivreWhatsapp({
  destinatarioMeta,
  texto,
}: {
  destinatarioMeta: string;
  texto: string;
}): Promise<ResultadoEnvioOtpWhatsapp> {
  const configuracao = obterConfiguracaoWhatsappMeta();

  const payload: PayloadTextoLivreMeta = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: destinatarioMeta,
    type: "text",
    text: { preview_url: false, body: texto },
  };

  return enviarTextoPelaMeta(configuracao, payload);
}
