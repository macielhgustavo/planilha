# Diário Letivo

Aplicação de frequência escolar com calendário editável, cadastro de turmas e importação e exportação em Excel.

## Rodar localmente

1. Instale o Node.js 24 e execute `npm ci`.
2. Copie `.env.example` para `.env.local`. Configure uma senha aleatória com pelo menos 20 caracteres e o token de um Blob privado de desenvolvimento para testar o espaço real.
3. Execute `npm run dev`. A demonstração pode ser usada sem variáveis de ambiente.

## Produção

O projeto executa com Next.js na Vercel. Conecte um armazenamento **Vercel Blob privado** com a variável de servidor `BLOB_READ_WRITE_TOKEN` e configure `DIARIO_PASSWORD` na Vercel. Entre com o usuário `secretaria` e essa senha. Em dispositivos de confiança, **Manter conectado** guarda a sessão por até 30 dias. Em outros dispositivos, ela dura até 12 horas e é encerrada ao fechar o navegador.

A conta da secretaria permite ver e alterar os registros escolares. Alterar a senha e fazer um novo deploy invalida as sessões anteriores. O modo demonstração usa dados fictícios. Os dados do espaço real ficam no armazenamento privado, fora do repositório.
