import { GATILHOS_TESTE_CONVERSA_WHATSAPP } from "../../../constants/teste-conversa-whatsapp";
import { conteudoMudancaWebhookWhatsappSchema } from "../../../schemas/webhook-whatsapp.schema";
import type { EventoWebhookWhatsapp } from "../../../types/webhook-whatsapp.types";

/**
 * Regras puras do teste de conversa (sem rede, sem log, sem React).
 * Ficam separadas do orquestrador para serem testadas isoladamente.
 */

/** Mensagem de texto recebida, só com o necessário para decidir a resposta. */
export type MensagemTextoRecebida = {
  idMensagem: string;
  remetente: string;
  texto: string;
};

/**
 * Extrai `messages[].from`, `messages[].id` e `messages[].text.body` de todas
 * as mudanças do evento. Mensagens sem um desses três campos (mídia, reação,
 * status etc.) são simplesmente ignoradas.
 */
export function extrairMensagensTextoWebhookWhatsapp(
  evento: EventoWebhookWhatsapp,
): MensagemTextoRecebida[] {
  const mensagens: MensagemTextoRecebida[] = [];

  for (const entrada of evento.entry) {
    for (const mudanca of entrada.changes ?? []) {
      if (mudanca.field !== "messages") continue;

      const conteudo = conteudoMudancaWebhookWhatsappSchema.safeParse(
        mudanca.value,
      );
      if (!conteudo.success) continue;

      for (const mensagem of conteudo.data.messages ?? []) {
        const texto = mensagem.text?.body;
        if (!mensagem.id || !mensagem.from || texto === undefined) continue;

        mensagens.push({
          idMensagem: mensagem.id,
          remetente: mensagem.from,
          texto,
        });
      }
    }
  }

  return mensagens;
}

/**
 * Deixa o texto comparável: sem acento, minúsculo, pontuação vira espaço e
 * espaços das pontas somem. Assim "Oi!", " OI " e "Teste." também valem.
 */
export function normalizarTextoRecebido(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** `true` quando o texto normalizado é exatamente uma palavra-gatilho. */
export function ehGatilhoTesteConversa(texto: string): boolean {
  const normalizado = normalizarTextoRecebido(texto);
  return (GATILHOS_TESTE_CONVERSA_WHATSAPP as readonly string[]).includes(
    normalizado,
  );
}

/**
 * Celular brasileiro: `55` + DDD + `9` + 8 dígitos. A Meta pode entregar o
 * `from` com ou sem o nono dígito, então os dois formatos são aceitos.
 */
const CELULAR_BR_COM_NONO_DIGITO = /^55(\d{2})9(\d{8})$/;
const CELULAR_BR_SEM_NONO_DIGITO = /^55(\d{2})(\d{8})$/;

function variantesDoNumero(somenteDigitos: string): string[] {
  const comNono = somenteDigitos.match(CELULAR_BR_COM_NONO_DIGITO);
  if (comNono) return [somenteDigitos, `55${comNono[1]}${comNono[2]}`];

  const semNono = somenteDigitos.match(CELULAR_BR_SEM_NONO_DIGITO);
  if (semNono) return [somenteDigitos, `55${semNono[1]}9${semNono[2]}`];

  return [somenteDigitos];
}

/**
 * Lê a lista de números permitidos da variável de ambiente (separados por
 * vírgula). Qualquer caractere que não seja dígito é descartado, então
 * `+55 31 99999-1234` também funciona. Lista vazia = teste desligado.
 */
export function lerNumerosPermitidosTesteConversa(
  valorVariavel: string | undefined,
): Set<string> {
  const permitidos = new Set<string>();

  for (const item of (valorVariavel ?? "").split(",")) {
    const somenteDigitos = item.replace(/\D/g, "");
    if (!somenteDigitos) continue;

    for (const variante of variantesDoNumero(somenteDigitos)) {
      permitidos.add(variante);
    }
  }

  return permitidos;
}

/** Confere o remetente contra a lista, comparando apenas algarismos. */
export function ehNumeroPermitidoTesteConversa(
  remetente: string,
  permitidos: Set<string>,
): boolean {
  return permitidos.has(remetente.replace(/\D/g, ""));
}

/**
 * Memória anti-duplicidade em processo.
 *
 * A Meta pode reenviar o mesmo evento; guardar o id já tratado impede uma
 * segunda resposta. É a forma mais simples para o teste: sem banco, com
 * limite de tamanho (descarta os mais antigos). Limitação conhecida: cada
 * instância serverless tem sua própria memória.
 */
export function criarRegistroMensagensRespondidas(limite: number) {
  const ids = new Set<string>();

  return {
    /** Marca o id e devolve `true` só na primeira vez em que ele aparece. */
    marcarSeNovo(idMensagem: string): boolean {
      if (ids.has(idMensagem)) return false;

      ids.add(idMensagem);

      // `Set` preserva a ordem de inserção: o primeiro é o mais antigo.
      if (ids.size > limite) {
        const maisAntigo = ids.values().next().value;
        if (maisAntigo !== undefined) ids.delete(maisAntigo);
      }

      return true;
    },
  };
}

export type RegistroMensagensRespondidas = ReturnType<
  typeof criarRegistroMensagensRespondidas
>;
