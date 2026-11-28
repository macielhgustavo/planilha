# Diário Letivo

Aplicação de frequência escolar com calendário editável, cadastro de turmas e importação e exportação em Excel.

## Rodar localmente

1. Instale o Node.js 24 e execute `npm ci`.
2. Copie `.env.example` para `.env.local`. Configure um código de acesso aleatório com pelo menos 32 caracteres e o token de um Blob privado de desenvolvimento para testar o espaço real.
3. Execute `npm run dev`. A demonstração pode ser usada sem variáveis de ambiente.

## Produção

O projeto executa com Next.js na Vercel. Conecte um armazenamento **Vercel Blob privado** com a variável de servidor `BLOB_READ_WRITE_TOKEN` e configure `DIARIO_ACCESS_CODE` na Vercel. A interface pede o código em **Usar meus dados**. Uma sessão termina após 12 horas ou ao sair.

O código de acesso permite acesso ao espaço escolar. Compartilhe-o somente com quem pode ver e alterar os registros. Alterar o código e redeployar invalida as sessões anteriores. O modo demonstração usa dados fictícios. Os dados do espaço real ficam no armazenamento privado, fora do repositório.
