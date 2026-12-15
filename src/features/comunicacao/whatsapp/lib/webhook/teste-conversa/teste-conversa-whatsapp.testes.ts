import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { RESPOSTA_TESTE_CONVERSA_WHATSAPP } from "../../../constants/teste-conversa-whatsapp";
import type { EventoWebhookWhatsapp } from "../../../types/webhook-whatsapp.types";
import { responderEventoWebhookWhatsapp } from "../responder-webhook-whatsapp";
import {
  criarRegistroMensagensRespondidas,
  ehGatilhoTesteConversa,
  ehNumeroPermitidoTesteConversa,
  extrairMensagensTextoWebhookWhatsapp,
  lerNumerosPermitidosTesteConversa,
} from "./regras-teste-conversa-whatsapp";
import { responderTesteConversaWhatsapp } from "./responder-teste-conversa-whatsapp";

/**
 * Nenhum teste aqui fala com a Meta: o envio é sempre um mock (função
 * injetada ou `fetch` substituído), então nenhuma mensagem real sai.
 */

const NUMERO_PERMITIDO = "5531999991234";
const NUMERO_ESTRANHO = "5511988887777";
const TEXTO_SENSIVEL = "oi";

/** Monta um evento no formato que a Meta envia para o campo `messages`. */
function criarEvento(
  mensagens: { id: string; from: string; texto?: string; tipo?: string }[],
): EventoWebhookWhatsapp {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "waba-1",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: "123456789" },
              messages: mensagens.map((mensagem) => ({
                id: mensagem.id,
                from: mensagem.from,
                type: mensagem.tipo ?? "text",
                timestamp: "1700000000",
                ...(mensagem.texto === undefined
                  ? {}
                  : { text: { body: mensagem.texto } }),
              })),
            },
          },
        ],
      },
    ],
  };
}

/** Envio simulado que só registra as chamadas. */
function criarEnvioSimulado() {
  const chamadas: { destinatarioMeta: string; texto: string }[] = [];
  const enviarTexto = async (entrada: {
    destinatarioMeta: string;
    texto: string;
  }) => {
    chamadas.push(entrada);
    return { idMensagem: `wamid.resposta.${chamadas.length}` };
  };
  return { chamadas, enviarTexto };
}

/** Captura `console.info/warn/error` durante a execução. */
async function capturarLogs(executar: () => Promise<unknown>) {
  const registros: unknown[][] = [];
  const originais = {
    info: console.info,
    warn: console.warn,
    error: console.error,
    log: console.log,
  };
  console.info = (...itens: unknown[]) => registros.push(itens);
  console.warn = (...itens: unknown[]) => registros.push(itens);
  console.error = (...itens: unknown[]) => registros.push(itens);
  console.log = (...itens: unknown[]) => registros.push(itens);
  try {
    await executar();
  } finally {
    Object.assign(console, originais);
  }
  return registros;
}

const ambientePermitido = {
  WHATSAPP_TESTE_CONVERSA_NUMEROS_PERMITIDOS: `+${NUMERO_PERMITIDO}`,
};

// ---------------------------------------------------------------- regras puras

test("extrai from, id e text.body e ignora mensagens sem texto", () => {
  const evento = criarEvento([
    { id: "wamid.1", from: NUMERO_PERMITIDO, texto: "Oi" },
    { id: "wamid.2", from: NUMERO_PERMITIDO, tipo: "image" },
  ]);

  assert.deepEqual(extrairMensagensTextoWebhookWhatsapp(evento), [
    { idMensagem: "wamid.1", remetente: NUMERO_PERMITIDO, texto: "Oi" },
  ]);
});

test("normaliza o texto antes de comparar com os gatilhos", () => {
  for (const texto of ["oi", "Oi!", "  OI  ", "teste", "Teste.", "TÉSTE"]) {
    assert.equal(ehGatilhoTesteConversa(texto), true, texto);
  }
  for (const texto of ["oi tudo bem", "olá", "", "testes"]) {
    assert.equal(ehGatilhoTesteConversa(texto), false, texto);
  }
});

test("aceita celular brasileiro com ou sem o nono dígito", () => {
  const permitidos = lerNumerosPermitidosTesteConversa("+55 31 99999-1234");

  assert.equal(
    ehNumeroPermitidoTesteConversa("5531999991234", permitidos),
    true,
  );
  assert.equal(
    ehNumeroPermitidoTesteConversa("553199991234", permitidos),
    true,
  );
  assert.equal(
    ehNumeroPermitidoTesteConversa(NUMERO_ESTRANHO, permitidos),
    false,
  );
});

