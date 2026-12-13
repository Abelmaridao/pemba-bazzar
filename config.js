// ============================================================
//  CONFIGURAÇÃO DO SERVIDOR (veja o README.md, passo 5)
//  Depois de publicar o Worker na Cloudflare, cole aqui o endereço dele,
//  por exemplo:  "https://pemba-bazaar-api.o-seu-nome.workers.dev"
//  Enquanto estiver vazio, a app corre em MODO DEMONSTRAÇÃO
//  (dados só no navegador, sem servidor).
// ============================================================
export const apiUrl = "";

export const isConfigured = String(apiUrl).trim() !== "";
