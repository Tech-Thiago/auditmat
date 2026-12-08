<div align="center">

<img src="docs/banner.png" alt="AuditMat — Auditor Técnico para Engenharia de Materiais" width="100%">

[![Versão](docs/badges/badge-versao.svg)](https://github.com/Tech-Thiago/auditmat/releases)
[![Status](docs/badges/badge-status.svg)](https://audit-mat.web.app/)
[![Plataforma](docs/badges/badge-plataforma.svg)](https://audit-mat.web.app/)
[![Licença](docs/badges/badge-licenca.svg)](#-licença)

</div>

---

## 📖 O que é

O **AuditMat** é um linter científico para relatórios de iniciação científica, TCCs, dissertações, teses e artigos de Engenharia de Materiais. Você envia o `.docx` ou cola o texto, e o AuditMat varre o documento em busca de inconsistências técnicas que costumam passar despercebidas numa revisão manual: unidades SI mal escritas, algarismos significativos incompatíveis com a incerteza, separador decimal trocado, referências cruzadas quebradas e citações fora do padrão.

> [!TIP]
> A auditoria é **100% determinística e local**: nenhum texto, metadado ou arquivo sai do seu navegador, e nenhuma regra depende de LLM ou serviço externo — tudo roda por parsing estruturado, expressões regulares e tabelas canônicas.

🔗 **Acesse em [audit-mat.web.app](https://audit-mat.web.app/)**

<div align="center">

<br>

<img src="docs/screenshot.png" alt="Tela inicial de auditoria de documento científico no AuditMat" width="100%">

</div>

---

## ✨ O que é verificado

| | |
|---|---|
| 📐 **Unidades SI** | Grafia inválida, pluralização incorreta (`mms` → `mm`) e espaçamento entre valor e unidade |
| 🔢 **Algarismos significativos** | Consistência entre o valor medido e sua incerteza (`3,5 ± 0,2`) |
| 🔁 **Consistência decimal** | Separador decimal e de milhar de acordo com o idioma do documento (pt-BR ou en-US) |
| 🔗 **Referências cruzadas** | Figuras, tabelas e equações citadas no texto que não existem (ou vice-versa) |
| 📚 **Citações** | Formatação e consistência entre citações no corpo do texto e a lista de referências |
| 🔤 **Siglas** | Siglas usadas sem definição prévia no documento |
| 🧹 **Higiene estrutural** | Espaçamento, pontuação e outras inconsistências tipográficas |

<details>
<summary>🛡️ Como o AuditMat evita falsos positivos no vocabulário técnico?</summary>
<br>

Antes de qualquer regra rodar, um **mascarador** protege automaticamente os trechos que são vocabulário técnico legítimo, para que não sejam sinalizados como erro:

- Ligas metálicas e designações de aços, superligas e polímeros (`SAE 1020`, `AISI 304L`, `Al 6061-T6`, `Ti-6Al-4V`, `PEAD`, `UHMWPE`);
- Normas técnicas (`ASTM E112`, `ISO 9001:2015`, `ABNT NBR 14724`, `DIN EN ISO 6507-1`);
- Fórmulas químicas e fases cristalinas (`Al₂O₃`, `Fe₃O₄`, `SiO₂`), validadas contra os símbolos reais da tabela periódica;
- DOIs, URLs, siglas de equipamentos e técnicas (`MEV-FEG`, `DRX`, `FTIR`, `DSC`, `TGA`), códigos de amostra (`CP-01`, `M20`) e termos que você marcar manualmente para ignorar.
</details>

---

## 🚀 Como usar

```
1. Acesse audit-mat.web.app
2. Envie o arquivo .docx ou .tex, ou cole o texto diretamente
3. Veja os apontamentos organizados por categoria, com o trecho exato destacado
4. Ajuste o documento original com base nos apontamentos
5. Exporte o relatório da auditoria em .docx anotado, JSON, CSV ou Markdown
```

---

## 🛠️ Tecnologia

Construído em **React 19**, **TypeScript** e **Vite**, com **Tailwind CSS** para a interface. O parser de `.docx` usa `jszip` e `fast-xml-parser` no cliente. Aplicação **100% client-side**, hospedada no **Firebase Hosting** — sem backend, sem banco de dados e sem autenticação.

Arquitetura em pipeline (`Parser → ParsedDocument → Masker → Motor de Regras → UI/Exportadores`), com suíte de testes automatizada em **Vitest** cobrindo cada categoria de regra.

---

## 🤝 Contribuindo

Sugestões, relatos de bugs e pull requests são bem-vindos! Abra uma [issue](https://github.com/Tech-Thiago/auditmat/issues) contando o que encontrou ou o que gostaria de ver.

## 📄 Licença

Este projeto está sob uma licença de uso pessoal. Veja o arquivo [LICENSE.md](LICENSE.md) para os termos completos.

---

<div align="center">

<br>

<img src="docs/icone.png" width="26" align="absmiddle" alt="ícone AuditMat"> **Feito por [Tech-Thiago](https://github.com/Tech-Thiago)**

Se este projeto te ajudou, deixe uma ⭐

</div>