test("lista vazia ou ausente não permite ninguém", () => {
  assert.equal(lerNumerosPermitidosTesteConversa(undefined).size, 0);
  assert.equal(lerNumerosPermitidosTesteConversa(" , ").size, 0);
});

test("registro anti-duplicidade aceita cada id uma vez e respeita o limite", () => {
  const registro = criarRegistroMensagensRespondidas(2);

  assert.equal(registro.marcarSeNovo("a"), true);
  assert.equal(registro.marcarSeNovo("a"), false);
  assert.equal(registro.marcarSeNovo("b"), true);
  assert.equal(registro.marcarSeNovo("c"), true); // descarta "a"
  assert.equal(registro.marcarSeNovo("a"), true);
});

// ---------------------------------------------------------------- orquestrador

test("responde com o texto fixo ao número permitido que mandou 'oi'", async () => {
  const { chamadas, enviarTexto } = criarEnvioSimulado();

  await capturarLogs(() =>
    responderTesteConversaWhatsapp(
      criarEvento([{ id: "wamid.oi", from: NUMERO_PERMITIDO, texto: "Oi!" }]),
      {
        ambiente: ambientePermitido,
        enviarTexto,
        registro: criarRegistroMensagensRespondidas(10),
      },
    ),
  );

  assert.deepEqual(chamadas, [
    {
      destinatarioMeta: NUMERO_PERMITIDO,
      texto: RESPOSTA_TESTE_CONVERSA_WHATSAPP,
    },
  ]);
});

test("não responde número fora da lista, texto não gatilho ou teste desligado", async () => {
  const { chamadas, enviarTexto } = criarEnvioSimulado();
  const registro = criarRegistroMensagensRespondidas(10);

  await capturarLogs(async () => {
    await responderTesteConversaWhatsapp(
      criarEvento([{ id: "wamid.x1", from: NUMERO_ESTRANHO, texto: "oi" }]),
      { ambiente: ambientePermitido, enviarTexto, registro },
    );
    await responderTesteConversaWhatsapp(
      criarEvento([
        { id: "wamid.x2", from: NUMERO_PERMITIDO, texto: "bom dia" },
      ]),
      { ambiente: ambientePermitido, enviarTexto, registro },
    );
    await responderTesteConversaWhatsapp(
      criarEvento([{ id: "wamid.x3", from: NUMERO_PERMITIDO, texto: "oi" }]),
      { ambiente: {}, enviarTexto, registro },
    );
  });

  assert.equal(chamadas.length, 0);
});

test("não responde duas vezes ao mesmo id de mensagem", async () => {
  const { chamadas, enviarTexto } = criarEnvioSimulado();
  const registro = criarRegistroMensagensRespondidas(10);
  const evento = criarEvento([
    { id: "wamid.repetido", from: NUMERO_PERMITIDO, texto: "teste" },
  ]);

  await capturarLogs(async () => {
    // Reenvio sequencial e simultâneo do mesmo evento.
    await responderTesteConversaWhatsapp(evento, {
      ambiente: ambientePermitido,
      enviarTexto,
      registro,
    });
    await Promise.all([
      responderTesteConversaWhatsapp(evento, {
        ambiente: ambientePermitido,
        enviarTexto,
        registro,
      }),
      responderTesteConversaWhatsapp(evento, {
        ambiente: ambientePermitido,
        enviarTexto,
        registro,
      }),
    ]);
  });

  assert.equal(chamadas.length, 1);
});

test("falha no envio não lança e não registra texto nem número completo", async () => {
  const registros = await capturarLogs(() =>
    responderTesteConversaWhatsapp(
      criarEvento([
        { id: "wamid.falha", from: NUMERO_PERMITIDO, texto: TEXTO_SENSIVEL },
      ]),
      {
        ambiente: ambientePermitido,
        enviarTexto: async () => {
          throw new Error("falha simulada");
        },
        registro: criarRegistroMensagensRespondidas(10),
      },
    ),
  );

  const logs = JSON.stringify(registros);
  assert.match(logs, /falha ao responder/);
  assert.match(logs, /55\*+1234/);
  assert.doesNotMatch(logs, new RegExp(NUMERO_PERMITIDO));
  assert.doesNotMatch(logs, /"oi"/);
});

