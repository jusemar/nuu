import type { FINALIDADES_OTP_WHATSAPP } from "../constants/finalidades-otp-whatsapp";

export type FinalidadeOtpWhatsapp = (typeof FINALIDADES_OTP_WHATSAPP)[number];

export type EntradaEnvioOtpWhatsapp = {
  numero: string;
  codigo: string;
  finalidade: FinalidadeOtpWhatsapp;
  identificadorOperacao: string;
};

export type ResultadoEnvioOtpWhatsapp = {
  idMensagem: string;
};

export type ConfiguracaoWhatsappMeta = {
  tokenAcesso: string;
  phoneNumberId: string;
  versaoGraphApi: string;
  nomeTemplateOtp: string;
  idiomaTemplateOtp: string;
};

export type PayloadTemplateAutenticacaoMeta = {
  messaging_product: "whatsapp";
  recipient_type: "individual";
  to: string;
  type: "template";
  template: {
    name: string;
    language: { code: string };
    components: [
      {
        type: "body";
        parameters: [{ type: "text"; text: string }];
      },
      {
        type: "button";
        sub_type: "url";
        index: "0";
        parameters: [{ type: "text"; text: string }];
      },
    ];
  };
};

/**
 * Mensagem de texto livre. Só é entregue dentro da janela de 24 horas aberta
 * pela última mensagem recebida do cliente.
 */
export type PayloadTextoLivreMeta = {
  messaging_product: "whatsapp";
  recipient_type: "individual";
  /** Algarismos internacionais sem `+`, exatamente como a Meta enviou em `from`. */
  to: string;
  type: "text";
  text: { preview_url: false; body: string };
};
