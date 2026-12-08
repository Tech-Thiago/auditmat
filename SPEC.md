# SPEC.md — Auditor Técnico

Linter científico 100% client-side para documentos de Engenharia de Materiais (relatórios de iniciação científica, TCCs, dissertações, teses e artigos).

## Regras Permanentes de Arquitetura

1. **Processamento 100% no navegador**
   - Zero backend, zero envio de texto, metadados ou arquivos para APIs externas.
   - Todo parsing, análise, mascaramento, aplicação de regras e exportação ocorre localmente na sessão do navegador.

2. **Auditoria 100% determinística**
   - Baseada estritamente em parsing estruturado, expressões regulares, tabelas/dicionários canônicos e lógica determinística.
   - Sem chamadas a LLMs ou serviços probabilísticos externos.

3. **Arquitetura em pipeline**
   - Fluxo obrigatório de execução:
     `Parser -> ParsedDocument -> Masker (whitelist) -> Motor de Regras -> UI/Exportadores`
   - As regras nunca devem operar diretamente sobre strings brutas sem consultar os intervalos protegidos (`ProtectedSpan` / `ctx.isMasked(...)`).

4. **Controle rigoroso de falsos positivos para vocabulário de Engenharia de Materiais**
   - Antes de qualquer regra rodar, o `Masker` protege intervalos de vocabulário técnico legítimo:
     - Ligas metálicas, designações de aços, superligas e polímeros/compósitos (ex.: `SAE 1020`, `AISI 304L`, `Al 6061-T6`, `Ti-6Al-4V`, `PVC-U`, `PEAD`, `UHMWPE`).
     - Normas técnicas (ex.: `ASTM E112`, `ISO 9001:2015`, `ABNT NBR 14724`, `DIN EN ISO 6507-1`, `JIS G 3101`, `IEC 60093`, `EN 10002-1`).
     - Fórmulas químicas e fases cristalinas/intermetálicas (ex.: `Al2O3`, `Fe3O4`, `SiO2`, `ZnO`, `TiO2`, `Fe3C`), validadas contra os símbolos reais da tabela periódica para não mascarar texto comum.
     - DOIs, URLs, siglas de equipamentos/técnicas (`MEV-FEG`, `DRX`, `FTIR`, `DSC`, `TGA`), códigos de amostra (`Amostra A1`, `CP-01`, `M20`) e termos explicitamente ignorados pelo usuário (`config.ignoredTerms`).

5. **Extensibilidade de formatos de entrada**
   - Arquitetura desacoplada por `ParsedDocument` e `DocumentBlock`, preparada para aceitar `.docx` (via `jszip` no cliente) e texto puro no MVP, e `.tex` (LaTeX) em uma fase futura sem alterações no motor de regras.