// ---------------------------------------------------- webhook ponta a ponta

test("webhook assinado responde pela Graph API com fetch simulado", async () => {
  const segredo = "segredo-app-teste";
  const ambienteOriginal = { ...process.env };
  const fetchOriginal = globalThis.fetch;
  const requisicoes: { url: string; init?: RequestInit }[] = [];

  Object.assign(process.env, {
    WHATSAPP_META_VERIFY_TOKEN: "token-verificacao-teste",
    WHATSAPP_META_APP_SECRET: segredo,
    WHATSAPP_META_ACCESS_TOKEN: "token-super-secreto",
    WHATSAPP_META_PHONE_NUMBER_ID: "123456789",
    WHATSAPP_META_GRAPH_API_VERSION: "v99.0",
    WHATSAPP_META_OTP_TEMPLATE_NAME: "codigo_verificacao",
    WHATSAPP_META_OTP_TEMPLATE_LANGUAGE: "pt_BR",
    WHATSAPP_TESTE_CONVERSA_NUMEROS_PERMITIDOS: NUMERO_PERMITIDO,
  });

  // Mock da Meta: nenhuma requisição real sai daqui.
  globalThis.fetch = (async (
    url: string | URL | Request,
    init?: RequestInit,
  ) => {
    requisicoes.push({ url: String(url), init });
    return Response.json({ messages: [{ id: "wamid.resposta" }] });
  }) as typeof fetch;

  const corpo = JSON.stringify(
    criarEvento([{ id: "wamid.ponta", from: NUMERO_PERMITIDO, texto: "oi" }]),
  );
  const assinatura =
    "sha256=" +
    createHmac("sha256", segredo).update(corpo, "utf8").digest("hex");
  const criarRequisicao = () =>
    new Request("https://nooo.com.br/api/whatsapp/webhook", {
      method: "POST",
      headers: { "x-hub-signature-256": assinatura },
      body: corpo,
    });

  let registros: unknown[][] = [];
  try {
    registros = await capturarLogs(async () => {
      const resposta = await responderEventoWebhookWhatsapp(criarRequisicao());
      assert.equal(resposta.status, 200);

      // A Meta reenviando o mesmo evento não gera segunda resposta.
      const reenvio = await responderEventoWebhookWhatsapp(criarRequisicao());
      assert.equal(reenvio.status, 200);
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    process.env = ambienteOriginal;
  }

  assert.equal(requisicoes.length, 1);
  assert.equal(
    requisicoes[0].url,
    "https://graph.facebook.com/v99.0/123456789/messages",
  );
  assert.deepEqual(JSON.parse(String(requisicoes[0].init?.body)), {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: NUMERO_PERMITIDO,
    type: "text",
    text: { preview_url: false, body: RESPOSTA_TESTE_CONVERSA_WHATSAPP },
  });

  const logs = JSON.stringify(registros);
  assert.doesNotMatch(logs, /token-super-secreto|segredo-app-teste/);
  assert.doesNotMatch(logs, new RegExp(NUMERO_PERMITIDO));
});

test("webhook com assinatura inválida não responde", async () => {
  const fetchOriginal = globalThis.fetch;
  const ambienteOriginal = { ...process.env };
  let chamouMeta = false;

  Object.assign(process.env, {
    WHATSAPP_META_VERIFY_TOKEN: "token-verificacao-teste",
    WHATSAPP_META_APP_SECRET: "segredo-app-teste",
    WHATSAPP_TESTE_CONVERSA_NUMEROS_PERMITIDOS: NUMERO_PERMITIDO,
  });
  globalThis.fetch = (async () => {
    chamouMeta = true;
    return Response.json({});
  }) as typeof fetch;

  try {
    await capturarLogs(async () => {
      const resposta = await responderEventoWebhookWhatsapp(
        new Request("https://nooo.com.br/api/whatsapp/webhook", {
          method: "POST",
          headers: { "x-hub-signature-256": "sha256=invalida" },
          body: JSON.stringify(
            criarEvento([
              { id: "wamid.forjado", from: NUMERO_PERMITIDO, texto: "oi" },
            ]),
          ),
        }),
      );
      assert.equal(resposta.status, 401);
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    process.env = ambienteOriginal;
  }

  assert.equal(chamouMeta, false);
});
